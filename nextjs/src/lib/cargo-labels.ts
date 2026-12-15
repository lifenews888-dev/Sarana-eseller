// Клиент, сервер хоёуланд: ачааны төлөв, нэр, худалдан авагчийн алхам
export const CARGO_STATUS = [
  'AWAITING_ORDER', 'ORDERED', 'RECEIVED_CN', 'IN_TRANSIT', 'AT_UB', 'HOLD', 'OUT_FOR_DELIVERY', 'HANDED_AIMAG', 'DELIVERED', 'CANCELLED',
] as const;
export type CargoStatus = (typeof CARGO_STATUS)[number];

export const CARGO_LABEL: Record<CargoStatus, string> = {
  AWAITING_ORDER: 'Нийлүүлэгчид захиалах',
  ORDERED: 'Нийлүүлэгчид захиалсан',
  RECEIVED_CN: 'Хятадын агуулахад ирсэн',
  IN_TRANSIT: 'Монгол руу замд',
  AT_UB: 'УБ агуулахад ирсэн',
  HOLD: 'Карго данс цэнэглэхийг хүлээж буй',
  OUT_FOR_DELIVERY: 'Жолоочид хүлээлгэсэн',
  HANDED_AIMAG: 'Аймгийн унаанд хүлээлгэсэн',
  DELIVERED: 'Хүргэгдсэн',
  CANCELLED: 'Цуцлагдсан',
};

/** Худалдан авагчид харагдах явц (HOLD-ыг "УБ агуулахад" гэж харуулна — дотоод тооцоо) */
export const BUYER_STEPS: { key: CargoStatus; label: string }[] = [
  { key: 'ORDERED', label: 'Нийлүүлэгчид захиалсан' },
  { key: 'RECEIVED_CN', label: 'Хятадын агуулахад ирсэн' },
  { key: 'IN_TRANSIT', label: 'Монгол руу замд' },
  { key: 'AT_UB', label: 'Улаанбаатарын агуулахад' },
  { key: 'OUT_FOR_DELIVERY', label: 'Хүргэлтэд гарсан' },
  { key: 'DELIVERED', label: 'Хүргэгдсэн' },
];

export function buyerStepIndex(status: string): number {
  const map: Record<string, number> = {
    AWAITING_ORDER: -1, ORDERED: 0, RECEIVED_CN: 1, IN_TRANSIT: 2, AT_UB: 3, HOLD: 3,
    OUT_FOR_DELIVERY: 4, HANDED_AIMAG: 4, DELIVERED: 5,
  };
  return map[status] ?? -1;
}

