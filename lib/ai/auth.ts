import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { accountMembers, tripMembers, trips } from '@/db/schema';

export async function requireAccountAccess(
  accountId: string,
  userId: string,
  requireEditor = false
) {
  const member = await db.query.accountMembers.findFirst({
    where: and(
      eq(accountMembers.accountId, accountId),
      eq(accountMembers.userId, userId)
    ),
  });
  if (!member) return null;
  if (requireEditor && member.role === 'viewer') return null;
  return member;
}

export async function requireTripOrAccountAccess(
  accountId: string,
  tripId: string | null | undefined,
  userId: string,
  requireEditor = false
) {
  const accountMember = await requireAccountAccess(accountId, userId, requireEditor);
  if (accountMember) return accountMember;

  if (!tripId) return null;

  const trip = await db.query.trips.findFirst({
    where: and(eq(trips.id, tripId), eq(trips.accountId, accountId)),
  });
  if (!trip) return null;

  const tripMember = await db.query.tripMembers.findFirst({
    where: and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)),
  });
  if (!tripMember) return null;
  if (requireEditor && tripMember.role === 'viewer') return null;
  return tripMember;
}
