export interface FlightConfirmationLike {
  type: string;
  confirmationNumber: string | null;
  providerName: string | null;
}

/**
 * Fill in missing confirmation numbers on flight reservations when a trip has
 * multiple flight legs that clearly belong to the same booking. We group by
 * provider name (airline) first; if every flight for that airline shares one
 * confirmation/PNR, we copy it to the legs where it was missing. This handles
 * TripIt's iCal feed, which often only lists the confirmation on the first leg.
 */
export function propagateSharedFlightConfirmations<T extends FlightConfirmationLike>(
  reservations: T[],
): T[] {
  const flights = reservations.filter((r) => r.type === 'flight');
  if (flights.length < 2) return reservations;

  const uniqueConfirmations = (items: T[]) => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.confirmationNumber) set.add(item.confirmationNumber);
    }
    return set;
  };

  // Group by provider name (airline). Missing provider names get their own group.
  const byProvider = new Map<string | null, T[]>();
  for (const flight of flights) {
    const key = flight.providerName?.trim() || null;
    const arr = byProvider.get(key) ?? [];
    arr.push(flight);
    byProvider.set(key, arr);
  }

  for (const group of byProvider.values()) {
    if (group.length < 2) continue;
    const confirmations = uniqueConfirmations(group);
    if (confirmations.size !== 1) continue;
    const shared = confirmations.values().next().value as string;
    for (const flight of group) {
      if (!flight.confirmationNumber) flight.confirmationNumber = shared;
    }
  }

  // Fallback: if a flight is still missing a confirmation and there is exactly
  // one confirmation across all trip flights, apply it globally.
  const allConfirmations = uniqueConfirmations(flights);
  if (allConfirmations.size === 1) {
    const shared = allConfirmations.values().next().value as string;
    for (const flight of flights) {
      if (!flight.confirmationNumber) flight.confirmationNumber = shared;
    }
  }

  return reservations;
}
