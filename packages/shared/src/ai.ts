import { z } from 'zod';

export const aiReservationTypeSchema = z.enum([
  'flight',
  'hotel',
  'car',
  'rail',
  'cruise',
  'activity',
  'restaurant',
  'transport',
  'other',
]);

export const aiCitationSchema = z.object({
  title: z.string(),
  url: z.string().url(),
  snippet: z.string().optional(),
});

export const aiResearchOptionSchema = z.object({
  id: z.string(),
  category: z.enum(['destination', 'flight', 'hotel', 'activity', 'restaurant', 'transport', 'tip']),
  title: z.string(),
  subtitle: z.string().optional(),
  description: z.string(),
  location: z.string().optional(),
  estimatedPrice: z.string().optional(),
  currency: z.string().max(10).optional(),
  rating: z.number().optional(),
  bookingUrl: z.string().optional(),
  provider: z.string().optional(),
  highlights: z.array(z.string()).default([]),
});

export const aiResearchArtifactSchema = z.object({
  kind: z.literal('research'),
  summary: z.string(),
  options: z.array(aiResearchOptionSchema).default([]),
  citations: z.array(aiCitationSchema).default([]),
});

export const aiProposedDestinationSchema = z.object({
  city: z.string().min(1).max(255),
  state: z.string().max(255).optional(),
  country: z.string().min(1).max(255),
  arrivalDate: z.string().optional(),
  departureDate: z.string().optional(),
});

export const aiProposedReservationSchema = z.object({
  type: aiReservationTypeSchema,
  title: z.string().min(1).max(255),
  providerName: z.string().max(255).optional(),
  startDateTime: z.string(),
  endDateTime: z.string().optional(),
  location: z.string().optional(),
  currency: z.string().max(10).optional(),
  totalCost: z.string().optional(),
  notes: z.string().optional(),
  bookingUrl: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export const aiItineraryProposalArtifactSchema = z.object({
  kind: z.literal('itinerary_proposal'),
  proposalId: z.string(),
  title: z.string().min(1).max(255),
  description: z.string().optional(),
  startDate: z.string(),
  endDate: z.string(),
  originAirport: z.string().max(10).optional(),
  destinationCity: z.string().max(255).optional(),
  destinationCountry: z.string().max(255).optional(),
  destinations: z.array(aiProposedDestinationSchema).default([]),
  reservations: z.array(aiProposedReservationSchema).default([]),
});

export const bookingIntentStatusSchema = z.enum([
  'proposed',
  'handoff_opened',
  'booked',
  'failed',
  'cancelled',
  'expired',
]);

export const aiBookingIntentArtifactSchema = z.object({
  kind: z.literal('booking_intent'),
  intentId: z.string().optional(),
  type: aiReservationTypeSchema,
  title: z.string().min(1).max(255),
  provider: z.string().min(1).max(120),
  deepLinkUrl: z.string().url().optional(),
  externalOfferId: z.string().optional(),
  quotedPrice: z.string().optional(),
  currency: z.string().max(10).optional(),
  status: bookingIntentStatusSchema.default('proposed'),
  startDateTime: z.string().optional(),
  endDateTime: z.string().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const aiMessageArtifactSchema = z.discriminatedUnion('kind', [
  aiResearchArtifactSchema,
  aiItineraryProposalArtifactSchema,
  aiBookingIntentArtifactSchema,
]);

export type AiCitation = z.infer<typeof aiCitationSchema>;
export type AiResearchOption = z.infer<typeof aiResearchOptionSchema>;
export type AiResearchArtifact = z.infer<typeof aiResearchArtifactSchema>;
export type AiProposedDestination = z.infer<typeof aiProposedDestinationSchema>;
export type AiProposedReservation = z.infer<typeof aiProposedReservationSchema>;
export type AiItineraryProposalArtifact = z.infer<typeof aiItineraryProposalArtifactSchema>;
export type BookingIntentStatus = z.infer<typeof bookingIntentStatusSchema>;
export type AiBookingIntentArtifact = z.infer<typeof aiBookingIntentArtifactSchema>;
export type AiMessageArtifact = z.infer<typeof aiMessageArtifactSchema>;

export const createAiConversationSchema = z.object({
  accountId: z.string().uuid(),
  tripId: z.string().uuid().optional(),
  title: z.string().min(1).max(255).optional(),
});

export type CreateAiConversationInput = z.infer<typeof createAiConversationSchema>;

export const sendAiMessageSchema = z.object({
  content: z.string().min(1, 'Enter a message').max(4000),
  mode: z.enum(['auto', 'research', 'itinerary', 'book']).default('auto'),
  background: z.boolean().default(false),
});

export type SendAiMessageInput = z.infer<typeof sendAiMessageSchema>;

export const applyItineraryProposalSchema = z.object({
  targetTripId: z.string().uuid().optional(),
  proposal: aiItineraryProposalArtifactSchema.optional(),
});

export type ApplyItineraryProposalInput = z.infer<typeof applyItineraryProposalSchema>;

export const confirmBookingIntentSchema = z.object({
  confirmationNumber: z.string().max(255).optional(),
  totalCost: z.string().optional(),
  currency: z.string().max(10).optional(),
  tripId: z.string().uuid().optional(),
  createReservation: z.boolean().default(true),
  directCheckout: z.boolean().default(false),
  travelerIds: z.array(z.string().uuid()).optional(),
});

export type ConfirmBookingIntentInput = z.infer<typeof confirmBookingIntentSchema>;

export const aiStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    agent: z.string(),
    message: z.string(),
  }),
  z.object({
    type: z.literal('token'),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('artifact'),
    artifact: aiMessageArtifactSchema,
  }),
  z.object({
    type: z.literal('done'),
    messageId: z.string().uuid(),
    runId: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal('error'),
    error: z.string(),
  }),
]);

export type AiStreamEvent = z.infer<typeof aiStreamEventSchema>;
