/**
 * Борлуулагчийн комисс — дэлгүүрийн барааны тохиргоогоор (allowAffiliate + affiliateCommission) тооцогдох,
 * хүргэлтийн төлбөр орохгүй, цуцлахад буцаагдах.
 * Run: npx tsx scripts/affiliate-commission-test.ts
 */
import assert from 'node:assert/strict';

const SHOP = 'f'.repeat(24);
const P_OPEN = { id: 'a'.repeat(24), allowAffiliate: true, affiliateCommission: 12, shopId: SHOP };
const P_CLOSED = { id: 'b'.repeat(24), allowAffiliate: false, affiliateCommission: 20, shopId: SHOP };
const P_ZERO = { id: 'c'.repeat(24), allowAffiliate: true, affiliateCommission: 0, shopId: SHOP };

type Row = Record<string, unknown>;
const db = {
  orders: new Map<string, Row>(),
  commissions: [] as Row[],
  profile: { id: 'e'.repeat(24), isActive: true, totalSales: 0, totalEarned: 0 },
};

(globalThis as unknown as { prisma: unknown }).prisma = {
  order: { findUnique: async ({ where }: { where: { id: string } }) => db.orders.get(where.id) ?? null },
  sellerCommission: {
    findUnique: async ({ where }: { where: { orderId: string } }) => db.commissions.find((c) => c.orderId === where.orderId) ?? null,
    create: async ({ data }: { data: Row }) => { const row = { id: String(db.commissions.length + 1).padStart(24, '0'), ...data }; db.commissions.push(row); return row; },
    updateMany: async ({ where, data }: { where: { id?: string; orderId?: string; status: unknown }; data: Row }) => {
      const allowed = (s: unknown) => (typeof where.status === 'string' ? s === where.status : (where.status as { in: string[] }).in.includes(String(s)));
      const rows = db.commissions.filter((c) => (where.id ? c.id === where.id : c.orderId === where.orderId) && allowed(c.status));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
  },
  sellerProfile: {
    findUnique: async () => db.profile,
    update: async ({ data }: { data: { totalSales: Record<string, number>; totalEarned: Record<string, number> } }) => {
      db.profile.totalSales += data.totalSales.increment ?? -(data.totalSales.decrement ?? 0);
      db.profile.totalEarned += data.totalEarned.increment ?? -(data.totalEarned.decrement ?? 0);
      return db.profile;
    },
  },
  product: { findMany: async () => [P_OPEN, P_CLOSED, P_ZERO] },
  affiliateLink: { findUnique: async () => null },
  affiliateConversion: { create: async () => ({}), updateMany: async () => ({ count: 0 }) },
};

async function main() {
  const { recordAffiliateCommission, voidAffiliateCommission, confirmAffiliateCommission } = await import('@/lib/affiliate-attribution');

  // 1. Зөвхөн нээлттэй бараанаас, дэлгүүрийн хувиар; хүргэлтийн төлбөр (total-д) орохгүй
  db.orders.set('1'.repeat(24), {
    id: '1'.repeat(24), total: 133_000, shopId: SHOP, status: 'confirmed', sellerProfileId: db.profile.id, referralCode: null,
    items: [
      { productId: P_OPEN.id, price: 50_000, quantity: 2 },   // 100 000 × 12% = 12 000
      { productId: P_CLOSED.id, price: 20_000, quantity: 1 }, // хаалттай — 0
      { productId: P_ZERO.id, price: 10_000, quantity: 1 },   // 0% — 0
    ],
  });
  await recordAffiliateCommission('1'.repeat(24));
  assert.equal(db.commissions.length, 1);
  assert.equal(db.commissions[0].commissionAmount, 12_000);
  assert.equal(db.commissions[0].commissionRate, 12);
  assert.equal(db.profile.totalEarned, 12_000);

  // 2. Давтан дуудалт давхардуулахгүй
  await recordAffiliateCommission('1'.repeat(24));
  assert.equal(db.commissions.length, 1);

  // 3. Зөвхөн хаалттай бараатай захиалга — комисс үүсэхгүй
  db.orders.set('2'.repeat(24), { id: '2'.repeat(24), total: 20_000, shopId: SHOP, status: 'confirmed', sellerProfileId: db.profile.id, referralCode: null, items: [{ productId: P_CLOSED.id, price: 20_000, quantity: 1 }] });
  await recordAffiliateCommission('2'.repeat(24));
  assert.equal(db.commissions.length, 1);

  // 4. Цуцлахад буцаагдана, төлөгдсөнийг буцаахгүй
  await voidAffiliateCommission('1'.repeat(24));
  assert.equal(db.commissions[0].status, 'cancelled');
  assert.equal(db.profile.totalEarned, 0);
  assert.equal(db.profile.totalSales, 0);

  // 5. Хүргэгдвэл pending → confirmed
  db.orders.set('3'.repeat(24), { id: '3'.repeat(24), total: 50_000, shopId: SHOP, status: 'confirmed', sellerProfileId: db.profile.id, referralCode: null, items: [{ productId: P_OPEN.id, price: 50_000, quantity: 1 }] });
  await recordAffiliateCommission('3'.repeat(24));
  await confirmAffiliateCommission('3'.repeat(24));
  assert.equal(db.commissions[1].status, 'confirmed');
  assert.equal(db.commissions[1].commissionAmount, 6_000);

  // 6. Цуцлагдсан захиалгад комисс бүртгэхгүй
  db.orders.set('4'.repeat(24), { id: '4'.repeat(24), total: 50_000, shopId: SHOP, status: 'cancelled', sellerProfileId: db.profile.id, referralCode: null, items: [{ productId: P_OPEN.id, price: 50_000, quantity: 1 }] });
  await recordAffiliateCommission('4'.repeat(24));
  assert.equal(db.commissions.length, 2);

  console.log('affiliate-commission: all checks passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
