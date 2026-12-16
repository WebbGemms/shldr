import { randomUUID } from 'node:crypto';
import { Type } from '@google/genai';
import {
  aiItineraryProposalArtifactSchema,
  type AiItineraryProposalArtifact,
} from '@/packages/shared/src/ai';
import { getGeminiClient, getGeminiModel } from '../client';
import type { AgentAccountContext } from '../context';

export interface ItineraryAgentResult {
  summary: string;
  artifact: AiItineraryProposalArtifact;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

const itinerarySchema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    startDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
    endDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
    originAirport: { type: Type.STRING },
    destinationCity: { type: Type.STRING },
    destinationCountry: { type: Type.STRING },
    destinations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          city: { type: Type.STRING },
          state: { type: Type.STRING },
          country: { type: Type.STRING },
          arrivalDate: { type: Type.STRING },
          departureDate: { type: Type.STRING },
        },
        required: ['city', 'country'],
      },
    },
    reservations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ['flight', 'hotel', 'car', 'rail', 'cruise', 'activity', 'restaurant', 'transport', 'other'],
          },
          title: { type: Type.STRING },
          providerName: { type: Type.STRING },
          startDateTime: { type: Type.STRING, description: 'ISO 8601 datetime string' },
          endDateTime: { type: Type.STRING, description: 'ISO 8601 datetime string' },
          location: { type: Type.STRING },
          currency: { type: Type.STRING },
          totalCost: { type: Type.STRING },
          notes: { type: Type.STRING },
        },
        required: ['type', 'title', 'startDateTime'],
      },
    },
  },
  required: ['summary', 'title', 'startDate', 'endDate', 'destinations', 'reservations'],
};

export async function runItineraryAgent(params: {
  query: string;
  context: AgentAccountContext;
}): Promise<ItineraryAgentResult> {
  const ai = getGeminiClient();
  const model = getGeminiModel('pro');

  const today = new Date().toISOString().slice(0, 10);
  const systemInstruction = [
    'You are the Shldr Itinerary Planner Agent.',
    `Today is ${today}.`,
    'Build realistic, geographically coherent day-by-day travel itineraries.',
    'All dates must use YYYY-MM-DD and all reservation startDateTime/endDateTime values must be valid ISO 8601 timestamps.',
    'If an active trip exists in context, align dates and build around existing confirmed reservations without duplicating them.',
    'Never invent confirmation numbers; these are proposed itinerary items for the user to review and apply.',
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

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: itinerarySchema,
    },
  });

  const raw = JSON.parse(response.text ?? '{}') as Record<string, unknown>;
  const proposalId = randomUUID();

  const candidate = {
    kind: 'itinerary_proposal' as const,
    proposalId,
    title: typeof raw.title === 'string' && raw.title ? raw.title : 'Proposed Travel Itinerary',
    description: typeof raw.description === 'string' ? raw.description : undefined,
    startDate: typeof raw.startDate === 'string' && raw.startDate ? raw.startDate : today,
    endDate: typeof raw.endDate === 'string' && raw.endDate ? raw.endDate : today,
    originAirport: typeof raw.originAirport === 'string' ? raw.originAirport.slice(0, 10) : undefined,
    destinationCity: typeof raw.destinationCity === 'string' ? raw.destinationCity : undefined,
    destinationCountry: typeof raw.destinationCountry === 'string' ? raw.destinationCountry : undefined,
    destinations: Array.isArray(raw.destinations) ? raw.destinations : [],
    reservations: Array.isArray(raw.reservations) ? raw.reservations : [],
  };

  const artifact = aiItineraryProposalArtifactSchema.parse(candidate);
  const summary =
    typeof raw.summary === 'string' && raw.summary
      ? raw.summary
      : `I drafted an itinerary for "${artifact.title}" with ${artifact.destinations.length} destination(s) and ${artifact.reservations.length} planned item(s).`;

  return {
    summary,
    artifact,
    model,
    promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
    completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}
