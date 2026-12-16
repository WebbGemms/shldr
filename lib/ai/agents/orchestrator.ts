import { Type } from '@google/genai';
import { eq } from 'drizzle-orm';
import type {
  AiMessageArtifact,
  AiStreamEvent,
  SendAiMessageInput,
} from '@/packages/shared/src/ai';
import { db } from '@/db';
import { aiAgentRuns, aiMessages, bookingIntents } from '@/db/schema';
import { getGeminiClient, getGeminiModel } from '../client';
import { loadAgentContext, redactSensitivePii } from '../context';
import { runResearchAgent } from './research';
import { runItineraryAgent } from './itinerary';
import { runBookingAgent } from './booking';

export type AgentRoute = 'research' | 'itinerary' | 'book' | 'chat';

const routerSchema = {
  type: Type.OBJECT,
  properties: {
    route: {
      type: Type.STRING,
      enum: ['research', 'itinerary', 'book', 'chat'],
    },
    refinedQuery: { type: Type.STRING },
  },
  required: ['route', 'refinedQuery'],
};

async function classifyIntent(params: {
  query: string;
  history: Array<{ role: string; content: string }>;
}): Promise<{ route: AgentRoute; refinedQuery: string; tokens: { prompt: number; completion: number } }> {
  const ai = getGeminiClient();
  const model = getGeminiModel('flash');

  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: [
      'Classify the user travel request into one route:',
      '- "research": finding destinations, comparing flights/hotels/restaurants/activities, weather, visas, tips.',
      '- "itinerary": creating, updating, or organizing a day-by-day trip schedule or itinerary.',
      '- "book": preparing booking links, checkout handoffs, or booking specific flights/hotels/cars/activities.',
      '- "chat": general follow-up question or greeting that does not need external search or structured artifacts.',
      '',
      recentHistory ? `Recent conversation:\n${recentHistory}\n` : '',
      `Latest user message: ${params.query}`,
    ].join('\n'),
    config: {
      responseMimeType: 'application/json',
      responseSchema: routerSchema,
    },
  });

  try {
    const parsed = JSON.parse(response.text ?? '{}') as {
      route?: AgentRoute;
      refinedQuery?: string;
    };
    return {
      route: parsed.route ?? 'research',
      refinedQuery: parsed.refinedQuery || params.query,
      tokens: {
        prompt: response.usageMetadata?.promptTokenCount ?? 0,
        completion: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  } catch {
    return {
      route: 'research',
      refinedQuery: params.query,
      tokens: { prompt: 0, completion: 0 },
    };
  }
}

export async function executeOrchestrator(params: {
  conversationId: string;
  accountId: string;
  tripId?: string | null;
  userId: string;
  runId: string;
  input: SendAiMessageInput;
  onEvent?: (event: AiStreamEvent) => void;
}): Promise<{ messageId: string; artifacts: AiMessageArtifact[] }> {
  const emit = params.onEvent ?? (() => {});
  const sanitizedPrompt = redactSensitivePii(params.input.content);

  await db
    .update(aiAgentRuns)
    .set({
      status: 'running',
      startedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(aiAgentRuns.id, params.runId));

  try {
    emit({ type: 'status', agent: 'orchestrator', message: 'Loading trip and travel preferences...' });

    const [context, historyRows] = await Promise.all([
      loadAgentContext(params.accountId, params.tripId),
      db.query.aiMessages.findMany({
        where: eq(aiMessages.conversationId, params.conversationId),
        orderBy: (t, { asc }) => [asc(t.createdAt)],
        limit: 12,
      }),
    ]);

    let route: AgentRoute;
    let query = sanitizedPrompt;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;

    if (params.input.mode === 'auto') {
      emit({ type: 'status', agent: 'orchestrator', message: 'Routing request to the right travel agent...' });
      const classification = await classifyIntent({
        query: sanitizedPrompt,
        history: historyRows.map((h) => ({ role: h.role, content: h.content })),
      });
      route = classification.route;
      query = classification.refinedQuery;
      totalPromptTokens += classification.tokens.prompt;
      totalCompletionTokens += classification.tokens.completion;
    } else {
      route = params.input.mode;
    }

    let assistantText = '';
    let activeAgent: string = route;
    let usedModel = getGeminiModel('flash');
    const artifacts: AiMessageArtifact[] = [];

    if (route === 'research') {
      activeAgent = 'research';
      emit({ type: 'status', agent: 'research', message: 'Researching live travel options with Gemini...' });
      await db
        .update(aiAgentRuns)
        .set({ activeAgent: 'research', stepSummary: 'Researching with Google Search grounding', updatedAt: new Date() })
        .where(eq(aiAgentRuns.id, params.runId));

      const res = await runResearchAgent({ query, context });
      assistantText = res.summary;
      usedModel = res.model;
      totalPromptTokens += res.promptTokens;
      totalCompletionTokens += res.completionTokens;
      artifacts.push(res.artifact);
    } else if (route === 'itinerary') {
      activeAgent = 'itinerary';
      emit({ type: 'status', agent: 'itinerary', message: 'Building your structured itinerary...' });
      await db
        .update(aiAgentRuns)
        .set({ activeAgent: 'itinerary', stepSummary: 'Generating structured itinerary proposal', updatedAt: new Date() })
        .where(eq(aiAgentRuns.id, params.runId));

      const res = await runItineraryAgent({ query, context });
      assistantText = res.summary;
      usedModel = res.model;
      totalPromptTokens += res.promptTokens;
      totalCompletionTokens += res.completionTokens;
      artifacts.push(res.artifact);
    } else if (route === 'book') {
      activeAgent = 'booking';
      emit({ type: 'status', agent: 'booking', message: 'Preparing booking handoff links...' });
      await db
        .update(aiAgentRuns)
        .set({ activeAgent: 'booking', stepSummary: 'Preparing booking handoffs', updatedAt: new Date() })
        .where(eq(aiAgentRuns.id, params.runId));

      const res = await runBookingAgent({ query, context });
      assistantText = res.summary;
      usedModel = res.model;
      totalPromptTokens += res.promptTokens;
      totalCompletionTokens += res.completionTokens;

      for (const bookingArtifact of res.artifacts) {
        const [insertedIntent] = await db
          .insert(bookingIntents)
          .values({
            accountId: params.accountId,
            tripId: params.tripId ?? null,
            conversationId: params.conversationId,
            createdBy: params.userId,
            type: bookingArtifact.type,
            title: bookingArtifact.title,
            provider: bookingArtifact.provider,
            deepLinkUrl: bookingArtifact.deepLinkUrl ?? null,
            quotedPrice: bookingArtifact.quotedPrice ?? null,
            currency: bookingArtifact.currency ?? 'USD',
            status: 'proposed',
            metadata: {
              ...bookingArtifact.metadata,
              startDateTime: bookingArtifact.startDateTime,
              endDateTime: bookingArtifact.endDateTime,
              location: bookingArtifact.location,
              notes: bookingArtifact.notes,
            },
          })
          .returning();

        artifacts.push({
          ...bookingArtifact,
          intentId: insertedIntent.id,
        });
      }
    } else {
      activeAgent = 'orchestrator';
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: usedModel,
        contents: [
          `Context: ${JSON.stringify({ activeTrip: context.trip, wishlist: context.wishlist })}`,
          `User: ${query}`,
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are Shldr AI Travel Copilot. Answer concisely and offer to research destinations, build an itinerary, or prepare booking links.',
        },
      });
      assistantText = response.text ?? 'How can I help plan your next trip?';
      totalPromptTokens += response.usageMetadata?.promptTokenCount ?? 0;
      totalCompletionTokens += response.usageMetadata?.candidatesTokenCount ?? 0;
    }

    emit({ type: 'token', delta: assistantText });
    for (const artifact of artifacts) {
      emit({ type: 'artifact', artifact });
    }

    const [savedMessage] = await db
      .insert(aiMessages)
      .values({
        conversationId: params.conversationId,
        role: 'assistant',
        content: assistantText,
        agentName: activeAgent,
        artifacts,
      })
      .returning();

    // Back-link booking_intents to the saved assistant message
    for (const artifact of artifacts) {
      if (artifact.kind === 'booking_intent' && artifact.intentId) {
        await db
          .update(bookingIntents)
          .set({ messageId: savedMessage.id, updatedAt: new Date() })
          .where(eq(bookingIntents.id, artifact.intentId));
      }
    }

    await db
      .update(aiAgentRuns)
      .set({
        status: 'completed',
        messageId: savedMessage.id,
        activeAgent,
        model: usedModel,
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(aiAgentRuns.id, params.runId));

    emit({ type: 'done', messageId: savedMessage.id, runId: params.runId });

    return { messageId: savedMessage.id, artifacts };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Agent execution failed';
    await db
      .update(aiAgentRuns)
      .set({
        status: 'failed',
        error: errorMessage,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(aiAgentRuns.id, params.runId));
    emit({ type: 'error', error: errorMessage });
    throw err;
  }
}
