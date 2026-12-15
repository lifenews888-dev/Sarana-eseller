// Дэлгүүрийн байршлын баталгаа — админ юуг үндэслэж батлахыг тодорхойлно.
// Дэлгүүр эзэн: дүүрэг + хаяг + газрын зураг дээрх цэг + гадна талын зураг. Үүнгүйгээр батлах боломжгүй.
import { validateCoords } from '@/lib/location/validateCoords';

export type LocationFields = {
  district?: string | null; address?: string | null; lat?: number | null; lng?: number | null; locationPhotoUrl?: string | null;
};

/** Батлахад дутуу зүйлс (хоосон бол бүрэн) */
export function locationProofMissing(s: LocationFields): string[] {
  const miss: string[] = [];
  if (!(s.district || '').trim()) miss.push('дүүрэг');
  if ((s.address || '').trim().length < 8) miss.push('дэлгэрэнгүй хаяг');
  if (!validateCoords(s.lat ?? null, s.lng ?? null).valid) miss.push('газрын зураг дээрх цэг');
  if (!(s.locationPhotoUrl || '').trim()) miss.push('гадна талын зураг');
  return miss;
}

/** Google Maps холбоос эсвэл "47.91, 106.91" бичвэрээс координат гаргана */
export function parseLatLng(input: unknown): { lat: number; lng: number } | null {
  if (typeof input !== 'string') return null;
  const m = input.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/)
    || input.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/)
    || input.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/)
    || input.match(/^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]); const lng = Number(m[2]);
  return validateCoords(lat, lng).valid ? { lat, lng } : null;
}

export function mapsUrl(lat?: number | null, lng?: number | null): string | null {
  return typeof lat === 'number' && typeof lng === 'number' ? `https://www.google.com/maps?q=${lat},${lng}` : null;
}
