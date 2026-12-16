import { eq, and } from 'drizzle-orm';
import type { AiItineraryProposalArtifact } from '@/packages/shared/src/ai';
import { db } from '@/db';
import {
  trips,
  tripMembers,
  tripDestinations,
  reservations,
  aiMessages,
} from '@/db/schema';

export async function applyItineraryProposal(params: {
  accountId: string;
  userId: string;
  messageId: string;
  proposal: AiItineraryProposalArtifact;
  targetTripId?: string;
}): Promise<{ tripId: string; createdReservationIds: string[] }> {
  const { accountId, userId, messageId, proposal, targetTripId } = params;

  return db.transaction(async (tx) => {
    let tripId = targetTripId;

    if (tripId) {
      const existing = await tx.query.trips.findFirst({
        where: and(eq(trips.id, tripId), eq(trips.accountId, accountId)),
      });
      if (!existing) {
        throw new Error('Target trip not found in this account');
      }
    } else {
      const [createdTrip] = await tx
        .insert(trips)
        .values({
          accountId,
          title: proposal.title,
          description: proposal.description ?? null,
          status: 'planning',
          type: 'personal',
          startDate: proposal.startDate,
          endDate: proposal.endDate,
          originAirport: proposal.originAirport ?? null,
          destinationCity:
            proposal.destinationCity ?? proposal.destinations[0]?.city ?? null,
          destinationCountry:
            proposal.destinationCountry ?? proposal.destinations[0]?.country ?? null,
          createdBy: userId,
        })
        .returning();

      tripId = createdTrip.id;

      await tx.insert(tripMembers).values({
        tripId,
        userId,
        role: 'editor',
      });
    }

    if (proposal.destinations.length > 0) {
      const existingDestinations = await tx.query.tripDestinations.findMany({
        where: eq(tripDestinations.tripId, tripId),
      });
      const existingKeys = new Set(
        existingDestinations.map(
          (d) => `${d.city.toLowerCase()}::${d.country.toLowerCase()}`
        )
      );

      let sortIdx = existingDestinations.length;
      for (const dest of proposal.destinations) {
        const key = `${dest.city.toLowerCase()}::${dest.country.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        await tx.insert(tripDestinations).values({
          tripId,
          city: dest.city,
          state: dest.state ?? null,
          country: dest.country,
          arrivalDate: dest.arrivalDate ?? null,
          departureDate: dest.departureDate ?? null,
          sortOrder: String(sortIdx++),
        });
      }
    }

    const createdReservationIds: string[] = [];
    for (const item of proposal.reservations) {
      const startDate = new Date(item.startDateTime);
      if (Number.isNaN(startDate.getTime())) continue;
      const endDate = item.endDateTime ? new Date(item.endDateTime) : null;

      const [createdRes] = await tx
        .insert(reservations)
        .values({
          tripId,
          type: item.type,
          title: item.title,
          providerName: item.providerName ?? null,
          providerWebsite: item.bookingUrl ?? null,
          startDateTime: startDate,
          endDateTime: endDate && !Number.isNaN(endDate.getTime()) ? endDate : null,
          location: item.location ?? null,
          currency: item.currency ?? null,
          totalCost: item.totalCost ?? null,
          notes: item.notes ?? null,
          source: 'ai_agent',
          createdBy: userId,
        })
        .returning();

      createdReservationIds.push(createdRes.id);
    }

    await tx
      .update(aiMessages)
      .set({
        appliedAt: new Date(),
        appliedTripId: tripId,
      })
      .where(eq(aiMessages.id, messageId));

    return { tripId, createdReservationIds };
  });
}
