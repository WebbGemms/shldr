import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import {
  aiItineraryProposalArtifactSchema,
  applyItineraryProposalSchema,
  type AiItineraryProposalArtifact,
} from '@/packages/shared/src/ai';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { aiMessages } from '@/db/schema';
import { requireTripOrAccountAccess } from '@/lib/ai/auth';
import { applyItineraryProposal } from '@/lib/ai/apply-proposal';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ messageId: string }> }
) {
  const { messageId } = await params;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const message = await db.query.aiMessages.findFirst({
    where: eq(aiMessages.id, messageId),
    with: { conversation: true },
  });
  if (!message || !message.conversation) {
    return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = applyItineraryProposalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const targetTripId = parsed.data.targetTripId ?? message.conversation.tripId ?? undefined;
  const access = await requireTripOrAccountAccess(
    message.conversation.accountId,
    targetTripId,
    session.user.id,
    true
  );
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let proposal: AiItineraryProposalArtifact | undefined = parsed.data.proposal;
  if (!proposal && Array.isArray(message.artifacts)) {
    const found = message.artifacts.find(
      (a): a is AiItineraryProposalArtifact =>
        typeof a === 'object' &&
        a !== null &&
        (a as { kind?: string }).kind === 'itinerary_proposal'
    );
    if (found) {
      proposal = aiItineraryProposalArtifactSchema.parse(found);
    }
  }

  if (!proposal) {
    return NextResponse.json(
      { error: 'No itinerary proposal found on this message' },
      { status: 400 }
    );
  }

  const result = await applyItineraryProposal({
    accountId: message.conversation.accountId,
    userId: session.user.id,
    messageId: message.id,
    proposal,
    targetTripId,
  });

  return NextResponse.json(result);
}
