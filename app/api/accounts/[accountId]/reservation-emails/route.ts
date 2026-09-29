import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { accountMembers, reservationEmails } from '@/db/schema';
import { normalizeEmail } from '@/lib/hostinger-email';

const createSchema = z.object({
  email: z.string().email().max(255),
  tripType: z.enum(['personal', 'work']).default('personal'),
});

export async function GET(request: NextRequest, { params }: { params: Promise<{ accountId: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { accountId } = await params;
  const membership = await db.query.accountMembers.findFirst({
    where: and(eq(accountMembers.accountId, accountId), eq(accountMembers.userId, session.user.id)),
  });
  if (!membership) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const rows = await db.query.reservationEmails.findMany({
    where: and(eq(reservationEmails.accountId, accountId), eq(reservationEmails.userId, session.user.id)),
    orderBy: (t, { asc }) => [asc(t.email)],
  });
  return NextResponse.json(rows);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ accountId: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { accountId } = await params;
  const membership = await db.query.accountMembers.findFirst({
    where: and(eq(accountMembers.accountId, accountId), eq(accountMembers.userId, session.user.id)),
  });
  if (!membership || membership.role === 'viewer') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const email = normalizeEmail(parsed.data.email);
  if (!email) return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });

  try {
    const [created] = await db.insert(reservationEmails).values({
      accountId,
      userId: session.user.id,
      email,
      tripType: parsed.data.tripType,
    }).returning();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'This email is already accepted for this account' }, { status: 409 });
    }
    throw error;
  }
}
