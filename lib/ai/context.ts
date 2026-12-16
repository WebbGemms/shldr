import { eq, and } from 'drizzle-orm';
import { db } from '@/db';
import { trips, wishlistDestinations, rankedCities, travelers } from '@/db/schema';

export interface SanitizedTripContext {
  id: string;
  title: string;
  status: string;
  type: string;
  startDate: string;
  endDate: string;
  originAirport: string | null;
  destinationCity: string | null;
  destinationCountry: string | null;
  destinations: Array<{
    city: string;
    state: string | null;
    country: string;
    arrivalDate: string | null;
    departureDate: string | null;
  }>;
  reservations: Array<{
    type: string;
    title: string;
    providerName: string | null;
    startDateTime: string;
    endDateTime: string | null;
    location: string | null;
  }>;
  travelerCount: number;
}

export interface AgentAccountContext {
  accountId: string;
  trip: SanitizedTripContext | null;
  upcomingTrips: Array<{
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    destinationCity: string | null;
    destinationCountry: string | null;
  }>;
  wishlist: Array<{
    city: string | null;
    country: string;
    note: string | null;
  }>;
  topRankedCities: Array<{
    city: string;
    country: string;
    rankOrder: number | null;
  }>;
}

const PII_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/g, // SSN-like
  /\b(?:\d[ -]*?){13,19}\b/g, // Payment card numbers
];

export function redactSensitivePii(input: string): string {
  let out = input;
  for (const pattern of PII_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

/**
 * Loads account and optional trip context for Gemini agents.
 * Deliberately excludes passport numbers, KTN, redress numbers, and encrypted travel docs.
 */
export async function loadAgentContext(
  accountId: string,
  tripId?: string | null
): Promise<AgentAccountContext> {
  let tripContext: SanitizedTripContext | null = null;

  if (tripId) {
    const trip = await db.query.trips.findFirst({
      where: and(eq(trips.id, tripId), eq(trips.accountId, accountId)),
      with: {
        tripDestinations: true,
        reservations: true,
      },
    });

    if (trip) {
      const tripTravelers = await db.query.travelers.findMany({
        where: eq(travelers.tripId, trip.id),
        columns: { id: true },
      });

      tripContext = {
        id: trip.id,
        title: trip.title,
        status: trip.status,
        type: trip.type,
        startDate: trip.startDate,
        endDate: trip.endDate,
        originAirport: trip.originAirport,
        destinationCity: trip.destinationCity,
        destinationCountry: trip.destinationCountry,
        destinations: trip.tripDestinations.map((d) => ({
          city: d.city,
          state: d.state,
          country: d.country,
          arrivalDate: d.arrivalDate,
          departureDate: d.departureDate,
        })),
        reservations: trip.reservations.map((r) => ({
          type: r.type,
          title: r.title,
          providerName: r.providerName,
          startDateTime: r.startDateTime.toISOString(),
          endDateTime: r.endDateTime ? r.endDateTime.toISOString() : null,
          location: r.location,
        })),
        travelerCount: Math.max(1, tripTravelers.length),
      };
    }
  }

  const [accountTrips, wishlistRows, rankedRows] = await Promise.all([
    db.query.trips.findMany({
      where: eq(trips.accountId, accountId),
      orderBy: (t, { desc }) => [desc(t.startDate)],
      limit: 8,
      columns: {
        id: true,
        title: true,
        startDate: true,
        endDate: true,
        destinationCity: true,
        destinationCountry: true,
      },
    }),
    db.query.wishlistDestinations.findMany({
      where: eq(wishlistDestinations.accountId, accountId),
      limit: 12,
      columns: {
        city: true,
        country: true,
        note: true,
      },
    }),
    db.query.rankedCities.findMany({
      where: eq(rankedCities.accountId, accountId),
      orderBy: (t, { asc }) => [asc(t.rankOrder)],
      limit: 10,
      columns: {
        city: true,
        country: true,
        rankOrder: true,
      },
    }),
  ]);

  return {
    accountId,
    trip: tripContext,
    upcomingTrips: accountTrips,
    wishlist: wishlistRows,
    topRankedCities: rankedRows,
  };
}
