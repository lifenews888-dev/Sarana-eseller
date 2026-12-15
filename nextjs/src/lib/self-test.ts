// Системийн бүрэн шалгалт: захиалга → төлбөр → хүргэлт → дундын данс → шимтгэл.
// Бодит кодын замаар (settle, escrow, commission) тусгаарлагдсан ТЕСТ бичлэг дээр ажиллаж, төгсгөлд нь бүгдийг устгана.
// Тест бичлэг: имэйл *@selftest.eseller.mn, дэлгүүр/бараа isDemo + нийтэд харагдахгүй.
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { applyPaidEffects } from '@/lib/payment/settle';
import { calculateOrderCommission } from '@/lib/commission';
import { markDelivered, releaseEscrow, refundEscrow } from '@/lib/escrow';
import { getPlatformFeePct, platformFeeOf } from '@/lib/platform-fee';
import { newTrackingCode } from '@/lib/order-number';
import { deliveryCommissionOf, getDeliveryCommissionPct, recordDriverDelivery, shopDeliveryShare } from '@/lib/delivery-pay';
import { DELIVERY_FEE } from '@/lib/order-pricing-constants';
import { checkDeliveryCode, deliveryCodeOf } from '@/lib/delivery-code';
import { processWithdrawal, requestWithdrawal } from '@/lib/withdrawals';

export type StepResult = { step: string; ok: boolean; detail: string };

const PRICE = 50_000;
const DELIVERY = DELIVERY_FEE;
const AFF_PCT = 10;

export async function runSelfTest(): Promise<{ ok: boolean; steps: StepResult[]; cleanup: string }> {
  const steps: StepResult[] = [];
  const check = (step: string, ok: boolean, detail: string) => { steps.push({ step, ok, detail }); return ok; };
  const run = crypto.randomBytes(4).toString('hex');
  const ids = { users: [] as string[], shopId: '', productId: '', profileId: '', orders: [] as string[] };

  try {
    const feePct = await getPlatformFeePct();
    const total = PRICE + DELIVERY;
    const fee = platformFeeOf(total, feePct);
    const commissionExpected = Math.round(PRICE * AFF_PCT / 100);
    const net = total - fee;

    // ── Бэлтгэл: дэлгүүр эзэн, худалдан авагч, батлагдсан борлуулагч, дэлгүүр, бараа ──
    const pw = crypto.randomBytes(24).toString('hex');
    const mkUser = (role: string, name: string, phone: string) => prisma.user.create({
      data: { name, email: `${role}-${run}@selftest.eseller.mn`, password: pw, role, phone },
    });
    const owner = await mkUser('seller', 'ТЕСТ дэлгүүр эзэн', `9900${run.slice(0, 4).replace(/\D/g, '1')}1`);
    const buyer = await mkUser('buyer', 'ТЕСТ худалдан авагч', `9900${run.slice(0, 4).replace(/\D/g, '2')}2`);
    const aff = await mkUser('affiliate', 'ТЕСТ борлуулагч', `9900${run.slice(0, 4).replace(/\D/g, '3')}3`);
    ids.users.push(owner.id, buyer.id, aff.id);
    const shop = await prisma.shop.create({ data: { userId: owner.id, name: `ТЕСТ дэлгүүр ${run}`, slug: `selftest-${run}`, isDemo: true, isBlocked: true } });
    ids.shopId = shop.id;
    const product = await prisma.product.create({
      data: { name: `ТЕСТ бараа ${run}`, price: PRICE, stock: 5, isActive: false, isDemo: true, userId: owner.id, shopId: shop.id, allowAffiliate: true, affiliateCommission: AFF_PCT },
    });
    ids.productId = product.id;
    const profile = await prisma.sellerProfile.create({
      data: { userId: aff.id, username: `selftest${run}`, displayName: 'ТЕСТ борлуулагч', isActive: true, kycStatus: 'approved', legalName: 'Тест Борлуулагч' },
    });
    ids.profileId = profile.id;
    check('Бэлтгэл', true, `Тест дэлгүүр, бараа (${PRICE.toLocaleString()}₮, борлуулагчид ${AFF_PCT}%), батлагдсан борлуулагч үүслээ. Платформын шимтгэл ${feePct}%`);

    const mkOrder = (userId: string, phone: string, extra: { driverId?: string; paymentMethod?: string } = {}) => prisma.order.create({
      data: {
        deliveryFee: DELIVERY, ...extra,
        userId, shopId: shop.id, status: 'pending', paymentMethod: 'qpay',
        orderNumber: `TEST-${run}-${ids.orders.length + 1}`,
        trackingCode: newTrackingCode(),
        items: [{ productId: product.id, name: product.name, price: PRICE, quantity: 1, shopId: shop.id }],
        total, platformAmount: fee, sellerAmount: net,
        sellerProfileId: profile.id, referralCode: profile.username, attributionType: 'link',
        delivery: { phone, note: 'Системийн шалгалт' },
      },
    });

    // ── 1. Захиалга борлуулагчийн холбоосоор → төлбөр баталгаажих ──
    const a = await mkOrder(buyer.id, buyer.phone || '');
    ids.orders.push(a.id);
    await applyPaidEffects({ orderId: a.id, metadata: { kind: 'order' } });
    const aPaid = await prisma.order.findUnique({ where: { id: a.id } });
    const stockAfter = (await prisma.product.findUnique({ where: { id: product.id }, select: { stock: true } }))?.stock;
    const commA = await prisma.sellerCommission.findUnique({ where: { orderId: a.id } });
    const escA = await prisma.escrowTransaction.findUnique({ where: { orderId: a.id } });
    const wOwner1 = await prisma.wallet.findUnique({ where: { userId: owner.id } });
    check('1. Төлбөр → захиалга баталгаажна', aPaid?.status === 'confirmed', `Төлөв: ${aPaid?.status}`);
    check('1. Нөөцөөс хасагдана', stockAfter === 4, `Нөөц 5 → ${stockAfter}`);
    check('1. Борлуулагчийн шимтгэл бүртгэгдэнэ', commA?.commissionAmount === commissionExpected && commA?.status === 'pending',
      `${commA?.commissionAmount ?? '—'}₮ (хүлээгдэж буй: ${commissionExpected}₮), төлөв ${commA?.status ?? '—'}`);
    check('1. Мөнгө дундын дансанд хадгалагдана', escA?.status === 'HOLDING' && Math.round(escA.amount) === total, `${escA?.status ?? '—'} · ${escA?.amount ?? 0}₮`);
    check('1. Дэлгүүрт «хүлээгдэж буй» орно', Math.round(wOwner1?.pending || 0) === net, `${wOwner1?.pending ?? 0}₮ (хүлээгдэж буй: ${net}₮ = ${total} − ${fee} шимтгэл)`);

    // ── 2. Хүргэгдсэн (дэлгүүр төлөв солих замтай ижил) ──
    await prisma.order.update({ where: { id: a.id }, data: { status: 'delivered' } });
    const comm = await calculateOrderCommission(a.id, total);
    await prisma.order.update({ where: { id: a.id }, data: { platformAmount: comm.platformAmount, sellerAmount: comm.sellerAmount, affiliateAmount: comm.affiliateAmount } });
    await markDelivered(a.id, { notifyBuyer: false });
    const aDel = await prisma.order.findUnique({ where: { id: a.id } });
    const escA2 = await prisma.escrowTransaction.findUnique({ where: { orderId: a.id } });
    const hours = escA2 ? Math.round((escA2.autoReleaseAt.getTime() - Date.now()) / 3_600_000) : 0;
    check('2. Хүргэгдэхэд дэлгүүрийн дүн давхар хасагдахгүй', Math.round(aDel?.sellerAmount || 0) === net,
      `Дэлгүүрт ${aDel?.sellerAmount}₮ (зөв: ${net}₮; борлуулагчийн ${comm.affiliateAmount}₮-г дэлгүүр өөрөө шилжүүлнэ)`);
    check('2. 72 цагийн хамгаалалт эхэлнэ', escA2?.status === 'HOLDING' && hours >= 70 && hours <= 72, `${hours} цагийн дараа автоматаар шилжинэ`);

    // ── 3. Худалдан авагч баталгаажуулав → дэлгүүрт шилжинэ, шимтгэл баталгаажна ──
    await releaseEscrow(a.id, 'Системийн шалгалт');
    const escA3 = await prisma.escrowTransaction.findUnique({ where: { orderId: a.id } });
    const wOwner2 = await prisma.wallet.findUnique({ where: { userId: owner.id } });
    const commA2 = await prisma.sellerCommission.findUnique({ where: { orderId: a.id } });
    check('3. Дэлгүүрийн хэтэвчид орно', escA3?.status === 'RELEASED' && Math.round(wOwner2?.balance || 0) === net && Math.round(wOwner2?.pending || 0) === 0,
      `Үлдэгдэл ${wOwner2?.balance}₮, хүлээгдэж буй ${wOwner2?.pending}₮`);
    check('3. Борлуулагчийн шимтгэл баталгаажна', commA2?.status === 'confirmed', `Төлөв: ${commA2?.status}`);
    const paid = await prisma.sellerCommission.updateMany({ where: { orderId: a.id, status: 'confirmed' }, data: { status: 'paid', paidAt: new Date() } });
    check('3. Дэлгүүр борлуулагчид «Төлсөн» гэж тэмдэглэнэ', paid.count === 1, paid.count === 1 ? 'Төлсөн' : 'Тэмдэглэж чадсангүй');
    const owned = await prisma.customerOwnership.findUnique({ where: { buyerId: buyer.id } }).catch(() => null);
    check('3. Худалдан авагч борлуулагчид 12 сар оноогдоно', owned?.sellerProfileId === profile.id, owned ? `${owned.expiresAt.toISOString().slice(0, 10)} хүртэл` : 'Оноогдоогүй');

    // ── 4. Цуцлалт / буцаалт ──
    const b = await mkOrder(buyer.id, buyer.phone || '');
    ids.orders.push(b.id);
    await applyPaidEffects({ orderId: b.id, metadata: { kind: 'order' } });
    await refundEscrow(b.id, 'Системийн шалгалт — цуцлалт');
    const bAfter = await prisma.order.findUnique({ where: { id: b.id } });
    const commB = await prisma.sellerCommission.findUnique({ where: { orderId: b.id } });
    const wBuyer = await prisma.wallet.findUnique({ where: { userId: buyer.id } });
    const wOwner3 = await prisma.wallet.findUnique({ where: { userId: owner.id } });
    const stockB = (await prisma.product.findUnique({ where: { id: product.id }, select: { stock: true } }))?.stock;
    check('4. Цуцлахад худалдан авагчид мөнгө буцна', bAfter?.status === 'cancelled' && Math.round(wBuyer?.balance || 0) === total, `Захиалга ${bAfter?.status}, хэтэвчид ${wBuyer?.balance}₮`);
    check('4. Борлуулагчийн шимтгэл цуцлагдана', commB?.status === 'cancelled', `Төлөв: ${commB?.status ?? '—'}`);
    check('4. Дэлгүүрийн хүлээгдэж буй дүнгээс хасагдана', Math.round(wOwner3?.pending || 0) === 0, `Хүлээгдэж буй ${wOwner3?.pending}₮`);
    check('4. Нөөц буцаж нэмэгдэнэ', stockB === 4, `Нөөц ${stockB}`);

    // ── 5. Луйвар: борлуулагч өөрийн холбоосоор өөрөө худалдан авах ──
    const c = await mkOrder(aff.id, aff.phone || '');
    ids.orders.push(c.id);
    await applyPaidEffects({ orderId: c.id, metadata: { kind: 'order' } });
    const commC = await prisma.sellerCommission.findUnique({ where: { orderId: c.id } });
    const flag = await prisma.fraudFlag.findFirst({ where: { orderId: c.id, kind: 'self_dealing' } });
    check('5. Өөрөөсөө авахад шимтгэл олгохгүй', !commC, commC ? `${commC.commissionAmount}₮ олгосон!` : 'Шимтгэл олгоогүй');
    check('5. Луйврын дохио админд ирнэ', !!flag, flag ? flag.detail : 'Дохио үүсээгүй');

    // ── 6. Жолоочийн хөлс: хүргэлтийн төлбөр жолоочид, платформ шимтгэл авна ──
    const dPct = await getDeliveryCommissionPct();
    const dComm = deliveryCommissionOf(DELIVERY, dPct);
    const driver = await mkUser('delivery', 'ТЕСТ жолооч', `9900${run.slice(0, 4).replace(/\D/g, '4')}4`);
    ids.users.push(driver.id);
    const d = await mkOrder(buyer.id, buyer.phone || '', { driverId: driver.id });
    ids.orders.push(d.id);
    await applyPaidEffects({ orderId: d.id, metadata: { kind: 'order' } });
    const ownerBefore = Math.round((await prisma.wallet.findUnique({ where: { userId: owner.id } }))?.balance || 0);
    await prisma.order.update({ where: { id: d.id }, data: { status: 'delivered' } });
    const dFull = await prisma.order.findUnique({ where: { id: d.id } });
    const wrong = dFull ? await checkDeliveryCode(dFull, '0000') : { ok: true };
    const right = dFull ? await checkDeliveryCode({ ...dFull, deliveryCodeFails: 1 }, deliveryCodeOf(dFull.trackingCode)) : { ok: false };
    check('6. Хүргэлтийн код: буруу код татгалзана, зөв код зөвшөөрнө', !wrong.ok && right.ok, `Буруу: ${wrong.ok ? 'зөвшөөрсөн!' : 'татгалзсан'} · Зөв (${deliveryCodeOf(dFull?.trackingCode)}): ${right.ok ? 'зөвшөөрсөн' : 'татгалзсан!'}`);
    await markDelivered(d.id, { notifyBuyer: false });
    await recordDriverDelivery(d.id, driver.id, true);
    const wDrv1 = await prisma.wallet.findUnique({ where: { userId: driver.id } });
    check('6. Хүргэхэд жолоочид «хүлээгдэж буй» хөлс', Math.round(wDrv1?.pending || 0) === DELIVERY - dComm, `${wDrv1?.pending ?? 0}₮ (= ${DELIVERY} − ${dPct}% ${dComm})`);
    await releaseEscrow(d.id, 'Системийн шалгалт — жолооч');
    const dRow = await prisma.order.findUnique({ where: { id: d.id } });
    const wDrv2 = await prisma.wallet.findUnique({ where: { userId: driver.id } });
    const ownerAfter = Math.round((await prisma.wallet.findUnique({ where: { userId: owner.id } }))?.balance || 0);
    const shopGot = ownerAfter - ownerBefore;
    const shopExpected = net - shopDeliveryShare({ total, sellerAmount: dRow?.sellerAmount, deliveryFee: DELIVERY });
    check('6. Дундын данс шилжихэд жолоочийн хэтэвчид орно', Math.round(wDrv2?.balance || 0) === DELIVERY - dComm && Math.round(wDrv2?.pending || 0) === 0, `Үлдэгдэл ${wDrv2?.balance}₮, хүлээгдэж буй ${wDrv2?.pending}₮`);
    check('6. Дэлгүүрт хүргэлтийн мөнгө орохгүй', shopGot === shopExpected, `Дэлгүүрт ${shopGot}₮ (зөв: ${shopExpected}₮), жолоочид ${DELIVERY - dComm}₮`);
    const e2 = await mkOrder(buyer.id, buyer.phone || '', { driverId: driver.id, paymentMethod: 'direct' });
    ids.orders.push(e2.id);
    await prisma.order.update({ where: { id: e2.id }, data: { status: 'delivered' } });
    await recordDriverDelivery(e2.id, driver.id, false);
    const wDrv3 = await prisma.wallet.findUnique({ where: { userId: driver.id } });
    check('6. Шууд төлбөрт: бэлнээр авсан хүргэлтийн шимтгэл хэтэвчнээс суутгагдана', Math.round(wDrv3?.balance || 0) === DELIVERY - 2 * dComm, `Үлдэгдэл ${wDrv3?.balance}₮ (= ${DELIVERY - dComm} − ${dComm})`);
    await recordDriverDelivery(e2.id, driver.id, false);
    const wDrv4 = await prisma.wallet.findUnique({ where: { userId: driver.id } });
    check('6. Давхар дарахад давхар суутгахгүй', Math.round(wDrv4?.balance || 0) === Math.round(wDrv3?.balance || 0), `Үлдэгдэл ${wDrv4?.balance}₮`);

    // ── 7. Хэтэвчнээс мөнгө татах: хүсэлт → хасагдана; татгалзвал буцна; давхар шийдэхгүй ──
    const wBefore = Math.round((await prisma.wallet.findUnique({ where: { userId: owner.id } }))?.balance || 0);
    const wr = await requestWithdrawal({ id: owner.id }, { amount: 10_000, bankName: 'Хаан банк', accountNumber: '5000123456', accountHolder: 'ТЕСТ дэлгүүр эзэн' });
    const wAfterReq = Math.round((await prisma.wallet.findUnique({ where: { userId: owner.id } }))?.balance || 0);
    check('7. Татах хүсэлтэд үлдэгдлээс хасагдана', wr.ok && wAfterReq === wBefore - 10_000, `${wBefore}₮ → ${wAfterReq}₮`);
    const tooMuch = await requestWithdrawal({ id: owner.id }, { amount: wAfterReq + 1, bankName: 'Хаан банк', accountNumber: '5000123456', accountHolder: 'ТЕСТ' });
    check('7. Үлдэгдлээс их дүн татахгүй', !tooMuch.ok, tooMuch.ok ? 'Зөвшөөрсөн!' : tooMuch.error);
    if (wr.ok) {
      const rej = await processWithdrawal(wr.id, owner.id, 'rejected', 'Системийн шалгалт');
      const again = await processWithdrawal(wr.id, owner.id, 'paid');
      const wAfterRej = Math.round((await prisma.wallet.findUnique({ where: { userId: owner.id } }))?.balance || 0);
      check('7. Татгалзвал мөнгө буцна, дахин шийдэхгүй', rej.ok && !again.ok && wAfterRej === wBefore, `Үлдэгдэл ${wAfterRej}₮ (анх ${wBefore}₮)`);
    }
  } catch (e) {
    check('Алдаа', false, e instanceof Error ? e.message : String(e));
  }

  // ── Цэвэрлэгээ: тест бичлэг бүгдийг устгана ──
  const cleanup = await cleanupSelfTest(ids).catch((e) => `Цэвэрлэгээнд алдаа: ${e instanceof Error ? e.message : e}`);
  return { ok: steps.every((s) => s.ok), steps, cleanup };
}

async function cleanupSelfTest(ids: { users: string[]; shopId: string; productId: string; profileId: string; orders: string[] }): Promise<string> {
  const o = { in: ids.orders };
  const u = { in: ids.users };
  const r = await Promise.all([
    prisma.sellerCommission.deleteMany({ where: { orderId: o } }),
    prisma.affiliateConversion.deleteMany({ where: { orderId: o } }),
    prisma.escrowTransaction.deleteMany({ where: { orderId: o } }),
    prisma.orderEvent.deleteMany({ where: { orderId: o } }),
    prisma.fraudFlag.deleteMany({ where: { OR: [{ orderId: o }, { userId: u }, ...(ids.profileId ? [{ sellerProfileId: ids.profileId }] : [])] } }),
    prisma.cargoParcel.deleteMany({ where: { orderId: o } }).catch(() => ({ count: 0 })),
    ids.profileId ? prisma.customerOwnership.deleteMany({ where: { sellerProfileId: ids.profileId } }) : { count: 0 },
    prisma.userNotification.deleteMany({ where: { userId: u } }),
    prisma.wallet.deleteMany({ where: { userId: u } }),
    prisma.withdrawalRequest.deleteMany({ where: { userId: u } }),
    prisma.adminLog.deleteMany({ where: { action: { startsWith: 'withdrawal.' }, note: 'Системийн шалгалт' } }),
  ]);
  await prisma.order.deleteMany({ where: { id: o } });
  if (ids.productId) await prisma.product.deleteMany({ where: { id: ids.productId } });
  if (ids.profileId) await prisma.sellerProfile.deleteMany({ where: { id: ids.profileId } });
  if (ids.shopId) await prisma.shop.deleteMany({ where: { id: ids.shopId } });
  const users = await prisma.user.deleteMany({ where: { id: u, email: { endsWith: '@selftest.eseller.mn' } } });
  const sub = r.reduce((s, x) => s + (x?.count || 0), 0);
  return `${ids.orders.length} захиалга, ${users.count} хэрэглэгч, дэлгүүр, бараа, ${sub} холбоотой бичлэг устгагдлаа`;
}
