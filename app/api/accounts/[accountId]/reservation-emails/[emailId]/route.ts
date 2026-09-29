import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { accountMembers, reservationEmails } from '@/db/schema';

const updateSchema = z.object({ tripType: z.enum(['personal', 'work']) });

async function requireEditor(request: NextRequest, accountId: string) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const membership = await db.query.accountMembers.findFirst({
    where: and(eq(accountMembers.accountId, accountId), eq(accountMembers.userId, session.user.id)),
  });
  if (!membership || membership.role === 'viewer') return null;
  return session;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ accountId: string; emailId: string }> }) {
  const { accountId, emailId } = await params;
  const session = await requireEditor(request, accountId);
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const parsed = updateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const [updated] = await db.update(reservationEmails).set({
    tripType: parsed.data.tripType,
    updatedAt: new Date(),
  }).where(and(
    eq(reservationEmails.id, emailId),
    eq(reservationEmails.accountId, accountId),
    eq(reservationEmails.userId, session.user.id),
  )).returning();
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ accountId: string; emailId: string }> }) {
  const { accountId, emailId } = await params;
  const session = await requireEditor(request, accountId);
  if (!session) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const [deleted] = await db.delete(reservationEmails).where(and(
    eq(reservationEmails.id, emailId),
    eq(reservationEmails.accountId, accountId),
    eq(reservationEmails.userId, session.user.id),
  )).returning({ id: reservationEmails.id });
  if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
