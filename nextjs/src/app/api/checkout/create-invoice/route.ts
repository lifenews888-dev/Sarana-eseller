import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { priceOrder, OrderPricingError } from '@/lib/order-pricing';
import { createInvoice, isDemoMode, createDemoInvoice } from '@/lib/payment/qpay';
import { generateQRCode } from '@/lib/share/generateShareContent';
import { getAuthUser } from '@/lib/api-auth';
import { resolveReferral } from '@/lib/affiliate-attribution';
import { notifyUser } from '@/lib/notify';
import { DIRECT_PAYMENT_METHOD, hasDirectPayment } from '@/lib/shop-payment';
import { newTrackingCode, nextOrderNumber } from '@/lib/order-number';
import { getPlatformFeePct, platformFeeOf } from '@/lib/platform-fee'

export async function POST(req: NextRequest) {
  try {
    // Extract userId from JWT (required — orders must be tied to user)
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
    }

    const body = await req.json();
    const { items, deliveryAddress, phone } = body;
    // Борлуулагчийг клиентийн өгсөн ID-гаар биш, ref cookie/кодоор серверт тодорхойлно.
    const referral = await resolveReferral(req, authUser.id, body.referralCode).catch(() => null);

    // Нийт дүнг клиентийн totalAmount/price-аас биш, DB-ээс тооцоолно.
    let priced;
    try {
      priced = await priceOrder({
        items,
        couponCode: body.couponCode,
        loyaltyPoints: body.loyaltyPoints,
        userId: authUser.id,
      });
    } catch (error) {
      if (error instanceof OrderPricingError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
    const amount = priced.total;
    if (!amount) {
      return NextResponse.json({ error: 'Cart items and amount required' }, { status: 400 });
    }
    const normalizedItems = priced.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      image: i.image,
    }));

    // Платформын шимтгэл — админы тохиргооноос (lib/platform-fee)
    const platformFee = platformFeeOf(amount, await getPlatformFeePct())
    const sellerAmount = amount - platformFee

    // Шууд төлбөр (апп): худалдан авагч дэлгүүрийн данс/QR руу шилжүүлнэ — QPay нэхэмжлэл үүсгэхгүй
    if (body.paymentMethod === DIRECT_PAYMENT_METHOD) {
      const shop = priced.shopId
        ? await prisma.shop.findUnique({ where: { id: priced.shopId }, select: { userId: true, paymentInfo: true } })
        : null;
      if (!hasDirectPayment(shop?.paymentInfo)) {
        return NextResponse.json({ error: 'Энэ дэлгүүр шууд төлбөр хүлээн авах тохиргоо хийгээгүй байна' }, { status: 400 });
      }
      const directOrder = await prisma.order.create({
        data: {
          trackingCode: newTrackingCode(),
          userId: authUser.id,
          orderNumber: await nextOrderNumber(),
          items: normalizedItems,
          total: amount,
          deliveryFee: priced.deliveryFee || undefined,
          platformAmount: platformFee,
          sellerAmount,
          status: 'pending',
          shopId: priced.shopId,
          couponCode: priced.couponCode,
          loyaltyPointsUsed: priced.loyaltyPoints,
          deliveryAddress: deliveryAddress || undefined,
          paymentMethod: DIRECT_PAYMENT_METHOD,
          sellerProfileId: referral?.sellerProfileId ?? undefined,
          attributionType: referral?.type ?? undefined,
          referralCode: referral?.referralCode ?? undefined,
          delivery: phone ? { phone } : undefined,
          statusHistory: [{ status: 'pending', at: new Date().toISOString(), by: authUser.id }],
        },
      });
      if (shop?.userId) {
        await notifyUser(shop.userId, {
          type: 'order_new',
          title: '🛍️ Шинэ захиалга ирлээ!',
          body: `${normalizedItems.length} бараа — ${amount.toLocaleString()}₮. Худалдан авагч таны дансанд шууд шилжүүлнэ.`,
          data: { orderId: directOrder.id, screen: 'seller-orders' },
        }).catch(() => null);
      }
      return NextResponse.json({
        orderId: directOrder.id,
        orderNumber: directOrder.orderNumber || directOrder.id.slice(-6),
        amount,
        paymentMethod: DIRECT_PAYMENT_METHOD,
        direct: true,
      });
    }

    // QPay гэрээ тохируулагдаагүй — төлөх боломжгүй захиалга үүсгэж, дэлгүүрт мэдэгдэхгүй
    if (isDemoMode()) {
      return NextResponse.json({ error: 'Онлайн төлбөр (QPay) одоогоор ажиллахгүй байна. Дэлгүүрт шууд төлөх боломжтой бол түүнийг сонгоно уу.' }, { status: 400 });
    }

    // Create pending order
    const order = await prisma.order.create({
      data: {
        trackingCode: newTrackingCode(),
        orderNumber: await nextOrderNumber(),
        userId: authUser.id,
        items: normalizedItems,
        total: amount,
        deliveryFee: priced.deliveryFee || undefined,
        platformAmount: platformFee,
        sellerAmount: sellerAmount,
        status: 'pending',
        shopId: priced.shopId,
        couponCode: priced.couponCode,
        loyaltyPointsUsed: priced.loyaltyPoints,
        deliveryAddress: deliveryAddress || undefined,
        paymentMethod: 'qpay',
        sellerProfileId: referral?.sellerProfileId ?? undefined,
          attributionType: referral?.type ?? undefined,
        referralCode: referral?.referralCode ?? undefined,
        delivery: phone ? { phone } : undefined,
      },
    });

    // Create QPay invoice
    const invoiceParams = {
      orderId: order.id,
      amount,
      description: `eseller.mn захиалга #${order.orderNumber || order.id.slice(-6)}`,
    };

    let invoice;
    let qrDataUrl = '';

    if (isDemoMode()) {
      // Demo mode — no real QPay credentials
      invoice = createDemoInvoice(invoiceParams);
      qrDataUrl = await generateQRCode(`https://eseller.mn/orders/${order.id}`);
    } else {
      // Real QPay
      invoice = await createInvoice(invoiceParams);
      qrDataUrl = invoice.qr_image
        ? `data:image/png;base64,${invoice.qr_image}`
        : await generateQRCode(invoice.qr_text);
    }

    // Save invoice ID to order
    await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentId: invoice.invoice_id,
      },
    });

    // Дэлгүүрт шинэ захиалгын мэдэгдэл
    try {
      const shop = priced.shopId ? await prisma.shop.findUnique({ where: { id: priced.shopId }, select: { userId: true } }) : null;
      if (shop?.userId) {
        await notifyUser(shop.userId, {
          type: 'order_new',
          title: '🛍️ Шинэ захиалга ирлээ!',
          body: `${normalizedItems.length} бараа — ${amount.toLocaleString()}₮`,
          data: { orderId: order.id, screen: 'seller-orders' },
        });
      }
    } catch (e) {
      console.error('Seller notify failed:', e);
    }

    // Create PaymentTransaction so QPay webhook can find it
    try {
      await prisma.paymentTransaction.create({
        data: {
          orderId: order.id,
          method: 'qpay',
          invoiceId: invoice.invoice_id,
          amount,
          status: 'PENDING',
          qrImage: invoice.qr_image || null,
          qrText: invoice.qr_text || null,
          metadata: { kind: 'order' },
        },
      });
    } catch (e) {
      console.error('PaymentTransaction create failed:', e);
    }

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber || order.id.slice(-6),
      invoiceId: invoice.invoice_id,
      qrText: invoice.qr_text,
      qrImage: invoice.qr_image || '',
      qrDataUrl,
      deepLinks: invoice.urls || [],
      amount,
      isDemoMode: isDemoMode(),
    });
  } catch (error) {
    const err = error as { code?: string; meta?: { target?: unknown } };
    console.error('Checkout error:', err?.code, err?.meta, error);
    return NextResponse.json({ error: 'Захиалга үүсгэж чадсангүй. Дахин оролдоно уу.', code: err?.code || null, target: err?.meta?.target ?? null }, { status: 500 });
  }
}


