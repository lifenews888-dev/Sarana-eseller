// "Монголд буух үнэ" — гадаадаас захиалгаар авчрах барааны бодит өртөг, зарах үнэ.
// Клиент (тооцоолуур) болон сервер (импорт, үнэ шинэчлэх) нэг томьёо хэрэглэнэ.
import { PLATFORM_FEE_RATE_PUBLIC } from '@/lib/landed-cost-constants';

export type LandedInput = {
  supplierPrice: number;      // нийлүүлэгчийн үнэ (USD)
  usdRate: number;            // 1 USD = ? ₮
  supplierShippingUsd: number; // нийлүүлэгчээс карго/Монгол хүртэлх тээвэр (USD), байхгүй бол 0
  cargoPerKg: number;         // карго ₮/кг (Эрээн/Бээжин → УБ)
  weightKg: number;           // нэг ширхэгийн жин (сав баглаатай)
  dutyPct: number;            // гаалийн татвар %
  vatPct: number;             // НӨАТ % (гаалийн үнэ + гаалийн татвар дээр)
  fxBufferPct: number;        // ханшийн эрсдэлийн нөөц %
  marginPct: number;          // буух өртөг дээрх цэвэр ашиг %
  affiliatePct: number;       // борлуулагчийн шимтгэл % (нээхгүй бол 0)
  /** Платформын шимтгэл % — серверээс (админы тохиргоо). Өгөөгүй бол 2% */
  platformFeePct?: number;
};

export type LandedResult = {
  goods: number; freight: number; duty: number; vat: number; landed: number;
  sellPrice: number; platformFee: number; affiliate: number; profit: number;
};

export const LANDED_DEFAULTS: Omit<LandedInput, 'supplierPrice' | 'usdRate'> = {
  supplierShippingUsd: 0,
  cargoPerKg: 0,
  weightKg: 0.3,
  dutyPct: 5,
  vatPct: 10,
  fxBufferPct: 3,
  marginPct: 30,
  affiliatePct: 0,
};

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Клиентээс ирсэн утгыг хязгаарт оруулна */
export function sanitizeLanded(raw: Partial<Record<keyof LandedInput, unknown>>, base: { supplierPrice: number; usdRate: number }): LandedInput {
  const d = LANDED_DEFAULTS;
  return {
    supplierPrice: base.supplierPrice,
    usdRate: base.usdRate,
    supplierShippingUsd: num(raw.supplierShippingUsd, 0, 1000, d.supplierShippingUsd),
    cargoPerKg: num(raw.cargoPerKg, 0, 200000, d.cargoPerKg),
    weightKg: num(raw.weightKg, 0, 500, d.weightKg),
    dutyPct: num(raw.dutyPct, 0, 100, d.dutyPct),
    vatPct: num(raw.vatPct, 0, 50, d.vatPct),
    fxBufferPct: num(raw.fxBufferPct, 0, 50, d.fxBufferPct),
    marginPct: num(raw.marginPct, 0, 500, d.marginPct),
    affiliatePct: num(raw.affiliatePct, 0, 50, d.affiliatePct),
  };
}

export function landedCost(i: LandedInput): LandedResult {
  const fx = i.usdRate * (1 + i.fxBufferPct / 100);
  const goods = i.supplierPrice * fx;
  const freight = i.supplierShippingUsd * fx + i.cargoPerKg * i.weightKg;
  const cif = goods + freight;                       // гаалийн үнэ (бараа + тээвэр)
  const duty = cif * (i.dutyPct / 100);
  const vat = (cif + duty) * (i.vatPct / 100);
  const landed = cif + duty + vat;
  // Платформын шимтгэл, борлуулагчийн шимтгэл зарах үнээс хасагдана — ашгийг түүний дараа үлдээнэ
  const feeRate = (Number.isFinite(i.platformFeePct) ? Number(i.platformFeePct) : PLATFORM_FEE_RATE_PUBLIC * 100) / 100;
  const takeRate = feeRate + i.affiliatePct / 100;
  const raw = (landed * (1 + i.marginPct / 100)) / Math.max(0.05, 1 - takeRate);
  const sellPrice = Math.ceil(raw / 100) * 100; // 100₮-өөр дээш тоймлоно
  const platformFee = sellPrice * feeRate;
  const affiliate = sellPrice * (i.affiliatePct / 100);
  const r = (n: number) => Math.round(n);
  return {
    goods: r(goods), freight: r(freight), duty: r(duty), vat: r(vat), landed: r(landed),
    sellPrice, platformFee: r(platformFee), affiliate: r(affiliate),
    profit: r(sellPrice - platformFee - affiliate - landed),
  };
}
