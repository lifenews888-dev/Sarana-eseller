'use client';

import Navbar from '@/components/shared/Navbar';
import { usePlatformFeePct } from '@/lib/hooks/usePlatformFee';
import Footer from '@/components/shared/Footer';

const sections = [
  {
    title: '1. ЕРӨНХИЙ НӨХЦӨЛ',
    items: [
      'Eseller.mn нь Монгол Улсын хууль тогтоомжийн хүрээнд үйл ажиллагаа явуулна.',
      'Хэрэглэгч бүртгүүлснээр энэхүү нөхцлийг хүлээн зөвшөөрсөнд тооцно.',
      'Eseller.mn нь платформын үйлчилгээ үзүүлэгч бөгөөд борлуулагч биш юм.',
    ],
  },
  {
    title: '2. ХЭРЭГЛЭГЧИЙН ҮҮРЭГ',
    items: [
      'Бүртгэлийн мэдээллийг үнэн зөв оруулах.',
      'Хуулиар хориглосон бараа, үйлчилгээ байршуулахгүй байх.',
      'Бусад хэрэглэгчийн эрхийг хүндэтгэх.',
    ],
  },
  {
    title: '3. ДЭЛГҮҮРИЙН ЭЗНИЙ ҮҮРЭГ',
    items: [
      'Барааны чанар, тайлбарын үнэн зөв байдалд хариуцлага хүлээнэ.',
      'Захиалгыг заасан хугацаанд биелүүлнэ.',
      'Буцаалтын бодлогыг тодорхой заана.',
    ],
  },
  {
    title: '4. БОРЛУУЛАГЧ/AFFILIATE',
    items: [
      'Борлуулагч нь дэлгүүрийн эзний зөвшөөрлөөр бараа борлуулна.',
      'Commission хувийг дэлгүүрийн эзэн тохируулна.',
      'Хуурамч борлуулалт хийхийг хориглоно.',
    ],
  },
  {
    title: '5. ГЭРЭЭТ БАЙГУУЛЛАГА',
    items: [
      'Гэрээт компани Eseller.mn-тэй гэрээ байгуулсны дараа зар оруулах эрхтэй.',
      'Агентууд гэрээт компанийн нэрийн өмнөөс зар оруулна.',
      'Commission хуваалт: Платформ {FEE}% + Агент % + Компани % (гэрээгээр тохируулна).',
      'Сар бүрийн 1-нд нэхэмжлэл гарна.',
    ],
  },
  {
    title: '6. ТӨЛБӨР',
    items: [
      'QPay болон бусд цахим төлбөрийн хэрэгсэл ашиглана.',
      'Төлбөрийн баталгаажуулалт дууссаны дараа захиалга баталгаажна.',
      'Буцаалтын төлбөрийг 3-5 ажлын өдөрт шилжүүлнэ.',
    ],
  },
  {
    title: '7. ТАТВАРЫН ҮҮРЭГ',
    items: [
      'Дэлгүүрийн эзэн Монгол Улсын татварын хуулиа өөрөө хариуцна.',
      'Жилийн борлуулалт 50,000,000₮ давбал МТА-д НӨАТ бүртгэл шаардлагатай.',
      'Eseller.mn мэдэгдэл илгээх боловч татварын зөвлөгөө өгөхгүй.',
      'Борлуулагч/агентын commission-оос ХХОАТ 10%-ийг Eseller.mn суутгана.',
    ],
  },
  {
    title: '8. COMMISSION СИСТЕМ',
    items: [
      'Платформын шимтгэл: {FEE}%.',
      'Affiliate commission: дэлгүүр тохируулна (5-30%).',
      'Зарын зуучлал: зарын эзэн тохируулна (0-15%).',
      'ESL-XXXXXX баталгаажуулалтын код 48 цагийн дотор хүчинтэй.',
      'Маргаан гарвал admin 48 цагт шийдвэрлэнэ.',
    ],
  },
  {
    title: '9. ХУВИЙН МЭДЭЭЛЭЛ',
    items: [
      'Хэрэглэгчийн мэдээллийг гуравдагч талд дамжуулахгүй.',
      'Cookie болон analytics ашиглаж платформын чанарыг сайжруулна.',
      'Хэрэглэгч өөрийн мэдээллийг устгуулах хүсэлт гаргах эрхтэй.',
    ],
  },
  {
    title: '10. МАРГААНЫ ШИЙДВЭРЛЭЛТ',
    items: [
      'Маргааныг эхлээд платформ дээр шийдвэрлэнэ.',
      'Шийдвэрлэгдэхгүй бол Монголын Арбитрын шүүхэд хандана.',
      'Монгол Улсын хууль тогтоомж үйлчилнэ.',
    ],
  },
];

export default function TermsPage() {
  const feePct = usePlatformFeePct();
  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <Navbar />
      <div className="max-w-3xl mx-auto px-6 py-20">
        <h1 className="text-3xl font-bold text-[var(--esl-text)] mb-2">Үйлчилгээний нөхцөл</h1>
        <p className="text-sm text-[var(--esl-text-secondary)] mb-8">
          Сүүлд шинэчилсэн: 2026 оны 4-р сарын 6
        </p>

        <div className="space-y-8">
          {sections.map((section) => (
            <div key={section.title}>
              <h2 className="text-lg font-semibold text-[var(--esl-text)] mb-3">{section.title}</h2>
              <ul className="space-y-2">
                {section.items.map((item, i) => (
                  <li key={i} className="flex gap-2 text-sm text-[var(--esl-text-secondary)]">
                    <span className="text-[var(--esl-text-disabled)] shrink-0">
                      {section.title.split('.')[0]}.{i + 1}
                    </span>
                    {item.replace('{FEE}', String(feePct))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 p-4 bg-[var(--esl-bg-section)] rounded-xl border border-[var(--esl-border)] text-sm text-[var(--esl-text-secondary)]">
          <p>Асуулт байвал <strong>info@eseller.mn</strong> хаягаар холбогдоно уу.</p>
        </div>
      </div>
      <Footer />
    </div>
  );
}
