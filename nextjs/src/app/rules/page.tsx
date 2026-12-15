import Link from 'next/link';
import type { Metadata } from 'next';
import { Ban, CheckCircle2, Scale } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';

export const metadata: Metadata = {
  title: 'Шударга байдлын дүрэм',
  description: 'eseller.mn — шударга хөдөлмөр, шударга өгөөж. Борлуулагч, дэлгүүр, худалдан авагчийн дүрэм, зөрчлийн үр дагавар.',
  alternates: { canonical: 'https://eseller.mn/rules' },
};

const ALLOWED = [
  'Барааг өөрийн нэр, хувийн хуудас, групп, чатаараа үнэн зөв тайлбартай хуваалцах',
  'Найз нөхөд, танилдаа санал болгож, тэдний худалдан авалтаас шимтгэл авах',
  'Өөрийн дэлгүүрийн хаягаа (нэр.eseller.mn) нийтэд түгээх',
];

const FORBIDDEN = [
  { t: 'Өөрөөсөө худалдан авах', d: 'Өөрийн холбоосоор өөрөө, эсвэл өөрийн утас, хоёр дахь данс, гэр бүлийнхнээр дамжуулан захиалж шимтгэл гаргах. Систем автоматаар илрүүлж, шимтгэл тооцохгүй.' },
  { t: 'Хуурамч бүртгэл', d: 'Бусдын нэр, регистр, банкны дансаар бүртгүүлэх; нэг хүн олон борлуулагчийн бүртгэлтэй байх.' },
  { t: 'Худал мэдээлэл', d: 'Барааны тухай байхгүй хямдрал, бэлэг, баталгаа, эмчилгээний нөлөө амлах; бусад брэнд, байгууллагыг дуурайх.' },
  { t: 'Хуурамч захиалга, буцаалт', d: 'Шимтгэл, урамшуулал авахын тулд захиалаад цуцлах, хүлээн авсан барааг "ирээгүй" гэх.' },
  { t: 'Хуурамч үнэлгээ', d: 'Үнэлгээг зөвхөн барааг худалдан авч хүлээн авсан хүн бичнэ.' },
  { t: 'Спам, хүчээр түгээх', d: 'Зөвшөөрөлгүй мессеж бөөнөөр илгээх, бусдын сайтад далд холбоос суулгах.' },
  { t: 'Хүн элсүүлж мөнгө олох', d: 'eseller нь бараа зарж орлого олох систем. "Хүн татаад доод шатнаас нь хувь ав" гэх олон шатлалт схем хориотой.' },
];

const CONSEQUENCES = [
  'Тухайн захиалгын шимтгэл тооцогдохгүй, төлөгдөөгүй шимтгэл хүчингүй болно',
  'Борлуулагч / дэлгүүрийн эрх түр эсвэл бүрмөсөн хаагдана',
  'Луйврын шинжтэй үйлдлийг холбогдох хууль хяналтын байгууллагад мэдэгдэнэ',
];

/** Шударга байдлын дүрэм — борлуулагч, дэлгүүр, худалдан авагч бүгдэд */
export default function RulesPage() {
  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <Navbar />
      <main className="mx-auto max-w-[860px] px-4 pb-24 pt-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16a34a] px-3 py-1 text-xs font-bold text-white"><Scale size={13} /> Шударга байдлын дүрэм</span>
        <h1 className="mt-4 text-[clamp(26px,4vw,40px)] font-black leading-tight tracking-tight text-[var(--esl-text-primary)]">Шударга хөдөлмөр — шударга өгөөж</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--esl-text-secondary)]">
          eseller.mn нь хүн бүр бараа зарж, бодит орлоготой болох боломж юм. Үүнийг хамгаалахын тулд дүрмийг буруугаар ашиглах, луйвардах боломжийг
          систем өөрөө хаадаг: борлуулагч бүр бодит хүн гэдгээ баталгаажуулж, дэлгүүр бүр итгэлийн шаардлага хангаж, мөнгө бараа хүргэгдэж маргаангүй дуусах хүртэл дундын дансанд хадгалагдана.
        </p>

        <section className="mt-8 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
          <h2 className="m-0 text-lg font-extrabold text-[var(--esl-text-primary)]">Зөв арга</h2>
          <ul className="m-0 mt-3 list-none space-y-2 p-0">
            {ALLOWED.map((a) => (
              <li key={a} className="flex gap-2 text-sm text-[var(--esl-text-secondary)]"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#16a34a]" /> {a}</li>
            ))}
          </ul>
        </section>

        <section className="mt-4 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
          <h2 className="m-0 text-lg font-extrabold text-[var(--esl-text-primary)]">Хориотой</h2>
          <ul className="m-0 mt-3 list-none space-y-3 p-0">
            {FORBIDDEN.map((f) => (
              <li key={f.t} className="flex gap-2">
                <Ban size={17} className="mt-0.5 shrink-0 text-red-500" />
                <div>
                  <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{f.t}</p>
                  <p className="m-0 text-sm text-[var(--esl-text-secondary)]">{f.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/5 p-6">
          <h2 className="m-0 text-lg font-extrabold text-[var(--esl-text-primary)]">Зөрчвөл</h2>
          <ul className="m-0 mt-3 list-disc space-y-1.5 pl-5 text-sm text-[var(--esl-text-secondary)]">
            {CONSEQUENCES.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </section>

        <section className="mt-4 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
          <h2 className="m-0 mb-2 text-lg font-extrabold text-[var(--esl-text-primary)]">Систем юуг автоматаар шалгадаг вэ</h2>
          Борлуулагчийн утас, регистр, банкны данс давхардаж байгаа эсэх · захиалагчийн болон хүргэлтийн утас борлуулагчийнхтай ижил эсэх ·
          дэлгүүр өөрийн барааг борлуулагчаар зарж байгаа эсэх · үнэлгээ бичигч барааг үнэхээр худалдан авсан эсэх · нэг хүний давтан товшилт.
          Шимтгэл нь худалдан авагч бараагаа хүлээн авч, 72 цагийн дотор маргаан гараагүй үед л баталгаажна.
        </section>

        <p className="mt-6 text-center text-sm text-[var(--esl-text-muted)]">
          Зөрчил харвал <a href="mailto:info@eseller.mn" className="font-semibold text-[#16a34a] no-underline">info@eseller.mn</a> хаягаар мэдэгдээрэй.
        </p>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}
