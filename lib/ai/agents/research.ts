import { Type } from '@google/genai';
import type { AiCitation, AiResearchArtifact, AiResearchOption } from '@/packages/shared/src/ai';
import { getGeminiClient, getGeminiModel } from '../client';
import type { AgentAccountContext } from '../context';

export interface ResearchAgentResult {
  summary: string;
  artifact: AiResearchArtifact;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

const researchSchema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    options: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ['destination', 'flight', 'hotel', 'activity', 'restaurant', 'transport', 'tip'],
          },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          description: { type: Type.STRING },
          location: { type: Type.STRING },
          estimatedPrice: { type: Type.STRING },
          currency: { type: Type.STRING },
          provider: { type: Type.STRING },
          bookingUrl: { type: Type.STRING },
          highlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['id', 'category', 'title', 'description'],
      },
    },
  },
  required: ['summary', 'options'],
};

export async function runResearchAgent(params: {
  query: string;
  context: AgentAccountContext;
}): Promise<ResearchAgentResult> {
  const ai = getGeminiClient();
  const model = getGeminiModel('flash');

  const systemInstruction = [
    'You are the Shldr Travel Research Agent.',
    'Research destinations, flights, accommodations, restaurants, activities, and logistics accurately.',
    'Use Google Search grounding when current facts, seasonal weather, venues, or routes matter.',
    'Tailor recommendations to the user context (existing trip, wishlist, and top ranked cities) without inventing personal data.',
    'Return concise, actionable options with realistic price ranges when known.',
  ].join(' ');

  const prompt = [
    `User request: ${params.query}`,
    '',
    `Account context JSON: ${JSON.stringify({
      activeTrip: params.context.trip,
      wishlist: params.context.wishlist,
      topRankedCities: params.context.topRankedCities,
    })}`,
  ].join('\n');

  // Step 1: Grounded search pass to gather up-to-date facts and citations
  const groundedResponse = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
  });

  const groundedText = groundedResponse.text ?? '';
  const groundingChunks =
    groundedResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const citations: AiCitation[] = [];
  for (const chunk of groundingChunks) {
    if (chunk.web?.uri) {
      citations.push({
        title: chunk.web.title || chunk.web.uri,
        url: chunk.web.uri,
      });
    }
  }

  // Step 2: Structure the grounded research into a validated artifact
  const structuredResponse = await ai.models.generateContent({
    model,
    contents: [
      'Convert the following grounded travel research into structured JSON matching the schema.',
      `Original user request: ${params.query}`,
      'Research notes:',
      groundedText,
    ].join('\n\n'),
    config: {
      responseMimeType: 'application/json',
      responseSchema: researchSchema,
    },
  });

  let parsedSummary = groundedText || 'Here is what I found for your trip.';
  let parsedOptions: AiResearchOption[] = [];

  try {
    const raw = JSON.parse(structuredResponse.text ?? '{}') as {
      summary?: string;
      options?: AiResearchOption[];
    };
    if (raw.summary) parsedSummary = raw.summary;
    if (Array.isArray(raw.options)) {
      parsedOptions = raw.options.map((opt, idx) => ({
        ...opt,
        id: opt.id || `opt-${idx + 1}`,
        highlights: Array.isArray(opt.highlights) ? opt.highlights : [],
      }));
    }
  } catch {
    // Fall back to grounded narrative text with empty options
  }

  const promptTokens =
    (groundedResponse.usageMetadata?.promptTokenCount ?? 0) +
    (structuredResponse.usageMetadata?.promptTokenCount ?? 0);
  const completionTokens =
    (groundedResponse.usageMetadata?.candidatesTokenCount ?? 0) +
    (structuredResponse.usageMetadata?.candidatesTokenCount ?? 0);

  return {
    summary: parsedSummary,
    artifact: {
      kind: 'research',
      summary: parsedSummary,
      options: parsedOptions,
      citations: citations.slice(0, 8),
    },
    model,
    promptTokens,
    completionTokens,
  };
}
