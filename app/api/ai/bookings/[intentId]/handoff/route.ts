import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { bookingIntents } from '@/db/schema';
import { requireTripOrAccountAccess } from '@/lib/ai/auth';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ intentId: string }> }
) {
  const { intentId } = await params;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const intent = await db.query.bookingIntents.findFirst({
    where: eq(bookingIntents.id, intentId),
  });
  if (!intent) return NextResponse.json({ error: 'Booking intent not found' }, { status: 404 });

  const access = await requireTripOrAccountAccess(
    intent.accountId,
    intent.tripId,
    session.user.id,
    true
  );
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const [updated] = await db
    .update(bookingIntents)
    .set({
      status: intent.status === 'booked' ? 'booked' : 'handoff_opened',
      handoffOpenedAt: intent.handoffOpenedAt ?? new Date(),
      updatedAt: new Date(),
    })
    .where(eq(bookingIntents.id, intentId))
    .returning();

  return NextResponse.json({
    intent: updated,
    deepLinkUrl: updated.deepLinkUrl,
  });
}
