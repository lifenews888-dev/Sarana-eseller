import { permanentRedirect } from 'next/navigation';

/** Хуучин борлуулагчийн хуудас → шинэ борлуулагчийн дэлгүүр (/s/нэр, субдомайн дээр нэр.eseller.mn) */
export default async function SellerPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  permanentRedirect(`/s/${encodeURIComponent(decodeURIComponent(username).toLowerCase())}`);
}
