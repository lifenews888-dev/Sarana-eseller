import type { Shop } from '@prisma/client';
import { isDemoMode } from '@/lib/payment/qpay';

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
