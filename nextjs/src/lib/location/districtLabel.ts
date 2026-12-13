import { DISTRICT_SHORT_MAP, UB_DISTRICTS } from '@/lib/location/userLocation';

/** "ХУД" → "Хан-Уул"; бүтэн нэр бол тэр хэвээр. withSuffix үед "… дүүрэг". */
export function districtLabel(d?: string | null, withSuffix = true): string {
  if (!d) return '';
  const key = DISTRICT_SHORT_MAP[d.trim()];
  const name = key ? UB_DISTRICTS[key]?.label || d.trim() : d.trim();
  if (!withSuffix || /дүүрэг$/i.test(name)) return name;
  return key ? `${name} дүүрэг` : name;
}
