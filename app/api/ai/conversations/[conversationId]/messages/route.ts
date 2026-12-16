import { NextRequest, NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { sendAiMessageSchema, type AiStreamEvent } from '@/packages/shared/src/ai';
import { auth } from '@/lib/auth';
import { db } from '@/db';
import { aiAgentRuns, aiConversations, aiMessages } from '@/db/schema';
import { requireTripOrAccountAccess } from '@/lib/ai/auth';
import { isGeminiConfigured } from '@/lib/ai/client';
import { checkAiRateLimit } from '@/lib/ai/rate-limit';
import { executeOrchestrator } from '@/lib/ai/agents/orchestrator';
import { enqueueAiResearch } from '@/lib/queue';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await params;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const conversation = await db.query.aiConversations.findFirst({
    where: eq(aiConversations.id, conversationId),
  });
  if (!conversation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const access = await requireTripOrAccountAccess(
    conversation.accountId,
    conversation.tripId,
    session.user.id
  );
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const [messages, latestRun] = await Promise.all([
    db.query.aiMessages.findMany({
      where: eq(aiMessages.conversationId, conversationId),
      orderBy: [asc(aiMessages.createdAt)],
    }),
    db.query.aiAgentRuns.findFirst({
      where: eq(aiAgentRuns.conversationId, conversationId),
      orderBy: [desc(aiAgentRuns.createdAt)],
    }),
  ]);

  return NextResponse.json({ conversation, messages, latestRun });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const { conversationId } = await params;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const conversation = await db.query.aiConversations.findFirst({
    where: eq(aiConversations.id, conversationId),
  });
  if (!conversation) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const access = await requireTripOrAccountAccess(
    conversation.accountId,
    conversation.tripId,
    session.user.id
  );
  if (!access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server' },
      { status: 503 }
    );
  }

  const rateLimit = await checkAiRateLimit(conversation.accountId);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please wait a minute and try again.' },
      { status: 429 }
    );
  }

  const body = await request.json();
  const parsed = sendAiMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [userMessage] = await db
    .insert(aiMessages)
    .values({
      conversationId,
      role: 'user',
      content: parsed.data.content,
    })
    .returning();

  const [run] = await db
    .insert(aiAgentRuns)
    .values({
      conversationId,
      accountId: conversation.accountId,
      userId: session.user.id,
      status: 'queued',
      activeAgent: parsed.data.mode === 'auto' ? 'orchestrator' : parsed.data.mode,
    })
    .returning();

  await db
    .update(aiConversations)
    .set({ updatedAt: new Date() })
    .where(eq(aiConversations.id, conversationId));

  if (parsed.data.background) {
    await enqueueAiResearch({
      runId: run.id,
      conversationId,
      accountId: conversation.accountId,
      tripId: conversation.tripId,
      userId: session.user.id,
      content: parsed.data.content,
      mode: parsed.data.mode,
    });
    return NextResponse.json(
      { runId: run.id, userMessageId: userMessage.id, status: 'queued' },
      { status: 202 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AiStreamEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        await executeOrchestrator({
          conversationId,
          accountId: conversation.accountId,
          tripId: conversation.tripId,
          userId: session.user.id,
          runId: run.id,
          input: parsed.data,
          onEvent: send,
        });
      } catch {
        // Error event already emitted by orchestrator
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
