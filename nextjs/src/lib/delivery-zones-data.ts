// Клиент болон серверт хамтдаа: Улаанбаатарын дүүрэг ба 21 аймгийн жагсаалт (DB холболтгүй)
export const UB_DISTRICTS = [
  'Баянгол', 'Баянзүрх', 'Сүхбаатар', 'Хан-Уул', 'Чингэлтэй', 'Сонгинохайрхан', 'Налайх', 'Багануур', 'Багахангай',
] as const;

/** Аймгийн суурь тариф — admin `provinces` хүснэгтэд өөрчилбөл тэр нь давуу */
export const AIMAGS = [
  { name: 'Архангай', code: 'AKH', deliveryDays: 7, fee: 15000 },
  { name: 'Баян-Өлгий', code: 'BOL', deliveryDays: 10, fee: 20000 },
  { name: 'Баянхонгор', code: 'BKH', deliveryDays: 7, fee: 15000 },
  { name: 'Булган', code: 'BUL', deliveryDays: 5, fee: 12000 },
  { name: 'Говь-Алтай', code: 'GOA', deliveryDays: 10, fee: 20000 },
  { name: 'Говьсүмбэр', code: 'GOS', deliveryDays: 5, fee: 10000 },
  { name: 'Дархан-Уул', code: 'DAR', deliveryDays: 3, fee: 8000 },
  { name: 'Дорноговь', code: 'DGO', deliveryDays: 7, fee: 15000 },
  { name: 'Дорнод', code: 'DOR', deliveryDays: 10, fee: 18000 },
  { name: 'Дундговь', code: 'DUN', deliveryDays: 7, fee: 15000 },
  { name: 'Завхан', code: 'ZAV', deliveryDays: 10, fee: 20000 },
  { name: 'Орхон', code: 'ORK', deliveryDays: 3, fee: 8000 },
  { name: 'Өвөрхангай', code: 'OVR', deliveryDays: 7, fee: 15000 },
  { name: 'Өмнөговь', code: 'OMN', deliveryDays: 7, fee: 15000 },
  { name: 'Сүхбаатар аймаг', code: 'SUK', deliveryDays: 7, fee: 15000 },
  { name: 'Сэлэнгэ', code: 'SEL', deliveryDays: 5, fee: 10000 },
  { name: 'Төв', code: 'TOV', deliveryDays: 3, fee: 8000 },
  { name: 'Увс', code: 'UVS', deliveryDays: 10, fee: 20000 },
  { name: 'Ховд', code: 'KHO', deliveryDays: 10, fee: 20000 },
  { name: 'Хөвсгөл', code: 'KHV', deliveryDays: 10, fee: 18000 },
  { name: 'Хэнтий', code: 'KHE', deliveryDays: 7, fee: 15000 },
] as const;

