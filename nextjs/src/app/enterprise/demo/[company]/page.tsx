import { redirect } from 'next/navigation';

// Өмнө нь бодит компаниудын (Номин, Хаан банк) нэр, логогоор зохиомол тоо, хамтын ажиллагаа харуулдаг байсан.
// Ийм гэрээ байхгүй тул хуудсыг хасаж, багцын хуудас руу чиглүүлнэ.
export default function EnterpriseDemoPage() {
  redirect('/enterprise/pricing');
}
