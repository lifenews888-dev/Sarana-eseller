import { cleanStorefrontClaims } from '@/lib/honest-claims';
import type { Shop } from '@prisma/client';
import { isDemoMode } from '@/lib/payment/qpay';
import { publicImageOrNull } from '@/lib/image-url';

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
    storefrontConfig: (shop.storefrontConfig ? cleanStorefrontClaims(shop.storefrontConfig as Record<string, unknown>) : null) as Record<string, unknown> | null,
    locationStatus: shop.locationStatus,
    joinedAt: shop.createdAt.toISOString(),
    // Газрын зургийн холбоосонд л ашиглана (координатыг өөрөөр нь дамжуулахгүй)
    mapUrl: shop.lat != null && shop.lng != null ? `https://www.google.com/maps?q=${shop.lat},${shop.lng}` : null,
  };
}

export type PublicShop = ReturnType<typeof toPublicShop>;

export type PublicWorkingHour = { dayOfWeek: number; openTime: string; closeTime: string; isClosed: boolean };

/** Нүүр хуудасны cover: зөвхөн эзний оруулсан зураг (барааны зургийг баннер болгохгүй — текстэй зураг баннерт утгагүй харагдана) */
export function storefrontCover(shop: Shop): string | null {
  return configuredShopCover(shop.storefrontConfig);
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
