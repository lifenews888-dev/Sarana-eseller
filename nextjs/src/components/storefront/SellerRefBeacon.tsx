'use client';

import { useEffect } from 'react';

/** Борлуулагчийн дэлгүүрт орсон зочныг тухайн борлуулагчид 30 хоног тооцно (cookie серверт тавигдана) */
export default function SellerRefBeacon({ code }: { code: string }) {
  useEffect(() => {
    fetch('/api/affiliate/visit', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }).catch(() => {});
  }, [code]);
  return null;
}
