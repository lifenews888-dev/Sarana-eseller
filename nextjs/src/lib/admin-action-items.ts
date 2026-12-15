// Админы «Хийх ажил» — хүлээгдэж буй бүх ажил нэг дор (тоо, хамгийн хуучин нь хэзээнээс хүлээж байгаа)
import { prisma } from '@/lib/prisma';
import { INTEGRATIONS, integrationStatus } from '@/lib/platform-integrations';
import { aeAuthStatus } from '@/lib/aliexpress-ds';

export type ActionItem = { key: string; label: string; hint: string; count: number; href: string; oldestAt: string | null; urgent: boolean };
export type SetupItem = { key: string; label: string; hint: string; done: boolean; href: string };

const DAY = 86_400_000;

async function q(label: string, hint: string, key: string, href: string, count: Promise<number>, oldest: Promise<{ createdAt: Date } | null>, urgentAfterDays: number): Promise<ActionItem> {
  const [c, o] = await Promise.all([count.catch(() => 0), oldest.catch(() => null)]);
  const oldestAt = c > 0 && o ? o.createdAt : null;
  return { key, label, hint, count: c, href, oldestAt: oldestAt ? oldestAt.toISOString() : null, urgent: !!oldestAt && Date.now() - oldestAt.getTime() > urgentAfterDays * DAY };
}

export async function getAdminActionItems(): Promise<{ items: ActionItem[]; setup: SetupItem[]; total: number }> {
  const asc = { orderBy: { createdAt: 'asc' as const }, select: { createdAt: true } };
  const items = await Promise.all([
    q('Борлуулагчийн өргөдөл', 'Хүн бүр батлагдахыг хүлээж байна — 1 өдрөөс удаж болохгүй', 'affiliate_kyc', '/dashboard/admin/affiliates',
      prisma.sellerProfile.count({ where: { kycStatus: 'pending' } }),
      prisma.sellerProfile.findFirst({ where: { kycStatus: 'pending' }, orderBy: { kycSubmittedAt: 'asc' }, select: { createdAt: true } }), 1),
    q('Жолоочийн өргөдөл', 'Батлагдаагүй жолооч захиалга авч чадахгүй байна', 'driver_kyc', '/dashboard/admin/drivers',
      prisma.driverProfile.count({ where: { status: 'pending' } }),
      prisma.driverProfile.findFirst({ where: { status: 'pending' }, orderBy: { submittedAt: 'asc' }, select: { createdAt: true } }), 1),
    q('Мөнгө татах хүсэлт', 'Хэтэвчнээс хасагдсан мөнгө — банкаар шилжүүлээд «Шилжүүлсэн» дарна', 'withdrawals', '/dashboard/admin/withdrawals',
      prisma.withdrawalRequest.count({ where: { status: 'pending' } }),
      prisma.withdrawalRequest.findFirst({ where: { status: 'pending' }, ...asc }), 1),
    q('Шимтгэлийн данс солих', 'Шинэ данс эзэмшигчийн нэр таарч байгааг шалгана', 'affiliate_payout', '/dashboard/admin/affiliates?tab=payout',
      prisma.sellerProfile.count({ where: { pendingPayoutAt: { not: null } } }),
      prisma.sellerProfile.findFirst({ where: { pendingPayoutAt: { not: null } }, orderBy: { pendingPayoutAt: 'asc' }, select: { createdAt: true } }), 2),
    q('Дэлгүүрийн байршил', 'Хаягийг шалгаж баталгаажуулна — үгүй бол дэлгүүр итгэлийн шаардлага хангахгүй', 'shop_location', '/dashboard/admin/shops?location=pending',
      prisma.shop.count({ where: { locationStatus: 'pending', isBlocked: false } }),
      prisma.shop.findFirst({ where: { locationStatus: 'pending', isBlocked: false }, ...asc }), 3),
    q('Луйврын дохио', 'Систем автоматаар хаасан үйлдлүүд — шалгаж шийднэ', 'fraud', '/dashboard/admin/fraud',
      prisma.fraudFlag.count({ where: { resolved: false } }),
      prisma.fraudFlag.findFirst({ where: { resolved: false }, ...asc }), 2),
    q('Маргаан', 'Худалдан авагч ↔ дэлгүүр; мөнгө дундын дансанд хүлээгдэж байна', 'disputes', '/dashboard/admin/disputes',
      prisma.dispute.count({ where: { status: 'OPEN' } }),
      prisma.dispute.findFirst({ where: { status: 'OPEN' }, ...asc }), 1),
    q('Буцаалтын хүсэлт', 'Зөвшөөрөх эсвэл татгалзах', 'returns', '/dashboard/admin/returns',
      prisma.returnRequest.count({ where: { status: 'PENDING' } }),
      prisma.returnRequest.findFirst({ where: { status: 'PENDING' }, ...asc }), 2),
    q('Зарын гомдол', 'Хууран мэхлэлт, хориотой зар', 'listing_reports', '/dashboard/admin/listing-reports',
      prisma.listingReport.count({ where: { status: 'open' } }),
      prisma.listingReport.findFirst({ where: { status: 'open' }, ...asc }), 2),
    q('Карго цэнэглэлт', 'Дэлгүүр шилжүүлсэн мөнгийг дансаараа тулгаж батална', 'cargo_topups', '/dashboard/admin/cargo',
      prisma.cargoTopup.count({ where: { status: 'pending' } }),
      prisma.cargoTopup.findFirst({ where: { status: 'pending' }, ...asc }), 1),
    q('Карго саатсан илгээмж', 'Жин, төлбөрийн асуудалтай (HOLD)', 'cargo_hold', '/dashboard/admin/cargo',
      prisma.cargoParcel.count({ where: { status: 'HOLD' } }),
      prisma.cargoParcel.findFirst({ where: { status: 'HOLD' }, ...asc }), 2),
    q('Дэлгүүрийн бараа оруулах хүсэлт', 'Сайт/feed холболтыг дэлгүүрийн өмнөөс хийнэ', 'shop_imports', '/dashboard/admin/integrations?view=shops',
      prisma.importRequest.count({ where: { status: 'pending' } }),
      prisma.importRequest.findFirst({ where: { status: 'pending' }, ...asc }), 2),
    q('Малчны бүртгэл', 'Координатор хянаагүй хүсэлтүүд', 'herders', '/dashboard/admin/herders',
      prisma.herderShop.count({ where: { status: { in: ['pending', 'under_review'] } } }),
      prisma.herderShop.findFirst({ where: { status: { in: ['pending', 'under_review'] } }, ...asc }), 3),
    q('Байгууллагын захиалга', 'Холбогдож үнийн санал өгнө', 'corporate', '/dashboard/admin/corporate-orders',
      prisma.corporateOrderRequest.count({ where: { status: 'new' } }),
      prisma.corporateOrderRequest.findFirst({ where: { status: 'new' }, ...asc }), 1),
    q('Ангилал нэмэх хүсэлт', 'Дэлгүүрүүдийн санал болгосон ангилал', 'category_requests', '/dashboard/admin/categories/requests',
      prisma.categoryRequest.count({ where: { status: 'PENDING' } }),
      prisma.categoryRequest.findFirst({ where: { status: 'PENDING' }, ...asc }), 5),
  ]);

  // Платформ ажиллахад заавал тохируулах зүйлс
  const byId = new Map(INTEGRATIONS.map((i) => [i.id, integrationStatus(i).configured]));
  const [cargo, ae] = await Promise.all([
    prisma.cargoConfig.findUnique({ where: { key: 'default' } }).catch(() => null),
    aeAuthStatus().catch(() => null),
  ]);
  const setup: SetupItem[] = [
    { key: 'qpay', label: 'QPay төлбөр', hint: 'Худалдан авагч төлөх, дундын данс', done: !!byId.get('qpay'), href: '/dashboard/admin/integrations' },
    { key: 'sms', label: 'SMS илгээгч', hint: 'Захиалга, нууц үг сэргээх мессеж', done: !!byId.get('sms'), href: '/dashboard/admin/integrations' },
    { key: 'resend', label: 'Имэйл', hint: 'Захиалгын имэйл', done: !!byId.get('resend'), href: '/dashboard/admin/integrations' },
    { key: 'cargo', label: 'Карго тохиргоо', hint: 'Хятадын хаяг, ₮/кг тариф, цэнэглэх данс', done: !!(cargo?.chinaAddress && cargo.ratePerKg > 0 && cargo.topupAccount), href: '/dashboard/admin/cargo' },
    { key: 'aliexpress', label: 'AliExpress (албан ёсны)', hint: 'Dropship хайлт, бодит үнэ', done: !!ae?.connected, href: '/dashboard/admin/integrations' },
  ];

  const total = items.reduce((s, i) => s + i.count, 0);
  return { items, setup, total };
}
