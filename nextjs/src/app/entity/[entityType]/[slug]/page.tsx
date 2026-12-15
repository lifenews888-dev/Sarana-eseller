'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ENTITY_LABELS, type EntityType } from '@/lib/types/entity';
import { listingMetadataPreviewItems, metadataFieldsForCategory } from '@/lib/listingMetadata';
import EsellerLogo from '@/components/shared/EsellerLogo';
import MobileNav from '@/components/shared/MobileNav';
import SafeImage from '@/components/ui/SafeImage';
import {
  MapPin, Phone, Star, Shield,
  Calendar, MessageCircle, Clock, Award, Heart,
  Share2, Fuel, Gauge, DoorOpen, Ruler, CheckCircle2,
  Mail, Globe, X, Search, Camera, BookOpen,
  ArrowRight,
} from 'lucide-react';

type FeedCardMetadata = Record<string, unknown>;

/* ═══════════════════════════════════════════════════════════════
   Profile types
   ═══════════════════════════════════════════════════════════════ */

interface DemoVehicle {
  id: string; title: string; price: number; year: number; mileage: number;
  fuel: string; image: string; badge?: string; sold?: boolean;
  category?: string; metadata?: FeedCardMetadata;
}

interface DemoProject {
  id: string; title: string; status: string; progress: number;
  image: string; units: number; priceFrom: number; location: string; year: string;
  pricePerSqm?: number; availableUnits?: number; roomChoices?: string[]; category?: string; metadata?: FeedCardMetadata;
}

interface DemoListing {
  id: string; title: string; price: number; image: string;
  sqm: number; rooms: number; district: string; badge?: string;
  category?: string; metadata?: FeedCardMetadata;
}

interface DemoServiceOffering {
  id: string; title: string; price: number; image: string;
  duration?: number; packageName?: string; district?: string; badge?: string;
  category?: string; metadata?: FeedCardMetadata;
}

interface DemoEntity {
  name: string; slug: string; type: EntityType;
  logo?: string; coverImage: string; coverImages?: string[];
  description: string; phone: string; district: string;
  isVerified: boolean; rating: number; reviewCount: number;
  stats: { label: string; value: string }[];
  // Type-specific
  brands?: string[]; vehicles?: DemoVehicle[]; gallery?: string[];
  projects?: DemoProject[]; milestones?: { year: string; text: string }[];
  specialties?: string[]; experience?: number; listings?: DemoListing[];
  serviceListings?: DemoServiceOffering[];
  testimonials?: { name: string; text: string; rating: number }[];
  services?: string[]; awards?: string[];
  website?: string; email?: string; social?: { ig?: string; fb?: string };
}

interface ApiEntityProfile {
  id?: string;
  type?: EntityType | string;
  name?: string;
  slug?: string;
  logo?: string | null;
  profilePhoto?: string | null;
  coverImage?: string | null;
  description?: string | null;
  bio?: string | null;
  phone?: string | null;
  address?: string | null;
  district?: string | null;
  isVerified?: boolean | null;
  rating?: number | null;
  reviewCount?: number | null;
  brands?: string[] | null;
  specialties?: string[] | null;
  experience?: number | null;
  website?: string | null;
  email?: string | null;
}

interface ApiFeedItem {
  id: string;
  title: string;
  category?: string | null;
  price?: number | null;
  images?: string[] | null;
  media?: { type?: string | null; url?: string | null; thumbnail?: string | null }[] | null;
  metadata?: Record<string, unknown> | null;
  district?: string | null;
  tier?: string | null;
}

interface ApiEntityResponse {
  entity?: ApiEntityProfile | null;
  feedItems?: ApiFeedItem[] | null;
}

// Хуурамч (демо) профайлууд устгагдсан — зөвхөн өгөгдлийн сангийн бодит мэдээлэл харуулна.

/* ═══ Helpers ═══ */
function formatPrice(n: number) {
  if (n >= 1000000000) return (n / 1000000000).toFixed(1) + ' тэрбум';
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + ' сая';
  return n.toLocaleString();
}

function feedDetailHref(id: string): string {
  return `/feed/${encodeURIComponent(id)}`;
}

function feedDetailUnitHref(id: string, unit: string): string {
  const params = new URLSearchParams({ unit });
  return `${feedDetailHref(id)}?${params.toString()}`;
}

function normalizePhone(phone?: string | null): string | null {
  const digits = phone?.replace(/[^\d+]/g, '') || '';
  return digits.length >= 6 ? digits : null;
}

function telHref(phone?: string | null): string | null {
  const normalized = normalizePhone(phone);
  return normalized ? `tel:${normalized}` : null;
}

function smsHref(phone?: string | null): string | null {
  const normalized = normalizePhone(phone);
  return normalized ? `sms:${normalized}` : null;
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the textarea fallback for older or stricter browsers.
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

function numberFrom(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[,\s₮]/g, ''));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function stringFrom(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function stringListFrom(value: unknown): string[] {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\n,]/) : [];
  return values
    .map((item) => String(item).trim())
    .filter(Boolean);
}

function firstImage(item: ApiFeedItem, seed: string): string {
  return (
    item.images?.find((url) => typeof url === 'string' && url.trim()) ||
    item.media?.find((media) => media.type === 'IMAGE' && media.url)?.url ||
    item.media?.find((media) => media.thumbnail)?.thumbnail ||
    `https://picsum.photos/seed/${seed}/600/600`
  );
}

function badgeFromTier(tier?: string | null): string | undefined {
  if (tier === 'vip') return 'VIP';
  if (tier === 'featured') return 'Premium';
  return undefined;
}

function mapVehicle(item: ApiFeedItem): DemoVehicle {
  const meta = item.metadata || {};
  return {
    id: item.id,
    title: item.title,
    price: numberFrom(item.price),
    year: numberFrom(meta.year),
    mileage: numberFrom(meta.mileage),
    fuel: stringFrom(meta.fuelType, stringFrom(meta.fuel, '')),
    image: firstImage(item, `vehicle-${item.id}`),
    badge: badgeFromTier(item.tier),
    category: item.category || undefined,
    metadata: meta,
  };
}

function mapProject(item: ApiFeedItem): DemoProject {
  const meta = item.metadata || {};
  const totalUnits = numberFrom(meta.totalUnits, numberFrom(meta.units));
  const fallbackSoldUnits = numberFrom(meta.soldUnits);
  const availableUnits = numberFrom(meta.availableUnits, Math.max(totalUnits - fallbackSoldUnits, 0));
  const soldUnits = Math.max(totalUnits - availableUnits, 0);
  const progress = totalUnits > 0 ? Math.min(100, Math.round((soldUnits / totalUnits) * 100)) : 0;
  return {
    id: item.id,
    title: item.title,
    status: stringFrom(meta.projectStatus, 'Идэвхтэй'),
    progress,
    image: firstImage(item, `project-${item.id}`),
    units: totalUnits,
    priceFrom: numberFrom(item.price, numberFrom(meta.pricePerSqm)),
    pricePerSqm: numberFrom(meta.pricePerSqm),
    availableUnits,
    roomChoices: stringListFrom(meta.roomChoices),
    location: stringFrom(meta.address, item.district || ''),
    year: stringFrom(meta.completionDate, ''),
    category: item.category || undefined,
    metadata: meta,
  };
}

function mapListing(item: ApiFeedItem): DemoListing {
  const meta = item.metadata || {};
  return {
    id: item.id,
    title: item.title,
    price: numberFrom(item.price),
    image: firstImage(item, `listing-${item.id}`),
    sqm: numberFrom(meta.sqm, numberFrom(meta.area)),
    rooms: numberFrom(meta.rooms),
    district: item.district || stringFrom(meta.district, ''),
    badge: badgeFromTier(item.tier),
    category: item.category || undefined,
    metadata: meta,
  };
}

function mapServiceOffering(item: ApiFeedItem): DemoServiceOffering {
  const meta = item.metadata || {};
  return {
    id: item.id,
    title: item.title,
    price: numberFrom(item.price),
    image: firstImage(item, `service-${item.id}`),
    duration: numberFrom(meta.duration),
    packageName: stringFrom(meta.packageName),
    district: item.district || stringFrom(meta.district, ''),
    badge: badgeFromTier(item.tier),
    category: item.category || undefined,
    metadata: meta,
  };
}

function compactMetadataPreviewItems(
  category: string | undefined,
  metadata: FeedCardMetadata | undefined,
  limit: number,
  skipKeys: string[] = [],
) {
  if (!metadata) return [];
  const fields = metadataFieldsForCategory(category);
  return listingMetadataPreviewItems(fields, metadata, limit + skipKeys.length + 4)
    .filter((item) => !skipKeys.includes(item.key))
    .slice(0, limit);
}

function vehicleFallbackMetadata(vehicle: DemoVehicle): FeedCardMetadata {
  const titleParts = vehicle.title.split(/\s+/).filter(Boolean);
  const brand = titleParts[0] || '';
  const model = titleParts.slice(1).join(' ');

  return {
    brand,
    model,
    year: vehicle.year,
    mileage: vehicle.mileage,
    fuelType: vehicle.fuel,
  };
}

function projectFallbackMetadata(project: DemoProject): FeedCardMetadata {
  const availableUnits = typeof project.availableUnits === 'number'
    ? Math.max(project.availableUnits, 0)
    : Math.max(project.units - Math.round((project.units * project.progress) / 100), 0);
  const soldUnits = Math.max(project.units - availableUnits, 0);

  return {
    projectStatus: project.status,
    address: project.location,
    totalUnits: project.units,
    soldUnits,
    availableUnits,
    pricePerSqm: project.pricePerSqm,
    roomChoices: project.roomChoices || [],
    completionDate: project.year,
  };
}

function listingFallbackMetadata(listing: DemoListing): FeedCardMetadata {
  const title = listing.title.toLowerCase();
  const propertyType = title.includes('оффис')
    ? 'Оффис'
    : title.includes('газар')
    ? 'Газар'
    : title.includes('пентхаус')
    ? 'Пентхаус'
    : 'Орон сууц';

  return {
    propertyType,
    listingType: title.includes('түрээс') ? 'Түрээслэх' : 'Худалдах',
    sqm: listing.sqm,
    rooms: listing.rooms,
    district: listing.district,
  };
}

function serviceFallbackMetadata(service: DemoServiceOffering): FeedCardMetadata {
  return {
    duration: service.duration,
    packageName: service.packageName,
    district: service.district,
  };
}

function formatDuration(minutes?: number): string {
  if (!minutes || !Number.isFinite(minutes)) return 'Тохиролцоно';
  if (minutes < 60) return `${minutes.toLocaleString('mn-MN')} мин`;
  const hours = minutes / 60;
  if (hours < 24) {
    const label = Number.isInteger(hours) ? hours.toFixed(0) : hours.toFixed(1);
    return `${label} цаг`;
  }
  const days = hours / 24;
  const label = Number.isInteger(days) ? days.toFixed(0) : days.toFixed(1);
  return `${label} өдөр`;
}

function buildLiveStats(entityType: string, count: number, base?: DemoEntity): DemoEntity['stats'] {
  if (base?.stats?.length) return base.stats;
  if (entityType === 'auto_dealer') {
    return [{ label: 'Одоо байгаа', value: `${count}` }, { label: 'Баталгаатай', value: '✓' }];
  }
  if (entityType === 'company') {
    return [{ label: 'Төсөл', value: `${count}` }, { label: 'Баталгаатай', value: '✓' }];
  }
  return [{ label: 'Идэвхтэй зар', value: `${count}` }, { label: 'Баталгаатай', value: '✓' }];
}

function mergeLiveEntity(entityType: string, slug: string, payload: ApiEntityResponse, base?: DemoEntity): DemoEntity | null {
  if (!payload.entity) return base || null;
  const api = payload.entity;
  const feedItems = payload.feedItems || [];
  const fallbackCover = feedItems[0] ? firstImage(feedItems[0], `entity-${slug}`) : 'https://picsum.photos/seed/eseller-1400/1400';
  const mapped: DemoEntity = {
    name: api.name || base?.name || slug,
    slug: api.slug || base?.slug || slug,
    type: (api.type as EntityType) || (entityType as EntityType),
    logo: api.profilePhoto || api.logo || base?.logo,
    coverImage: api.coverImage || base?.coverImage || fallbackCover,
    coverImages: base?.coverImages || [api.coverImage || fallbackCover],
    description: api.description || api.bio || base?.description || '',
    phone: api.phone || base?.phone || '',
    district: api.district || base?.district || '',
    isVerified: Boolean(api.isVerified ?? base?.isVerified),
    rating: api.rating ?? base?.rating ?? 0,
    reviewCount: api.reviewCount ?? base?.reviewCount ?? 0,
    stats: buildLiveStats(entityType, feedItems.length, base),
    brands: api.brands || base?.brands,
    specialties: api.specialties || base?.specialties,
    experience: api.experience ?? base?.experience,
    gallery: base?.gallery,
    milestones: base?.milestones,
    testimonials: base?.testimonials,
    services: base?.services,
    awards: base?.awards,
    website: api.website || base?.website,
    email: api.email || base?.email,
    social: base?.social,
  };

  if (entityType === 'auto_dealer') mapped.vehicles = feedItems.length ? feedItems.map(mapVehicle) : base?.vehicles;
  if (entityType === 'company') mapped.projects = feedItems.length ? feedItems.map(mapProject) : base?.projects;
  if (entityType === 'agent') mapped.listings = feedItems.length ? feedItems.map(mapListing) : base?.listings;
  if (entityType === 'service') mapped.serviceListings = feedItems.length ? feedItems.map(mapServiceOffering) : base?.serviceListings;
  return mapped;
}

/* ═══ Hero Carousel ═══ */
function HeroCarousel({ images, label, children }: { images: string[]; label: string; children?: React.ReactNode }) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (images.length <= 1) return;
    const t = setInterval(() => setIdx(i => (i + 1) % images.length), 5000);
    return () => clearInterval(t);
  }, [images.length]);

  return (
    <div className="relative h-[340px] md:h-[420px] overflow-hidden">
      {images.map((img, i) => (
        <SafeImage
          key={i}
          src={img}
          alt={label}
          className={cn(
            'absolute inset-0 w-full h-full object-cover transition-opacity duration-1000',
            i === idx ? 'opacity-100' : 'opacity-0'
          )}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
      {images.length > 1 && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex gap-2 z-10">
          {images.map((_, i) => (
            <button
              key={i}
              onClick={() => setIdx(i)}
              className={cn('w-2 h-2 rounded-full transition-all border-none cursor-pointer', i === idx ? 'bg-[var(--esl-bg-card)] w-6' : 'bg-white/40')}
            />
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

/* ═══ Vehicle Card ═══ */
function VehicleCard({ v }: { v: DemoVehicle }) {
  const meta = { ...vehicleFallbackMetadata(v), ...(v.metadata || {}) };
  const specItems = compactMetadataPreviewItems(
    v.category || 'vehicles',
    meta,
    4,
    ['year', 'mileage', 'fuelType', 'fuel'],
  );

  return (
    <Link
      href={feedDetailHref(v.id)}
      aria-label={`${v.title} дэлгэрэнгүй`}
      data-testid={`entity-vehicle-card-${v.id}`}
      className={cn(
      'group block no-underline min-w-[280px] max-w-[320px] rounded-2xl overflow-hidden border border-[var(--esl-border)] bg-[var(--esl-bg-section)] snap-start cursor-pointer transition-all hover:border-[#E8242C]/50 hover:shadow-[0_0_30px_rgba(232,36,44,0.15)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C]',
      v.sold && 'opacity-60'
    )}>
      <div className="relative h-48 overflow-hidden">
        <SafeImage src={v.image} alt={v.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
        {v.badge && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-black bg-[#E8242C] text-white uppercase tracking-wider">
            {v.badge}
          </div>
        )}
        {v.sold && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="text-white font-black text-lg bg-black/60 px-4 py-2 rounded-xl">ЗАРАГДСАН</span>
          </div>
        )}
        <div className="absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-[var(--esl-bg-section)] to-transparent" />
      </div>
      <div className="p-4">
        <h3 className="text-sm font-bold text-white mb-2 group-hover:text-[#E8242C] transition-colors">{v.title}</h3>
        <div className="flex flex-wrap gap-1.5 mb-3">
          <span className="text-[10px] font-semibold text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded">{v.year}</span>
          <span className="text-[10px] font-semibold text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded">{(v.mileage / 1000).toFixed(0)}к км</span>
          <span className="text-[10px] font-semibold text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded">{v.fuel}</span>
        </div>
        {specItems.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {specItems.map((item) => (
              <span key={item.key} className="min-w-0 rounded-lg bg-black/20 px-2 py-1 text-[10px] font-semibold text-[var(--esl-text-secondary)]">
                <span className="block truncate text-white/80">{item.value}</span>
                <span className="block truncate text-[var(--esl-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <p className="text-lg font-black text-[#E8242C]">{formatPrice(v.price)}₮</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/80 transition-colors group-hover:text-[#E8242C]">
            Дэлгэрэнгүй <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ═══ Project Card ═══ */
function ProjectCard({ p }: { p: DemoProject }) {
  const statusColor = p.progress === 100 ? 'text-green-400' : p.progress > 50 ? 'text-blue-400' : 'text-amber-400';
  const meta = { ...projectFallbackMetadata(p), ...(p.metadata || {}) };
  const pricePerSqm = numberFrom(meta.pricePerSqm);
  const availableUnits = numberFrom(meta.availableUnits);
  const availabilityLabel = availableUnits > 0 ? `${availableUnits} айл боломжтой` : 'Хүлээлгийн жагсаалт';
  const availabilityClass = availableUnits > 0
    ? 'border-emerald-400/25 bg-emerald-500/15 text-emerald-200'
    : 'border-amber-400/25 bg-amber-500/15 text-amber-200';
  const roomChoices = stringListFrom(meta.roomChoices).slice(0, 3);
  const specItems = compactMetadataPreviewItems(
    p.category || 'new-buildings',
    meta,
    4,
    ['projectStatus', 'address', 'totalUnits', 'soldUnits', 'availableUnits', 'pricePerSqm', 'completionDate', 'roomChoices'],
  );

  return (
    <article
      data-testid={`entity-project-card-${p.id}`}
      className="group overflow-hidden rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] transition-all hover:border-white/20"
    >
      <Link
        href={feedDetailHref(p.id)}
        aria-label={`${p.title} дэлгэрэнгүй`}
        className="block no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C]"
      >
        <div className="relative h-52 overflow-hidden">
        <SafeImage src={p.image} alt={p.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--esl-bg-section)] via-transparent to-transparent" />
        <div className={cn('absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider', statusColor, 'bg-black/60')}>
          {p.status}
        </div>
        <div className={cn('absolute top-3 right-3 rounded-lg border px-2.5 py-1 text-[10px] font-black', availabilityClass)}>
          {availabilityLabel}
        </div>
      </div>
      <div className="p-5">
        <h3 className="text-base font-black text-white mb-1 group-hover:text-[#E8242C] transition-colors">{p.title}</h3>
        <p className="text-xs text-[var(--esl-text-muted)] flex items-center gap-1 mb-3"><MapPin className="w-3 h-3" /> {p.location}</p>
        {/* Progress bar */}
        <div className="mb-3">
          <div className="flex justify-between text-[10px] text-[var(--esl-text-secondary)] mb-1">
            <span>Ахиц</span>
            <span className="font-bold text-white">{p.progress}%</span>
          </div>
          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[#E8242C] to-[#FF6B6B] rounded-full transition-all" style={{ width: `${p.progress}%` }} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          <div className="bg-white/5 rounded-lg py-2">
            <p className="text-xs font-black text-white">{p.units}</p>
            <p className="text-[9px] text-[var(--esl-text-secondary)]">айл</p>
          </div>
          <div className="bg-white/5 rounded-lg py-2">
            <p className="text-xs font-black text-[#E8242C]">{formatPrice(p.priceFrom)}₮~</p>
            <p className="text-[9px] text-[var(--esl-text-secondary)]">эхлэх үнэ</p>
          </div>
          <div className="bg-white/5 rounded-lg py-2">
            <p className="text-xs font-black text-white">{pricePerSqm ? `${formatPrice(pricePerSqm)}₮` : '—'}</p>
            <p className="text-[9px] text-[var(--esl-text-secondary)]">1м²</p>
          </div>
          <div className="bg-white/5 rounded-lg py-2">
            <p className="text-xs font-black text-white">{p.year}</p>
            <p className="text-[9px] text-[var(--esl-text-secondary)]">он</p>
          </div>
        </div>
      </div>
      </Link>
        {roomChoices.length > 0 && (
          <div className="px-5 pb-3 flex flex-wrap gap-1.5">
            {roomChoices.map((choice) => (
              <Link
                key={choice}
                href={feedDetailUnitHref(p.id, choice)}
                className="rounded-lg bg-black/25 border border-white/10 px-2 py-1 text-[10px] font-semibold text-white/80 no-underline transition hover:border-[#E8242C]/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C]"
                aria-label={`${p.title} ${choice} сонголтыг харах`}
              >
                {choice}
              </Link>
            ))}
          </div>
        )}
        <div className="px-5 pb-5">
          {specItems.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5">
            {specItems.map((item) => (
              <span key={item.key} className="min-w-0 rounded-lg bg-black/20 px-2 py-1 text-[10px] font-semibold text-[var(--esl-text-secondary)]">
                <span className="block truncate text-white/80">{item.value}</span>
                <span className="block truncate text-[var(--esl-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
          )}
        <Link href={feedDetailHref(p.id)} className="mt-4 inline-flex items-center gap-1 text-[11px] font-bold text-white/80 no-underline transition-colors hover:text-[#E8242C]">
          Дэлгэрэнгүй харах <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </article>
  );
}

/* ═══ Listing Card (Agent) ═══ */
function ListingCard({ l }: { l: DemoListing }) {
  const meta = { ...listingFallbackMetadata(l), ...(l.metadata || {}) };
  const specItems = compactMetadataPreviewItems(
    l.category || 'apartment',
    meta,
    5,
    ['sqm', 'rooms', 'district'],
  );

  return (
    <Link
      href={feedDetailHref(l.id)}
      aria-label={`${l.title} дэлгэрэнгүй`}
      data-testid={`entity-listing-card-${l.id}`}
      className="group block no-underline rounded-2xl overflow-hidden border border-[var(--esl-border)] bg-[var(--esl-bg-section)] hover:border-white/20 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C]"
    >
      <div className="relative h-44 overflow-hidden">
        <SafeImage src={l.image} alt={l.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        {l.badge && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-black bg-[#D4AF37] text-black uppercase tracking-wider">
            {l.badge}
          </div>
        )}
        <div className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-[var(--esl-bg-section)] to-transparent" />
      </div>
      <div className="p-4">
        <h3 className="text-sm font-bold text-white mb-1.5 group-hover:text-[#E8242C] transition-colors">{l.title}</h3>
        <div className="flex flex-wrap gap-2 mb-2">
          {l.sqm > 0 && <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1"><Ruler className="w-2.5 h-2.5" /> {l.sqm}м²</span>}
          {l.rooms > 0 && <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1"><DoorOpen className="w-2.5 h-2.5" /> {l.rooms} өрөө</span>}
          {l.district && <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1"><MapPin className="w-2.5 h-2.5" /> {l.district}</span>}
        </div>
        {specItems.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {specItems.map((item) => (
              <span key={item.key} className="min-w-0 rounded-lg bg-black/20 px-2 py-1 text-[10px] font-semibold text-[var(--esl-text-secondary)]">
                <span className="block truncate text-white/80">{item.value}</span>
                <span className="block truncate text-[var(--esl-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <p className="text-base font-black text-[#E8242C]">{formatPrice(l.price)}₮</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/80 transition-colors group-hover:text-[#E8242C]">
            Дэлгэрэнгүй <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ═══ Testimonial Card ═══ */
function ServiceCard({ s }: { s: DemoServiceOffering }) {
  const meta = { ...serviceFallbackMetadata(s), ...(s.metadata || {}) };
  const specItems = compactMetadataPreviewItems(
    s.category || 'tech-it-services',
    meta,
    4,
    ['duration', 'packageName', 'district'],
  );

  return (
    <Link
      href={feedDetailHref(s.id)}
      aria-label={`${s.title} дэлгэрэнгүй`}
      data-testid={`entity-service-card-${s.id}`}
      className="group block no-underline rounded-2xl overflow-hidden border border-[var(--esl-border)] bg-[var(--esl-bg-section)] hover:border-white/20 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C]"
    >
      <div className="relative h-44 overflow-hidden">
        <SafeImage src={s.image} alt={s.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        {s.badge && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-black bg-[#E8242C] text-white uppercase tracking-wider">
            {s.badge}
          </div>
        )}
        <div className="absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-[var(--esl-bg-section)] to-transparent" />
      </div>
      <div className="p-4">
        <h3 className="text-sm font-bold text-white mb-1.5 group-hover:text-[#E8242C] transition-colors">{s.title}</h3>
        <div className="flex flex-wrap gap-2 mb-2">
          <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" /> {formatDuration(s.duration)}
          </span>
          {s.packageName && (
            <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1">
              <BookOpen className="w-2.5 h-2.5" /> {s.packageName}
            </span>
          )}
          {s.district && (
            <span className="text-[10px] text-[var(--esl-text-muted)] bg-white/5 px-2 py-0.5 rounded flex items-center gap-1">
              <MapPin className="w-2.5 h-2.5" /> {s.district}
            </span>
          )}
        </div>
        {specItems.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {specItems.map((item) => (
              <span key={item.key} className="min-w-0 rounded-lg bg-black/20 px-2 py-1 text-[10px] font-semibold text-[var(--esl-text-secondary)]">
                <span className="block truncate text-white/80">{item.value}</span>
                <span className="block truncate text-[var(--esl-text-muted)]">{item.label}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <p className="text-base font-black text-[#E8242C]">{formatPrice(s.price)}₮</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/80 transition-colors group-hover:text-[#E8242C]">
            Дэлгэрэнгүй <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}

function TestimonialCard({ t }: { t: { name: string; text: string; rating: number } }) {
  return (
    <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-5 min-w-[300px] snap-start">
      <div className="flex gap-0.5 mb-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={cn('w-3.5 h-3.5', i < t.rating ? 'text-amber-400 fill-amber-400' : 'text-[#333]')} />
        ))}
      </div>
      <p className="text-sm text-[var(--esl-text-muted)] leading-relaxed mb-3">&quot;{t.text}&quot;</p>
      <p className="text-xs font-bold text-[var(--esl-text-muted)]">— {t.name}</p>
    </div>
  );
}

/* ═══ Stat Card ═══ */
function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center p-4 bg-[var(--esl-bg-elevated)] rounded-xl border border-[var(--esl-border)]">
      <p className="text-2xl font-black text-[var(--esl-text-primary)] mb-0.5">{value}</p>
      <p className="text-[11px] text-[var(--esl-text-secondary)] font-semibold">{label}</p>
    </div>
  );
}

/* ═══ MAIN PAGE ═══ */
export default function EntityProfilePage() {
  const params = useParams();
  const entityType = Array.isArray(params.entityType) ? params.entityType[0] : params.entityType as string;
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug as string;
  const demoEntity: DemoEntity | undefined = undefined;
  const [activeTab, setActiveTab] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<DemoVehicle | null>(null);
  const [selectedProject, setSelectedProject] = useState<DemoProject | null>(null);
  const [selectedListing, setSelectedListing] = useState<DemoListing | null>(null);
  const [liveEntity, setLiveEntity] = useState<DemoEntity | null>(null);
  const [loadingEntity, setLoadingEntity] = useState(() => !demoEntity);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const entity = liveEntity || demoEntity;

  useEffect(() => {
    if (!entityType || !slug) return;
    let cancelled = false;
    fetch(`/api/entity/${encodeURIComponent(entityType)}/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) return null;
        return await res.json() as ApiEntityResponse;
      })
      .then((payload) => {
        if (!cancelled && payload?.entity) {
          setLiveEntity(mergeLiveEntity(entityType, slug, payload, demoEntity));
        }
      })
      .catch(() => {
        if (!cancelled) setLiveEntity(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingEntity(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType, slug, demoEntity]);

  if (!entity && loadingEntity) {
    return (
      <div className="min-h-screen bg-[var(--esl-bg-page)] flex items-center justify-center">
        <div className="text-center">
          <Search className="w-16 h-16 mb-4 mx-auto animate-pulse" style={{ color: 'var(--esl-text-muted)' }} />
          <h2 className="text-xl font-black text-white mb-2">Уншиж байна</h2>
          <p className="text-sm text-[var(--esl-text-muted)]">Дэлгүүрийн мэдээлэл болон заруудыг ачаалж байна</p>
        </div>
      </div>
    );
  }

  if (!entity) {
    return (
      <div className="min-h-screen bg-[var(--esl-bg-page)] flex items-center justify-center">
        <div className="text-center">
          <Search className="w-16 h-16 mb-4 mx-auto" style={{ color: 'var(--esl-text-muted)' }} />
          <h2 className="text-xl font-black text-white mb-2">Олдсонгүй</h2>
          <p className="text-sm text-[var(--esl-text-muted)] mb-4">Энэ хуудас байхгүй эсвэл устсан байна</p>
          <Link href="/feed" className="text-sm text-[#E8242C] font-bold no-underline hover:underline">← Зарын булан руу</Link>
        </div>
      </div>
    );
  }

  const tabs = entityType === 'auto_dealer'
    ? ['Машинууд', 'Галерей', 'Үнэлгээ', 'Тухай']
    : entityType === 'company'
    ? ['Төслүүд', 'Галерей', 'Үнэлгээ', 'Тухай']
    : entityType === 'service'
    ? ['Үйлчилгээ', 'Үнэлгээ', 'Тухай']
    : ['Зарууд', 'Үнэлгээ', 'Тухай'];

  const coverImages = entity.coverImages || [entity.coverImage];
  const tel = telHref(entity.phone);
  const sms = smsHref(entity.phone);
  const actionButtonClass = 'flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer no-underline';
  const iconButtonClass = 'w-10 h-10 rounded-xl bg-white/10 border border-[var(--esl-border)] flex items-center justify-center transition cursor-pointer';
  const modalMessageClass = 'flex-1 h-12 bg-[var(--esl-bg-elevated)] text-[var(--esl-text-primary)] font-bold rounded-xl border border-[var(--esl-border)] text-sm flex items-center justify-center gap-2 hover:opacity-80 transition no-underline';

  const copyProfileLink = async () => {
    const url = window.location.href;
    await copyText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      {/* ── Nav ── */}
      <nav className="fixed top-0 left-0 right-0 z-[10080] bg-black/60 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-6xl mx-auto h-14 flex items-center px-4 gap-3">
          <Link href="/feed" className="flex items-center gap-2 no-underline shrink-0">
            <EsellerLogo size={22} />
            <span className="text-base font-black text-white hidden sm:block">eseller<span className="text-[#E8242C]">.mn</span></span>
          </Link>
          <div className="flex-1" />
          <Link href="/feed" className="text-xs font-semibold text-[var(--esl-text-muted)] no-underline hover:text-[var(--esl-text-primary)] transition">Зарын булан</Link>
          <Link href="/shops" className="text-xs font-semibold text-[var(--esl-text-muted)] no-underline hover:text-[var(--esl-text-primary)] transition">Дэлгүүрүүд</Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <HeroCarousel images={coverImages} label={entity.name}>
        <div className="absolute bottom-0 left-0 right-0 p-6 md:p-10 z-10">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-end sm:items-end gap-5">
            {/* Avatar */}
            <div className="w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden border-3 border-white/20 shadow-2xl shrink-0 bg-[var(--esl-bg-card-hover)]">
              {entity.logo ? (
                <SafeImage src={entity.logo} alt={entity.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl font-black text-white bg-gradient-to-br from-[#E8242C] to-[#FF6B6B]">
                  {entity.name.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h1 className="text-2xl md:text-3xl font-black text-white drop-shadow-lg">{entity.name}</h1>
                {entity.isVerified && <Shield className="w-5 h-5 text-blue-400 fill-blue-400" />}
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold bg-white/15 backdrop-blur-md text-white px-2.5 py-1 rounded-full">
                  {ENTITY_LABELS[entity.type]?.emoji} {ENTITY_LABELS[entity.type]?.label}
                </span>
                <div className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span className="text-sm font-bold text-white">{entity.rating}</span>
                  <span className="text-xs text-white/60">({entity.reviewCount})</span>
                </div>
                {entity.district && (
                  <span className="text-xs text-white/70 flex items-center gap-1"><MapPin className="w-3 h-3" /> {entity.district}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </HeroCarousel>

      {/* ── Action bar ── */}
      <div className="sticky top-14 z-40 bg-[var(--esl-bg-page)]/95 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
          {showPhone && tel ? (
            <a
              href={tel}
              className={`${actionButtonClass} bg-[#E8242C] text-white hover:bg-[#CC0000] border border-[#E8242C]`}
              aria-label={`${entity.name} руу залгах`}
            >
              <Phone className="w-4 h-4" />
              {entity.phone}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setShowPhone(true)}
              disabled={!tel}
              className={`${actionButtonClass} border-none ${tel ? 'bg-[#E8242C] text-white hover:bg-[#CC0000]' : 'bg-white/10 text-[var(--esl-text-muted)] cursor-not-allowed'}`}
            >
              <Phone className="w-4 h-4" />
              Залгах
            </button>
          )}
          {sms ? (
            <a
              href={sms}
              className={`${actionButtonClass} bg-white/10 text-white hover:bg-white/15 border border-[var(--esl-border)]`}
              aria-label={`${entity.name} руу мессеж бичих`}
            >
              <MessageCircle className="w-4 h-4" /> Мессеж
            </a>
          ) : (
            <button
              type="button"
              disabled
              className={`${actionButtonClass} bg-white/10 text-[var(--esl-text-muted)] border border-[var(--esl-border)] cursor-not-allowed`}
            >
              <MessageCircle className="w-4 h-4" /> Мессеж
            </button>
          )}
          <button
            type="button"
            onClick={() => setSaved((value) => !value)}
            aria-pressed={saved}
            aria-label={saved ? 'Хадгалсан жагсаалтаас хасах' : 'Хадгалах'}
            title={saved ? 'Хадгалсан' : 'Хадгалах'}
            className={`${iconButtonClass} ${saved ? 'text-[#E8242C] border-[#E8242C]/70 bg-[#E8242C]/10' : 'text-[var(--esl-text-muted)] hover:text-[#E8242C]'}`}
          >
            <Heart className={cn('w-4 h-4', saved && 'fill-current')} />
          </button>
          <button
            type="button"
            onClick={copyProfileLink}
            aria-label={copied ? 'Профайлын линк хуулагдлаа' : 'Профайлын линк хуулах'}
            title={copied ? 'Линк хуулагдлаа' : 'Хуваалцах'}
            className={`${iconButtonClass} ${copied ? 'text-emerald-300 border-emerald-300/60 bg-emerald-400/10' : 'text-[var(--esl-text-muted)] hover:text-white'}`}
          >
            <Share2 className="w-4 h-4" />
          </button>
          {copied && (
            <span className="text-xs font-semibold text-emerald-300">Линк хуулагдлаа</span>
          )}
          <div className="flex-1" />
          {entity.website && (
            <a href={`https://${entity.website}`} target="_blank" rel="noopener" className="text-xs text-[var(--esl-text-muted)] hover:text-[var(--esl-text-primary)] transition no-underline flex items-center gap-1">
              <Globe className="w-3 h-3" /> {entity.website}
            </a>
          )}
        </div>
      </div>

      {/* ── Stats ── */}
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {entity.stats.map((s, i) => <StatCard key={i} label={s.label} value={s.value} />)}
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="max-w-6xl mx-auto px-4 mb-6">
        <div className="flex gap-1 bg-[var(--esl-bg-elevated)] rounded-xl p-1">
          {tabs.map((tab, i) => (
            <button
              key={tab}
              onClick={() => setActiveTab(i)}
              className={cn(
                'flex-1 py-2.5 rounded-lg text-sm font-semibold border-none cursor-pointer transition-all',
                activeTab === i ? 'bg-[#E8242C] text-white' : 'bg-transparent text-[var(--esl-text-muted)] hover:text-[var(--esl-text-primary)]'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="max-w-6xl mx-auto px-4 pb-24">

        {/* === AUTO DEALER: Vehicles === */}
        {entityType === 'auto_dealer' && activeTab === 0 && entity.vehicles && (
          <div>
            {/* Brands */}
            {entity.brands && (
              <div className="flex gap-3 mb-6 flex-wrap">
                {entity.brands.map(b => (
                  <span key={b} className="text-xs font-bold text-[var(--esl-text-muted)] bg-white/5 border border-[var(--esl-border)] px-4 py-2 rounded-xl">{b}</span>
                ))}
              </div>
            )}
            {/* Scrollable vehicle cards */}
            <div ref={scrollRef} className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 scrollbar-hide" style={{ scrollbarWidth: 'none' }}>
                {entity.vehicles.map(v => <VehicleCard key={v.id} v={v} />)}
            </div>
            <p className="text-xs text-[var(--esl-text-secondary)] mt-2 text-center">← Гулсуулж бүх машиныг харна уу →</p>

            {/* Vehicle Detail Modal */}
            {selectedVehicle && (
              <div className="fixed inset-0 z-[10080] flex items-center justify-center p-4" onClick={() => setSelectedVehicle(null)}>
                <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
                <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] overflow-hidden" onClick={e => e.stopPropagation()}>
                  <button onClick={() => setSelectedVehicle(null)} className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white cursor-pointer border-none">
                    <X className="w-4 h-4" />
                  </button>
                  <SafeImage src={selectedVehicle.image} alt={selectedVehicle.title} className="w-full h-64 object-cover" />
                  <div className="p-6">
                    <h2 className="text-xl font-black text-[var(--esl-text-primary)] mb-2">{selectedVehicle.title}</h2>
                    <p className="text-2xl font-black text-[#E8242C] mb-4">{formatPrice(selectedVehicle.price)}₮</p>
                    <div className="grid grid-cols-3 gap-3 mb-5">
                      <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                        <Calendar className="w-4 h-4 text-[var(--esl-text-muted)] mx-auto mb-1" />
                        <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedVehicle.year}</p>
                        <p className="text-[10px] text-[var(--esl-text-secondary)]">Он</p>
                      </div>
                      <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                        <Gauge className="w-4 h-4 text-[var(--esl-text-muted)] mx-auto mb-1" />
                        <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedVehicle.mileage.toLocaleString()} км</p>
                        <p className="text-[10px] text-[var(--esl-text-secondary)]">Гүйлт</p>
                      </div>
                      <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                        <Fuel className="w-4 h-4 text-[var(--esl-text-muted)] mx-auto mb-1" />
                        <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedVehicle.fuel}</p>
                        <p className="text-[10px] text-[var(--esl-text-secondary)]">Түлш</p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <button onClick={() => { setShowPhone(true); setSelectedVehicle(null); }} className="flex-1 h-12 bg-[#E8242C] text-white font-bold rounded-xl border-none cursor-pointer text-sm flex items-center justify-center gap-2 hover:bg-[#CC0000] transition">
                        <Phone className="w-4 h-4" /> Залгах
                      </button>
                      {sms ? (
                        <a href={sms} className={modalMessageClass}>
                          <MessageCircle className="w-4 h-4" /> Мессеж
                        </a>
                      ) : (
                        <button type="button" disabled className={`${modalMessageClass} cursor-not-allowed opacity-60`}>
                          <MessageCircle className="w-4 h-4" /> Мессеж
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Listing Detail Modal */}
            {selectedListing && (
              <div className="fixed inset-0 z-[10080] flex items-center justify-center p-4" onClick={() => setSelectedListing(null)}>
                <div className="absolute inset-0 bg-black/70" />
                <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] overflow-hidden" onClick={e => e.stopPropagation()}>
                  <button onClick={() => setSelectedListing(null)} className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white cursor-pointer border-none">
                    <X className="w-4 h-4" />
                  </button>
                  <SafeImage src={selectedListing.image} alt={selectedListing.title} className="w-full h-64 object-cover" />
                  <div className="p-5">
                    <h2 className="text-xl font-black text-[var(--esl-text-primary)] mb-2">{selectedListing.title}</h2>
                    <p className="text-2xl font-black text-[#E8242C] mb-4">{formatPrice(selectedListing.price)}₮</p>
                    <div className="grid grid-cols-3 gap-3 mb-4">
                      <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                        <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.sqm}м²</p>
                        <p className="text-[10px] text-[var(--esl-text-secondary)]">Талбай</p>
                      </div>
                      {selectedListing.rooms > 0 && (
                        <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                          <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.rooms}</p>
                          <p className="text-[10px] text-[var(--esl-text-secondary)]">Өрөө</p>
                        </div>
                      )}
                      <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                        <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.district}</p>
                        <p className="text-[10px] text-[var(--esl-text-secondary)]">Дүүрэг</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => { setShowPhone(true); setSelectedListing(null); }} className="flex-1 h-12 bg-[#E8242C] text-white font-bold rounded-xl border-none cursor-pointer text-sm flex items-center justify-center gap-2 hover:bg-[#CC0000] transition">
                        <Phone className="w-4 h-4" /> Залгах
                      </button>
                      {sms ? (
                        <a href={sms} className={modalMessageClass}>
                          <MessageCircle className="w-4 h-4" /> Мессеж
                        </a>
                      ) : (
                        <button type="button" disabled className={`${modalMessageClass} cursor-not-allowed opacity-60`}>
                          <MessageCircle className="w-4 h-4" /> Мессеж
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === COMPANY: Projects === */}
        {entityType === 'company' && activeTab === 0 && entity.projects && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {entity.projects.map(p => <ProjectCard key={p.id} p={p} />)}
          </div>
        )}

        {/* === AGENT: Listings === */}
        {entityType === 'agent' && activeTab === 0 && entity.listings && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {entity.listings.map(l => <ListingCard key={l.id} l={l} />)}
          </div>
        )}

        {/* === SERVICE: Offerings === */}
        {entityType === 'service' && activeTab === 0 && (
          <div className="space-y-5">
            {entity.services && (
              <div className="flex flex-wrap gap-2">
                {entity.services.map((service) => (
                  <span key={service} className="rounded-xl border border-[var(--esl-border)] bg-white/5 px-3 py-2 text-xs font-semibold text-[var(--esl-text-muted)]">
                    {service}
                  </span>
                ))}
              </div>
            )}
            {entity.serviceListings?.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {entity.serviceListings.map(s => <ServiceCard key={s.id} s={s} />)}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--esl-border)] bg-white/5 p-6 text-sm text-[var(--esl-text-muted)]">
                Одоогоор нийтэлсэн үйлчилгээ алга.
              </div>
            )}
          </div>
        )}

        {/* === Gallery (auto_dealer tab 1, company tab 1) === */}
        {((entityType === 'auto_dealer' && activeTab === 1) || (entityType === 'company' && activeTab === 1)) && entity.gallery && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {entity.gallery.map((img, i) => (
              <div key={i} className="aspect-[4/3] rounded-xl overflow-hidden group cursor-pointer">
                <SafeImage src={img} alt={`${entity.name} gallery ${i + 1}`} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
              </div>
            ))}
          </div>
        )}

        {/* === Reviews === */}
        {((entityType === 'auto_dealer' && activeTab === 2) || (entityType === 'company' && activeTab === 2) || (entityType === 'agent' && activeTab === 1) || (entityType === 'service' && activeTab === 1)) && (
          <div>
            {/* Rating summary */}
            <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6 mb-6 flex items-center gap-6 flex-wrap">
              <div className="text-center">
                <p className="text-5xl font-black text-white">{entity.rating}</p>
                <div className="flex gap-0.5 justify-center my-1.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn('w-4 h-4', i < Math.round(entity.rating) ? 'text-amber-400 fill-amber-400' : 'text-[#333]')} />
                  ))}
                </div>
                <p className="text-xs text-[var(--esl-text-muted)]">{entity.reviewCount} үнэлгээ</p>
              </div>
              <div className="flex-1 space-y-1.5">
                {[5, 4, 3, 2, 1].map(n => {
                  const count = entity.testimonials?.filter(t => t.rating === n).length || 0;
                  const pct = entity.testimonials?.length ? (count / entity.testimonials.length) * 100 : 0;
                  return (
                    <div key={n} className="flex items-center gap-2">
                      <span className="text-xs text-[var(--esl-text-muted)] w-4">{n}</span>
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] text-[var(--esl-text-secondary)] w-4">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Testimonials */}
            {entity.testimonials && (
              <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4" style={{ scrollbarWidth: 'none' }}>
                {entity.testimonials.map((t, i) => <TestimonialCard key={i} t={t} />)}
              </div>
            )}
          </div>
        )}

        {/* === About === */}
        {((entityType === 'auto_dealer' && activeTab === 3) || (entityType === 'company' && activeTab === 3) || (entityType === 'agent' && activeTab === 2) || (entityType === 'service' && activeTab === 2)) && (
          <div className="space-y-6">
            <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6">
              <p className="text-sm text-[var(--esl-text-muted)] leading-relaxed">{entity.description}</p>
            </div>

            {/* Agent specific */}
            {entity.experience && (
              <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6">
                <h3 className="text-sm font-bold text-white mb-3">Мэдээлэл</h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Clock className="w-4 h-4 text-[#E8242C]" /> {entity.experience} жилийн туршлага</div>
                  {entity.specialties?.map(s => (
                    <div key={s} className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><CheckCircle2 className="w-4 h-4 text-green-400" /> {s}</div>
                  ))}
                </div>
              </div>
            )}

            {/* Milestones */}
            {entity.milestones && (
              <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6">
                <h3 className="text-sm font-bold text-white mb-4">Түүх</h3>
                <div className="space-y-4 relative">
                  <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-white/10" />
                  {entity.milestones.map((m, i) => (
                    <div key={i} className="flex gap-4 items-start relative">
                      <div className="w-4 h-4 rounded-full bg-[#E8242C] border-2 border-[var(--esl-bg-page)] shrink-0 z-10" />
                      <div>
                        <p className="text-xs font-bold text-[#E8242C]">{m.year}</p>
                        <p className="text-sm text-[var(--esl-text-muted)]">{m.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Awards */}
            {entity.awards && (
              <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6">
                <h3 className="text-sm font-bold text-white mb-3">Шагнал & Гэрчилгээ</h3>
                <div className="space-y-2">
                  {entity.awards.map((a, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]">
                      <Award className="w-4 h-4 text-amber-400" /> {a}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Contact */}
            <div className="bg-white/5 border border-[var(--esl-border)] rounded-2xl p-6">
              <h3 className="text-sm font-bold text-white mb-3">Холбоо барих</h3>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Phone className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.phone}</div>
                {entity.email && <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Mail className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.email}</div>}
                {entity.website && <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Globe className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.website}</div>}
                {entity.district && <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><MapPin className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.district} дүүрэг</div>}
                {entity.social?.ig && <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Camera className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.social.ig}</div>}
                {entity.social?.fb && <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><BookOpen className="w-4 h-4 text-[var(--esl-text-muted)]" /> {entity.social.fb}</div>}
              </div>
            </div>
          </div>
        )}
      </div>

      {selectedProject && (
        <div className="fixed inset-0 z-[10080] flex items-center justify-center p-4" onClick={() => setSelectedProject(null)}>
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] overflow-hidden" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedProject(null)} className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white cursor-pointer border-none">
              <X className="w-4 h-4" />
            </button>
            <SafeImage src={selectedProject.image} alt={selectedProject.title} className="w-full h-64 object-cover" />
            <div className="p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-white/10 text-[var(--esl-text-secondary)]">
                  {selectedProject.status}
                </span>
              </div>
              <h2 className="text-xl font-black text-[var(--esl-text-primary)] mb-2">{selectedProject.title}</h2>
              <p className="text-sm text-[var(--esl-text-muted)] flex items-center gap-1 mb-4">
                <MapPin className="w-4 h-4" /> {selectedProject.location}
              </p>
              <div className="mb-5">
                <div className="flex justify-between text-xs text-[var(--esl-text-secondary)] mb-1">
                  <span>Ахиц</span>
                  <span className="font-bold text-[var(--esl-text-primary)]">{selectedProject.progress}%</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-[#E8242C] to-[#FF6B6B] rounded-full" style={{ width: `${selectedProject.progress}%` }} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-5 sm:grid-cols-4">
                <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                  <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedProject.units}</p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">айл</p>
                </div>
                <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                  <p className="text-sm font-bold text-[#E8242C]">{formatPrice(selectedProject.priceFrom)}₮~</p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">эхлэх үнэ</p>
                </div>
                <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                  <p className="text-sm font-bold text-[var(--esl-text-primary)]">
                    {selectedProject.pricePerSqm ? `${formatPrice(selectedProject.pricePerSqm)}₮` : '—'}
                  </p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">1м²</p>
                </div>
                <div className="bg-[var(--esl-bg-elevated)] rounded-xl p-3 text-center">
                  <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedProject.year}</p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">он</p>
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setShowPhone(true); setSelectedProject(null); }} className="flex-1 h-12 bg-[#E8242C] text-white font-bold rounded-xl border-none cursor-pointer text-sm flex items-center justify-center gap-2 hover:bg-[#CC0000] transition">
                  <Phone className="w-4 h-4" /> Залгах
                </button>
                <button onClick={() => setSelectedProject(null)} className="flex-1 h-12 bg-[var(--esl-bg-elevated)] text-[var(--esl-text-primary)] font-bold rounded-xl border border-[var(--esl-border)] cursor-pointer text-sm flex items-center justify-center gap-2 hover:opacity-80 transition">
                  Хаах
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedListing && (
        <div className="fixed inset-0 z-[10080] flex items-center justify-center p-4" onClick={() => setSelectedListing(null)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] overflow-hidden" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedListing(null)} className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white cursor-pointer border-none">
              <X className="w-4 h-4" />
            </button>
            <SafeImage src={selectedListing.image} alt={selectedListing.title} className="w-full h-64 object-cover" />
            <div className="p-5">
              <h2 className="text-xl font-black text-[var(--esl-text-primary)] mb-2">{selectedListing.title}</h2>
              <p className="text-2xl font-black text-[#E8242C] mb-4">{formatPrice(selectedListing.price)}₮</p>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                  <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.sqm}м²</p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">Талбай</p>
                </div>
                {selectedListing.rooms > 0 && (
                  <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                    <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.rooms}</p>
                    <p className="text-[10px] text-[var(--esl-text-secondary)]">Өрөө</p>
                  </div>
                )}
                <div className="text-center p-2 bg-[var(--esl-bg-section)] rounded-lg">
                  <p className="text-sm font-bold text-[var(--esl-text-primary)]">{selectedListing.district}</p>
                  <p className="text-[10px] text-[var(--esl-text-secondary)]">Дүүрэг</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setShowPhone(true); setSelectedListing(null); }} className="flex-1 h-12 bg-[#E8242C] text-white font-bold rounded-xl border-none cursor-pointer text-sm flex items-center justify-center gap-2 hover:bg-[#CC0000] transition">
                  <Phone className="w-4 h-4" /> Залгах
                </button>
                {sms ? (
                  <a href={sms} className={modalMessageClass}>
                    <MessageCircle className="w-4 h-4" /> Мессеж
                  </a>
                ) : (
                  <button type="button" disabled className={`${modalMessageClass} cursor-not-allowed opacity-60`}>
                    <MessageCircle className="w-4 h-4" /> Мессеж
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <MobileNav />
    </div>
  );
}
