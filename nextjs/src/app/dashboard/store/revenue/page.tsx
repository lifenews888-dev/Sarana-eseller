import { redirect } from 'next/navigation';

// Хуучин хуудас (зохиомол тоо / ажилладаггүй татах товчтой байсан) — мөнгөний бүх мэдээлэл «Мөнгө & комисс»-д
export default function StoreRevenueRedirect() {
  redirect('/dashboard/store/money');
}
