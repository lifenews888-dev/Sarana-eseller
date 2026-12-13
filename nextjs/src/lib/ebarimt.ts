/**
 * еБаримт — татварын баримт.
 *
 * АНХААР: МТА-тай (PosAPI эсвэл Verify.MN eBarimt) жинхэнэ холболт хараахан хийгдээгүй.
 * Өмнө нь энэ файл санамсаргүй баримтын дугаар, сугалааны дугаар үүсгэж "SUCCESS" гэж
 * буцаадаг байсан — хэрэглэгчид татварт бүртгэгдээгүй хуурамч баримт харагддаг байв.
 * Жинхэнэ холболт хийгдэх хүртэл баримт ОЛГОХГҮЙ; зөвхөн татварын задаргааг тооцно.
 *
 * Жинхэнэ холболт хийхдээ: issueReceipt()-г МТА-ийн хариугаар бөглөж, TaxReceipt-ийг
 * status: 'ISSUED'-ээр хадгална. Зөвхөн 'ISSUED' төлөвтэй баримт хэрэглэгчид харагдана
 * (өмнөх хуурамч бичлэгүүд 'SUCCESS' төлөвтэй тул харагдахгүй).
 */

const VAT_RATE = 0.10;
const CITY_TAX_RATE = 0.02;

export const EBARIMT_ISSUED_STATUS = 'ISSUED';

/** Жинхэнэ еБаримт олгох холболт бэлэн эсэх. Одоогоор үгүй. */
export function isEbarimtIssuingEnabled(): boolean {
  return false;
}

export interface TaxBreakdown {
  subtotal: number;
  vat: number;
  cityTax: number;
  total: number;
}

export function calculateTax(amount: number): TaxBreakdown {
  const subtotal = amount / (1 + VAT_RATE + CITY_TAX_RATE);
  const vat = Math.round(subtotal * VAT_RATE * 100) / 100;
  const cityTax = Math.round(subtotal * CITY_TAX_RATE * 100) / 100;
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    vat,
    cityTax,
    total: amount,
  };
}

export const ebarimt = { calculateTax, isEbarimtIssuingEnabled };
export default ebarimt;
