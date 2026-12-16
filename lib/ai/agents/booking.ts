import { Type } from '@google/genai';
import type { AiBookingIntentArtifact } from '@/packages/shared/src/ai';
import { getGeminiClient, getGeminiModel } from '../client';
import type { AgentAccountContext } from '../context';

export interface BookingAgentResult {
  summary: string;
  artifacts: AiBookingIntentArtifact[];
  model: string;
  promptTokens: number;
  completionTokens: number;
}

const bookingSchema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ['flight', 'hotel', 'car', 'rail', 'cruise', 'activity', 'restaurant', 'transport', 'other'],
          },
          title: { type: Type.STRING },
          provider: { type: Type.STRING },
          searchQuery: { type: Type.STRING },
          originCode: { type: Type.STRING },
          destinationCode: { type: Type.STRING },
          city: { type: Type.STRING },
          checkInDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
          checkOutDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
          startDateTime: { type: Type.STRING },
          endDateTime: { type: Type.STRING },
          location: { type: Type.STRING },
          quotedPrice: { type: Type.STRING },
          currency: { type: Type.STRING },
          notes: { type: Type.STRING },
        },
        required: ['type', 'title', 'provider', 'searchQuery'],
      },
    },
  },
  required: ['summary', 'items'],
};

interface RawBookingItem {
  type: AiBookingIntentArtifact['type'];
  title: string;
  provider: string;
  searchQuery: string;
  originCode?: string;
  destinationCode?: string;
  city?: string;
  checkInDate?: string;
  checkOutDate?: string;
  startDateTime?: string;
  endDateTime?: string;
  location?: string;
  quotedPrice?: string;
  currency?: string;
  notes?: string;
}

export function buildProviderDeepLink(item: RawBookingItem): string {
  const q = encodeURIComponent(item.searchQuery || item.title);

  switch (item.type) {
    case 'flight': {
      const origin = item.originCode ? encodeURIComponent(item.originCode) : '';
      const dest = item.destinationCode ? encodeURIComponent(item.destinationCode) : '';
      const date = item.checkInDate ? encodeURIComponent(item.checkInDate) : '';
      if (origin && dest && date) {
        return `https://www.google.com/travel/flights?q=Flights%20from%20${origin}%20to%20${dest}%20on%20${date}`;
      }
      return `https://www.google.com/travel/flights?q=${q}`;
    }
    case 'hotel': {
      const params = new URLSearchParams({ q: item.city || item.location || item.title });
      if (item.checkInDate) params.set('checkin', item.checkInDate);
      if (item.checkOutDate) params.set('checkout', item.checkOutDate);
      return `https://www.google.com/travel/hotels?${params.toString()}`;
    }
    case 'car':
      return `https://www.kayak.com/cars?q=${q}`;
    case 'restaurant':
      return `https://www.opentable.com/s?term=${q}`;
    case 'activity':
      return `https://www.viator.com/searchResults/all?text=${q}`;
    default:
      return `https://www.google.com/search?q=${q}`;
  }
}

export async function runBookingAgent(params: {
  query: string;
  context: AgentAccountContext;
}): Promise<BookingAgentResult> {
  const ai = getGeminiClient();
  const model = getGeminiModel('flash');

  const systemInstruction = [
    'You are the Shldr Booking Assistant Agent.',
    'Prepare structured booking handoff items (flights, hotels, cars, activities, restaurants) for the user to review and complete.',
    'Do NOT fabricate confirmation numbers or claim a booking has been paid/completed.',
    'Provide accurate airport codes, dates, and search queries so pre-filled deep-links take the user straight to checkout.',
  ].join(' ');

  const prompt = [
    `User request: ${params.query}`,
    '',
    `Active trip context: ${JSON.stringify(params.context.trip)}`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: bookingSchema,
    },
  });

  const raw = JSON.parse(response.text ?? '{}') as {
    summary?: string;
    items?: RawBookingItem[];
  };

  const items = Array.isArray(raw.items) ? raw.items : [];
  const artifacts: AiBookingIntentArtifact[] = items.map((item) => ({
    kind: 'booking_intent',
    type: item.type,
    title: item.title,
    provider: item.provider || 'Google Travel',
    deepLinkUrl: buildProviderDeepLink(item),
    quotedPrice: item.quotedPrice,
    currency: item.currency || 'USD',
    status: 'proposed',
    startDateTime: item.startDateTime,
    endDateTime: item.endDateTime,
    location: item.location || item.city,
    notes: item.notes,
    metadata: {
      searchQuery: item.searchQuery,
      originCode: item.originCode,
      destinationCode: item.destinationCode,
      checkInDate: item.checkInDate,
      checkOutDate: item.checkOutDate,
    },
  }));

  const summary =
    raw.summary ||
    (artifacts.length > 0
      ? `I prepared ${artifacts.length} booking handoff link(s) for you to review and complete.`
      : 'Tell me your dates, origin, and destination so I can prepare booking links.');

  return {
    summary,
    artifacts,
    model,
    promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
    completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}
