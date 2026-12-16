import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { confirmBookingIntentSchema } from '@/packages/shared/src/ai';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { bookingIntents, reservations } from '@/db/schema';
import { requireTripOrAccountAccess } from '@/lib/ai/auth';
import {
  getDirectBookingProvider,
  loadDecryptedPassengersForBooking,
} from '@/lib/ai/booking/provider';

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

  const body = await request.json().catch(() => ({}));
  const parsed = confirmBookingIntentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const tripId = parsed.data.tripId ?? intent.tripId ?? undefined;
  const access = await requireTripOrAccountAccess(
    intent.accountId,
    tripId,
    session.user.id,
    true
  );
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let confirmationNumber = parsed.data.confirmationNumber ?? intent.confirmationNumber ?? null;
  let externalOrderId = intent.externalOrderId ?? null;
  let totalCost = parsed.data.totalCost ?? intent.quotedPrice ?? null;
  let currency = parsed.data.currency ?? intent.currency ?? null;

  if (parsed.data.directCheckout) {
    const provider = getDirectBookingProvider(intent.provider);
    if (!provider || !provider.isConfigured()) {
      return NextResponse.json(
        { error: `Direct booking provider "${intent.provider}" is not configured` },
        { status: 503 }
      );
    }
    if (!intent.externalOfferId) {
      return NextResponse.json(
        { error: 'No external offer ID available for direct checkout' },
        { status: 400 }
      );
    }

    const passengers = await loadDecryptedPassengersForBooking(
      parsed.data.travelerIds ?? []
    );
    const order = await provider.executeOrder({
      offerId: intent.externalOfferId,
      passengers,
      quotedPrice: totalCost || '0.00',
      currency: currency || 'USD',
    });

    externalOrderId = order.externalOrderId;
    confirmationNumber = order.confirmationNumber;
    totalCost = order.totalPrice;
    currency = order.currency;
  }

  let reservationId = intent.reservationId;
  if (parsed.data.createReservation && tripId && !reservationId) {
    const meta = (intent.metadata ?? {}) as Record<string, unknown>;
    const startRaw = typeof meta.startDateTime === 'string' ? meta.startDateTime : null;
    const endRaw = typeof meta.endDateTime === 'string' ? meta.endDateTime : null;
    const startDate = startRaw ? new Date(startRaw) : new Date();
    const endDate = endRaw ? new Date(endRaw) : null;

    const [createdRes] = await db
      .insert(reservations)
      .values({
        tripId,
        type: intent.type,
        title: intent.title,
        confirmationNumber,
        providerName: intent.provider,
        providerWebsite: intent.deepLinkUrl,
        startDateTime: Number.isNaN(startDate.getTime()) ? new Date() : startDate,
        endDateTime: endDate && !Number.isNaN(endDate.getTime()) ? endDate : null,
        location: typeof meta.location === 'string' ? meta.location : null,
        currency,
        totalCost,
        notes: typeof meta.notes === 'string' ? meta.notes : null,
        source: 'ai_agent',
        createdBy: session.user.id,
      })
      .returning();

    reservationId = createdRes.id;
  }

  const [updated] = await db
    .update(bookingIntents)
    .set({
      status: 'booked',
      tripId: tripId ?? intent.tripId,
      reservationId,
      externalOrderId,
      confirmationNumber,
      quotedPrice: totalCost,
      currency,
      bookedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(bookingIntents.id, intentId))
    .returning();

  return NextResponse.json({ intent: updated, reservationId });
}
