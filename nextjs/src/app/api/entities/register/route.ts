import { NextRequest, after } from 'next/server';
import { ensureShopSubdomain } from '@/lib/vercel-domains';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, signToken } from '@/lib/api-auth';
import { publicImageOrNull } from '@/lib/image-url';
import { ensureSlug, normalizeSlug } from '@/lib/slug';
import { getOwnerShopAllowance } from '@/lib/subscription-server';
import { PLANS } from '@/lib/subscription';
import { ACTIVE_SHOP_COOKIE } from '@/lib/api-auth';

function isUniqueConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /unique|E11000|duplicate key|userId_key|stores_userId/i.test(message);
}

// POST /api/entities/register
// Auto-upsert the selected seller entity for the current user and refresh auth
// so the dashboard immediately switches to the matching seller tools.
const SELLER_KINDS = ['shop', 'producer', 'herder', 'craft', 'wholesale'];

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const body = await req.json();
  const {
    entityType,
    name,
    slug,
    phone,
    description,
    regNumber,
    licenseNumber,
    address,
    district,
    website,
    socialFb,
    socialIg,
    logo,
    coverImage,
    createNew,
    shopId: editShopId,
    // Захиалгын (pre-order) дэлгүүрийн онцлог тохиргоо — өмнө нь хадгалагддаггүй байв
    sourceCountry,
    deliveryDays,
    minimumOrderQty,
    advancePaymentPct,
    category,
    // Итгэлийн шаардлага (дэлгүүр төрөлд) — нээхдээ нэг дор
    registrationNumber,
    registrationDocUrl,
    deliveryDaysUB,
    deliveryDaysAimag,
  } = body;
  const trustRegNo = typeof registrationNumber === 'string' ? registrationNumber.replace(/\s+/g, '').toUpperCase().slice(0, 20) : '';
  if (trustRegNo && !/^([А-ЯӨҮЁ]{2}\d{8}|\d{7})$/.test(trustRegNo)) return errorJson('Регистр буруу: иргэн УБ99112233, компани 7 оронтой');
  const trustDoc = publicImageOrNull(registrationDocUrl);
  const days = (v: unknown, max: number) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 1 && n <= max ? n : undefined;
  };
  const trustUB = days(deliveryDaysUB, 30);
  const trustAimag = days(deliveryDaysAimag, 60);

  if (!entityType || !name) return errorJson('entityType, name шаардлагатай');
  if (typeof phone === 'string' && phone.trim() && phone.replace(/\D/g, '').length < 8) {
    return errorJson('Утасны дугаар буруу байна (дор хаяж 8 орон)');
  }

  const safeSlug = ensureSlug(slug || name, `seller-${auth.id.slice(-8).toLowerCase()}`);
  // нэр.eseller.mn хаяг батлагдсан борлуулагчийн дэлгүүртэй давхцахгүй
  const affClash = await prisma.sellerProfile.findFirst({ where: { username: safeSlug, NOT: { userId: auth.id } }, select: { id: true } });
  if (affClash) return errorJson('Энэ хаяг (нэр.eseller.mn) аль хэдийн ашиглагдаж байна. Өөр нэр сонгоно уу.', 409);
  // Дэлгүүрийн slug.eseller.mn хаягийг хариу буцаасны дараа Vercel-д нэмнэ
  after(() => ensureShopSubdomain(safeSlug).then(() => undefined));
  const safeLogo = publicImageOrNull(logo);
  const safeCoverImage = publicImageOrNull(coverImage);

  try {
    const [slugExistsInShops, slugExistsInAgents, slugExistsInCompanies, slugExistsInAutoDealers, slugExistsInServices] =
      await Promise.all([
        prisma.shop.findFirst({
          where: {
            NOT: { userId: auth.id },
            OR: [{ slug: safeSlug }, { storefrontSlug: safeSlug }],
          },
          select: { id: true },
        }),
        prisma.agent.findFirst({ where: { slug: safeSlug, NOT: { userId: auth.id } }, select: { id: true } }),
        prisma.company.findFirst({ where: { slug: safeSlug, NOT: { userId: auth.id } }, select: { id: true } }),
        prisma.autoDealer.findFirst({ where: { slug: safeSlug, NOT: { userId: auth.id } }, select: { id: true } }),
        prisma.serviceProvider.findFirst({ where: { slug: safeSlug, NOT: { userId: auth.id } }, select: { id: true } }),
      ]);
    if (slugExistsInShops || slugExistsInAgents || slugExistsInCompanies || slugExistsInAutoDealers || slugExistsInServices) {
      return errorJson('Энэ slug аль хэдийн бүртгэлтэй байна. Өөр URL сонгоно уу.');
    }

    let entity;

    switch (entityType) {
      case 'store':
      case 'order_store':
      case 'digital':
      case 'pre_order': {
        const industryMap: Record<string, string> = {
          store: 'general',
          order_store: 'order',
          digital: 'digital',
          pre_order: 'preorder',
        };
        const industry = industryMap[entityType] || 'general';
        // Олон дэлгүүр: өмнө нь `industry`-ээр тааруулж байсан тул ижил төрлийн 2 дахь дэлгүүр
        // шинээр үүсэхгүй, эхний дэлгүүрийг ДАРЖ бичдэг байв. Одоо:
        //  - shopId өгвөл (засах) тэр дэлгүүрийг шинэчилнэ,
        //  - ижил slug-тай өөрийн дэлгүүр байвал түүнийг шинэчилнэ,
        //  - бусад тохиолдолд ШИНЭ дэлгүүр үүсгэнэ (багцын дэлгүүрийн хязгаар шалгана).
        const existingShop = typeof editShopId === 'string' && /^[a-f\d]{24}$/i.test(editShopId)
          ? await prisma.shop.findFirst({ where: { id: editShopId, userId: auth.id } })
          : createNew === true
            ? null
            : await prisma.shop.findFirst({
                where: { userId: auth.id, OR: [{ slug: safeSlug }, { storefrontSlug: safeSlug }] },
              });

        if (!existingShop) {
          const allowance = await getOwnerShopAllowance(auth.id);
          if (!allowance.canCreate) {
            const planName = PLANS[allowance.planKey]?.name ?? allowance.planKey;
            return json({
              success: false,
              error: allowance.used === 0
                ? 'Дэлгүүр үүсгэх боломжгүй байна'
                : `${planName} багцаар ${allowance.maxShops} дэлгүүр нээх эрхтэй (одоо ${allowance.used}). Нэмэлт дэлгүүр нээхийн тулд Стандарт эсвэл түүнээс дээш багц идэвхжүүлнэ үү.`,
              upgradeRequired: true,
              used: allowance.used,
              maxShops: allowance.maxShops,
              requiredPlan: 'standard',
            }, 402);
          }
        }

        const typeSettings = entityType === 'pre_order'
          ? {
              preorder: {
                sourceCountry: typeof sourceCountry === 'string' ? sourceCountry : null,
                deliveryDays: Number(deliveryDays) || null,
                minimumOrderQty: Number(minimumOrderQty) || 1,
                advancePaymentPct: Math.min(100, Math.max(0, Number(advancePaymentPct) || 30)),
              },
            }
          : null;
        // Cover зураг, тайлбар, сошиал — өмнө нь дэлгүүрийн хувьд хаягдаж, хаана ч харагддаггүй байв
        const existingConfig = (existingShop?.storefrontConfig as Record<string, unknown> | null) || {};
        const profileSettings: Record<string, unknown> = {};
        if (coverImage !== undefined) profileSettings.coverImage = safeCoverImage;
        if (typeof description === 'string') profileSettings.description = description.trim() || null;
        // Хэн зардаг вэ (дэлгүүр, үйлдвэрлэгч, малчин, гар урлал, бөөний) — сайт дээр тэмдэг болж харагдана
        if (typeof body.sellerKind === 'string' && SELLER_KINDS.includes(body.sellerKind)) profileSettings.sellerKind = body.sellerKind;
        if (typeof socialFb === 'string' || typeof socialIg === 'string') {
          profileSettings.socialLinks = {
            ...((existingConfig.socialLinks as Record<string, string> | undefined) || {}),
            ...(typeof socialFb === 'string' && socialFb.trim() ? { facebook: socialFb.trim() } : {}),
            ...(typeof socialIg === 'string' && socialIg.trim() ? { instagram: socialIg.trim() } : {}),
          };
        }
        const mergedConfig = typeSettings || Object.keys(profileSettings).length > 0
          ? {
              ...existingConfig,
              ...(typeSettings || {}),
              ...profileSettings,
              businessType: entityType,
              category: typeof category === 'string' ? category : (existingConfig.category as string | undefined),
            } as Prisma.InputJsonObject
          : undefined;

        try {
          entity = existingShop
            ? await prisma.shop.update({
                where: { id: existingShop.id },
                data: {
                  name,
                  slug: safeSlug,
                  storefrontSlug: safeSlug,
                  logo: logo === undefined ? undefined : safeLogo,
                  phone: phone || undefined,
                  address: address || undefined,
                  district: district || undefined,
                  industry,
                  isDemo: false,
                  storefrontConfig: mergedConfig,
                  ...(trustRegNo ? { registrationNumber: trustRegNo } : {}),
                  ...(trustDoc ? { registrationDocUrl: trustDoc } : {}),
                  ...(trustUB ? { deliveryDaysUB: trustUB } : {}),
                  ...(trustAimag ? { deliveryDaysAimag: trustAimag } : {}),
                },
              })
            : await prisma.shop.create({
                data: {
                  userId: auth.id,
                  name,
                  slug: safeSlug,
                  storefrontSlug: safeSlug,
                  logo: safeLogo,
                  phone,
                  address,
                  district,
                  industry,
                  locationStatus: 'pending',
                  isDemo: false,
                  storefrontConfig: mergedConfig,
                  registrationNumber: trustRegNo || null,
                  registrationDocUrl: trustDoc,
                  deliveryDaysUB: trustUB ?? null,
                  deliveryDaysAimag: trustAimag ?? null,
                },
              });
        } catch (shopError) {
          if (isUniqueConstraintError(shopError)) {
            return errorJson('Энэ URL (slug) өөр дэлгүүрт ашиглагдаж байна. Өөр нэр сонгоно уу.', 409);
          }
          throw shopError;
        }

        // Ensure shop type row for dashboard tools
        const shopTypeKey =
          entityType === 'digital' ? 'product' : entityType === 'pre_order' || entityType === 'order_store' ? 'product' : 'product';
        await prisma.shopType.upsert({
          where: { shopId: entity.id },
          create: { shopId: entity.id, type: shopTypeKey },
          update: { type: shopTypeKey },
        }).catch(() => null);
        break;
      }
      case 'agent':
      case 'real_estate': {
        const existing = await prisma.agent.findFirst({ where: { userId: auth.id } });
        entity = existing
          ? await prisma.agent.update({
              where: { id: existing.id },
              data: {
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                bio: description,
                licenseNumber,
                profilePhoto: logo === undefined ? undefined : safeLogo,
                coverImage: coverImage === undefined ? undefined : safeCoverImage,
              },
            })
          : await prisma.agent.create({
              data: {
                userId: auth.id,
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                bio: description,
                licenseNumber,
                profilePhoto: safeLogo,
                coverImage: safeCoverImage,
                isVerified: false,
              },
            });
        break;
      }
      case 'company':
      case 'construction': {
        const existing = await prisma.company.findFirst({ where: { userId: auth.id } });
        const socialLinks = { website, facebook: socialFb, instagram: socialIg };
        entity = existing
          ? await prisma.company.update({
              where: { id: existing.id },
              data: {
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                licenseNumber: regNumber,
                logo: logo === undefined ? undefined : safeLogo,
                coverImage: coverImage === undefined ? undefined : safeCoverImage,
                socialLinks,
              },
            })
          : await prisma.company.create({
              data: {
                userId: auth.id,
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                licenseNumber: regNumber,
                logo: safeLogo,
                coverImage: safeCoverImage,
                socialLinks,
                isVerified: false,
              },
            });
        break;
      }
      case 'auto_dealer': {
        const existing = await prisma.autoDealer.findFirst({ where: { userId: auth.id } });
        entity = existing
          ? await prisma.autoDealer.update({
              where: { id: existing.id },
              data: {
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                logo: logo === undefined ? undefined : safeLogo,
                coverImage: coverImage === undefined ? undefined : safeCoverImage,
              },
            })
          : await prisma.autoDealer.create({
              data: {
                userId: auth.id,
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                logo: safeLogo,
                coverImage: safeCoverImage,
                isVerified: false,
              },
            });
        break;
      }
      case 'service': {
        const existing = await prisma.serviceProvider.findFirst({ where: { userId: auth.id } });
        entity = existing
          ? await prisma.serviceProvider.update({
              where: { id: existing.id },
              data: {
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                logo: logo === undefined ? undefined : safeLogo,
                coverImage: coverImage === undefined ? undefined : safeCoverImage,
              },
            })
          : await prisma.serviceProvider.create({
              data: {
                userId: auth.id,
                name,
                slug: safeSlug,
                phone,
                address,
                district,
                description,
                logo: safeLogo,
                coverImage: safeCoverImage,
                isVerified: false,
              },
            });
        break;
      }
      default:
        return errorJson('Буруу entityType: ' + entityType);
    }

    // username нь борлуулагчийн линк/реферал — 2 дахь дэлгүүр нээхэд өөрчлөгдөж эвдрэхгүй байх
    const currentUser = await prisma.user.findUnique({ where: { id: auth.id }, select: { username: true } });
    const username = currentUser?.username || safeSlug;
    const updatedUser = await prisma.user.update({
      where: { id: auth.id },
      data: { role: 'seller', entityType, username },
      include: {
        shops: {
          select: { id: true, name: true, slug: true, logo: true, phone: true, address: true },
          orderBy: { createdAt: 'asc' },
          take: 20,
        },
        agent: { select: { name: true, slug: true, profilePhoto: true, phone: true, address: true } },
        company: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
        autoDealer: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
        serviceProvider: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
      },
    });

    await prisma.sellerProfile.upsert({
      where: { userId: auth.id },
      create: {
        userId: auth.id,
        username,
        displayName: name,
        commissionRate: 10,
      },
      update: { displayName: name },
    });

    const token = signToken({
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      name: updatedUser.name,
      entityType: updatedUser.entityType,
    });
    const matchedShop =
      updatedUser.shops.find((shop) => shop.slug === safeSlug) ||
      updatedUser.shops[updatedUser.shops.length - 1] ||
      null;
    const primaryShop = matchedShop
      ? {
          id: matchedShop.id,
          name: matchedShop.name,
          slug: matchedShop.slug,
          logo: matchedShop.logo,
          phone: matchedShop.phone,
          address: matchedShop.address,
        }
      : null;
    const entityStore =
      primaryShop ||
      (updatedUser.agent
        ? {
            name: updatedUser.agent.name,
            slug: updatedUser.agent.slug,
            logo: updatedUser.agent.profilePhoto,
            phone: updatedUser.agent.phone,
            address: updatedUser.agent.address,
          }
        : null) ||
      updatedUser.company ||
      updatedUser.autoDealer ||
      updatedUser.serviceProvider ||
      updatedUser.store;

    const res = json({
      entity,
      token,
      user: {
        _id: updatedUser.id,
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        username,
        avatar: updatedUser.avatar,
        entityType: updatedUser.entityType,
        store: entityStore,
        shops: updatedUser.shops,
      },
      message: 'Амжилттай бүртгэгдлээ',
      next: '/dashboard/store',
    }, 201);
    // Шинээр үүсгэсэн/зассан дэлгүүрийг самбарын идэвхтэй дэлгүүр болгоно
    if (entity && ['store', 'order_store', 'digital', 'pre_order'].includes(entityType) && 'id' in entity) {
      res.cookies.set(ACTIVE_SHOP_COOKIE, String((entity as { id: string }).id), {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 365 * 24 * 60 * 60,
        path: '/',
      });
    }
    res.cookies.set('auth-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });

    return res;
  } catch (err: unknown) {
    const error = err as { code?: string; meta?: { target?: string }; message?: string };
    if (error.code === 'P2002') {
      const target = error.meta?.target || 'field';
      return errorJson(`Давхардсан утга: ${target}. Өөр нэр/slug ашиглана уу`);
    }
    console.error('Entity register error:', err);
    return errorJson('Бүртгэл амжилтгүй: ' + (error.message || 'Unknown error'));
  }
}
