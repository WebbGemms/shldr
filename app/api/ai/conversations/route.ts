import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { createAiConversationSchema } from '@/packages/shared/src/ai';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { aiConversations } from '@/db/schema';
import { requireTripOrAccountAccess } from '@/lib/ai/auth';

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get('accountId');
  const tripId = searchParams.get('tripId');
  if (!accountId) {
    return NextResponse.json({ error: 'accountId required' }, { status: 400 });
  }

  const access = await requireTripOrAccountAccess(accountId, tripId, session.user.id);
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const conditions = [eq(aiConversations.accountId, accountId)];
  if (tripId) {
    conditions.push(eq(aiConversations.tripId, tripId));
  }

  const conversations = await db.query.aiConversations.findMany({
    where: and(...conditions),
    orderBy: [desc(aiConversations.updatedAt)],
    limit: 30,
  });

  return NextResponse.json(conversations);
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const parsed = createAiConversationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { accountId, tripId, title } = parsed.data;
  const access = await requireTripOrAccountAccess(accountId, tripId, session.user.id);
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const [created] = await db
    .insert(aiConversations)
    .values({
      accountId,
      tripId: tripId ?? null,
      userId: session.user.id,
      title: title || (tripId ? 'Trip Assistant' : 'New Travel Chat'),
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}
