import { redirect } from 'next/navigation';

// «Инфлюэнсер» түвшин +1–5% урамшуулал амладаг байсан ч шимтгэлийн тооцоонд хэзээ ч ордоггүй байв
// (шимтгэлийг дэлгүүр өөрөө тогтоож, өөрөө төлдөг). Худал амлалт өгөхгүйн тулд самбар руу чиглүүлнэ.
export default function InfluencerApplyPage() {
  redirect('/dashboard/affiliate');
}
