import { notFound, permanentRedirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';

/**
 * Хуучин богино хаяг (eseller.mn/<slug>) — дэлгүүрийн вэбсайт нэг л газар (/s/<slug>) байхын тулд тийш шилжүүлнэ.
 * Өмнө нь энд нийтлэл, нөхцөл, шинэ загваргүй хуучин хувилбар давхар харагддаг байв.
 */
export default async function LegacyStorefrontRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = await prisma.shop.findFirst({
    where: { OR: [{ storefrontSlug: slug }, { slug }] },
    select: { slug: true, storefrontSlug: true, isBlocked: true },
  }).catch(() => null);
  if (!shop || shop.isBlocked) notFound();
  permanentRedirect(`/s/${encodeURIComponent(shop.storefrontSlug || shop.slug)}`);
}
