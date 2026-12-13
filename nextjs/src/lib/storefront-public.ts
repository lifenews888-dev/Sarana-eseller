import type { Shop } from '@prisma/client';
import { isDemoMode } from '@/lib/payment/qpay';
import { publicImageOrNull, sanitizeImageUrls } from '@/lib/image-url';

/** Нийтийн дэлгүүрийн хуудсанд дамжуулах талбарууд — блок, татвар, дансны дугаар, байршлын координат гэх мэт дотоод мэдээлэл клиент рүү гарахгүй. */
export function toPublicShop(shop: Shop) {
  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    logo: shop.logo,
    phone: shop.phone,
    address: shop.address,
    industry: shop.industry,
    district: shop.district,
    allowSellers: shop.allowSellers,
    sellerCommission: shop.sellerCommission,
    storefrontConfig: (shop.storefrontConfig ?? null) as Record<string, unknown> | null,
    locationStatus: shop.locationStatus,
  };
}

/** Нүүр хуудасны cover: эзний оруулсан зураг, байхгүй бол дэлгүүрүүдийн жагсаалттай адилаар эхний барааны зураг */
export function storefrontCover(shop: Shop, products: { images?: unknown }[]): string | null {
  return configuredShopCover(shop.storefrontConfig) || products.flatMap((p) => sanitizeImageUrls(p.images)).at(0) || null;
}

/** Энэ дэлгүүрээс худалдан авахад бодитоор ажиллах төлбөрийн арга — хуудсан дээрх баталгааны текст үүнээс хамаарна. */
export function storefrontPaymentFacts(shop: Shop) {
  const info = shop.paymentInfo;
  return {
    escrow: !isDemoMode(),
    bank: Boolean(info?.accountNumber),
    qpayQr: Boolean(info?.qpayQrUrl),
    ebarimt: Boolean(info?.taxId),
  };
}

export type StorefrontPaymentFacts = ReturnType<typeof storefrontPaymentFacts>;

/** Дэлгүүрийн эзний оруулсан cover зураг (бүртгэл эсвэл тохиргооноос) */
export function configuredShopCover(storefrontConfig: unknown): string | null {
  const cfg = (storefrontConfig && typeof storefrontConfig === 'object' ? storefrontConfig : {}) as Record<string, unknown>;
  const cover = publicImageOrNull(cfg.coverImage) || publicImageOrNull(cfg.banner);
  return cover;
}
