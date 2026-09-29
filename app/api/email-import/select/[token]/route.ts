import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { pendingEmailImports } from '@/db/schema';
import { resolveImportAccount } from '@/lib/hostinger-email';

const selectionSchema = z.object({ accountId: z.string().uuid() });

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const pending = await db.query.pendingEmailImports.findFirst({ where: eq(pendingEmailImports.token, token) });
  if (!pending || pending.consumed || pending.expiresAt <= new Date()) {
    return NextResponse.json({ error: 'This import link is invalid or has expired' }, { status: 410 });
  }
  const resolved = await resolveImportAccount(pending.senderEmail);
  if (resolved.status !== 'ambiguous') return NextResponse.json({ error: 'Account choices are no longer available' }, { status: 409 });
  return NextResponse.json({ accounts: resolved.candidates.filter((candidate) => pending.candidateAccountIds.includes(candidate.accountId)).map((candidate) => ({ id: candidate.accountId, name: candidate.accountName })) });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = selectionSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid account choice' }, { status: 400 });
  const pending = await db.query.pendingEmailImports.findFirst({ where: eq(pendingEmailImports.token, token) });
  if (!pending || pending.consumed || pending.expiresAt <= new Date()) {
    return NextResponse.json({ error: 'This import link is invalid or has expired' }, { status: 410 });
  }
  if (!pending.candidateAccountIds.includes(parsed.data.accountId)) {
    return NextResponse.json({ error: 'Invalid account choice' }, { status: 403 });
  }
  const resolved = await resolveImportAccount(pending.senderEmail, parsed.data.accountId);
  if (resolved.status !== 'resolved') return NextResponse.json({ error: 'Account is no longer available' }, { status: 409 });

  const [claimed] = await db.update(pendingEmailImports).set({ consumed: true }).where(and(
    eq(pendingEmailImports.id, pending.id),
    eq(pendingEmailImports.consumed, false),
  )).returning({ id: pendingEmailImports.id });
  if (!claimed) return NextResponse.json({ error: 'This import has already been handled' }, { status: 409 });

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? request.nextUrl.origin).replace(/\/$/, '');
  const payload = { ...(pending.payload as Record<string, unknown>), accountId: parsed.data.accountId };
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.HOSTINGER_WEBHOOK_BEARER_TOKEN) headers.Authorization = `Bearer ${process.env.HOSTINGER_WEBHOOK_BEARER_TOKEN}`;
  else if (process.env.WEBHOOK_SECRET) headers['x-webhook-secret'] = process.env.WEBHOOK_SECRET;

  try {
    const response = await fetch(`${appUrl}/api/webhooks/email-import`, { method: 'POST', headers, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Import failed');
    return NextResponse.json({ success: true, tripId: data.tripId });
  } catch (error) {
    await db.update(pendingEmailImports).set({ consumed: false }).where(eq(pendingEmailImports.id, pending.id));
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Import failed' }, { status: 502 });
  }
}
