import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isCronAuthorized } from '@/lib/cron-auth';
import { requireAdminDB } from '@/lib/api-auth';
import { syncShopFeed } from '@/lib/feed-sync';

export const maxDuration = 300;

// Админ холбосон бүх дэлгүүрийн feed-ийг хугацаа нь болсон үед дахин татна
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    const admin = await requireAdminDB(req);
    if (admin instanceof NextResponse) return admin;
  }
  const feeds = await prisma.storeIntegration.findMany({ where: { feedUrl: { not: null } }, select: { shopId: true, feedInterval: true, lastSyncAt: true } });
  const now = Date.now();
  const due = feeds.filter((f) => !f.lastSyncAt || now - f.lastSyncAt.getTime() >= (f.feedInterval || 360) * 60e3).slice(0, 20);
  const results: Record<string, unknown> = {};
  for (const f of due) {
    try { results[f.shopId] = await syncShopFeed(f.shopId); } catch (e) { results[f.shopId] = { error: e instanceof Error ? e.message : String(e) }; }
  }
  return NextResponse.json({ checked: feeds.length, synced: due.length, results });
}
