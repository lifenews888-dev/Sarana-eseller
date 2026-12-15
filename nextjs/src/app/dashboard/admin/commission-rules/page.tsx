'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Шимтгэлийн тохиргоо нэг газар — /dashboard/admin/commission
export default function CommissionRulesRedirect() {
  const r = useRouter();
  useEffect(() => { r.replace('/dashboard/admin/commission'); }, [r]);
  return null;
}
