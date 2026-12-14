import { redirect } from 'next/navigation';

// Жолоочийн "орлого" нь зохиомол тоо байсан тул хүргэлтийн түүх рүү шилжүүлнэ
export default function DeliveryEarningsPage() {
  redirect('/dashboard/delivery/history');
}
