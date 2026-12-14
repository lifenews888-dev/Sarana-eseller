'use client';

import Link from 'next/link';
import { Building2, Car, Clock, Download, Home, Package, Palette, Wrench } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { DashboardPage, DashboardHeader } from '@/components/dashboard/DashboardShell';

/*
 * Дэлгүүрийн төрөл.
 * Өмнө нь энд 7 алхамтай "дахин тохируулах" хөтөч байсан: нэрээс шинэ slug үүсгэж дэлгүүрийн хаягийг
 * (хуваалцсан холбоос, QR) солих, үнэгүй бараа үүсгэх, хадгалалт амжилтгүй болсон ч "Бэлэн боллоо" гэж харуулах,
 * сонгосон төрөл (агент, авто …) сервер дээр огт хадгалагддаггүй зэрэг алдаатай байв.
 */
const TYPES: Record<string, { label: string; desc: string; icon: typeof Package }> = {
  store: { label: 'Дэлгүүр', desc: 'Бараа бүтээгдэхүүн зарах онлайн дэлгүүр', icon: Package },
  product: { label: 'Дэлгүүр', desc: 'Бараа бүтээгдэхүүн зарах онлайн дэлгүүр', icon: Package },
  pre_order: { label: 'Захиалгын дэлгүүр', desc: 'Гадаадаас захиалж оруулдаг бараа', icon: Clock },
  agent: { label: 'Үл хөдлөхийн агент', desc: 'Орон сууц, газар, оффисын зуучлал', icon: Home },
  company: { label: 'Барилгын компани', desc: 'Шинэ барилга, орон сууцны төсөл', icon: Building2 },
  auto_dealer: { label: 'Авто худалдаа', desc: 'Автомашин борлуулах', icon: Car },
  service: { label: 'Үйлчилгээ', desc: 'Цаг захиалгатай үйлчилгээ', icon: Wrench },
  digital: { label: 'Дижитал бараа', desc: 'Файл, лиценз, онлайн хичээл', icon: Download },
};

export default function ShopTypePage() {
  const { user } = useAuth();
  const key = (user?.entityType || 'store') as string;
  const t = TYPES[key] || TYPES.store;
  const Icon = t.icon;

  return (
    <DashboardPage>
      <DashboardHeader badge="Дэлгүүрийн тохиргоо" title="Дэлгүүрийн төрөл" subtitle="Төрлөөс хамаарч самбарын цэс, дэлгүүрийн хуудасны бүтэц өөр байна." />

      <section className="mb-5 flex items-center gap-4 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E8242C]/10 text-[#E8242C]"><Icon className="h-6 w-6" /></div>
        <div>
          <p className="m-0 text-xs text-[var(--esl-text-muted)]">Одоогийн төрөл</p>
          <p className="m-0 text-lg font-black text-[var(--esl-text-primary)]">{t.label}</p>
          <p className="m-0 text-xs text-[var(--esl-text-secondary)]">{t.desc}</p>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5 text-sm text-[var(--esl-text-secondary)]">
        <p className="m-0 mb-2 font-bold text-[var(--esl-text-primary)]">Төрлөө солих бол</p>
        <p className="m-0">
          Төрөл солиход бараа, захиалга, дэлгүүрийн холбоос нөлөөлөх тул одоогоор дэмжлэгээр дамжуулж сольдог.
          eseller-ийн чатаар эсвэл <Link href="/help" className="font-bold text-[#E8242C] no-underline">Тусламж</Link> хэсгээс хүсэлтээ илгээнэ үү.
          Эсвэл өөр төрлийн шинэ бизнес{' '}
          <Link href="/become-seller" className="font-bold text-[#E8242C] no-underline">нэмж нээж</Link> болно.
        </p>
        <Link href="/dashboard/store/store-settings" prefetch={false}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--esl-bg-section)] px-4 py-2.5 text-sm font-bold text-[var(--esl-text-primary)] no-underline">
          <Palette className="h-4 w-4" /> Нэр, лого, өнгө, нүүр хуудас засах →
        </Link>
      </section>
    </DashboardPage>
  );
}
