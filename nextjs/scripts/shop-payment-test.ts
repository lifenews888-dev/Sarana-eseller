// Шууд төлбөрийн тохиргооны шалгалт (lib/shop-payment.ts)
import { hasDirectPayment, parseShopPaymentInfo, publicPaymentInfo } from '../src/lib/shop-payment';

let bad = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(ok ? '✅' : '❌', name, ok ? '' : `got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);
  if (!ok) bad++;
};

const full = parseShopPaymentInfo({ bankName: 'Хаан банк', accountNumber: '5000 1234-56', accountHolder: 'Бат ХХК' });
check('данс цэвэрлэгдэнэ', 'data' in full && full.data.accountNumber, '500012345 6'.replace(/\s/g, ''));
check('бүтэн данс → идэвхтэй', 'data' in full && hasDirectPayment(full.data), true);
check('эзэмшигчгүй данс → алдаа', 'error' in parseShopPaymentInfo({ bankName: 'Хаан банк', accountNumber: '50001234' }), true);
check('буруу дансны дугаар → алдаа', 'error' in parseShopPaymentInfo({ bankName: 'Х', accountHolder: 'Б', accountNumber: '12' }), true);
check('javascript: QR → алдаа', 'error' in parseShopPaymentInfo({ qpayQrUrl: 'javascript:alert(1)' }), true);
const qrOnly = parseShopPaymentInfo({ qpayQrUrl: 'https://cdn.example.com/qr.png' });
check('зөвхөн QR → идэвхтэй', 'data' in qrOnly && hasDirectPayment(qrOnly.data), true);
check('хоосон → идэвхгүй', hasDirectPayment(null), false);
const pub = 'data' in full ? publicPaymentInfo({ ...full.data, taxId: '1234567' } as never) : null;
check('ТТД худалдан авагчид харагдахгүй', pub && 'taxId' in pub, false);

console.log(`\nНийт: ${bad ? '❌ ' + bad + ' алдаа' : '✅ бүгд давлаа'}`);
process.exit(bad ? 1 : 0);
