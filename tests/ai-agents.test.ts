import assert from 'node:assert/strict';
import {
  aiItineraryProposalArtifactSchema,
  aiBookingIntentArtifactSchema,
  sendAiMessageSchema,
  confirmBookingIntentSchema,
} from '../packages/shared/src/ai';
import { redactSensitivePii } from '../lib/ai/context';
import { buildProviderDeepLink } from '../lib/ai/agents/booking';

// 1. PII redaction
assert.equal(
  redactSensitivePii('Book flight for card 4111-1111-1111-1111 and SSN 123-45-6789'),
  'Book flight for card [REDACTED] and SSN [REDACTED]'
);
assert.equal(
  redactSensitivePii('5 days in Tokyo in April 2026'),
  '5 days in Tokyo in April 2026'
);

// 2. Booking deep-link builder
const flightLink = buildProviderDeepLink({
  type: 'flight',
  title: 'JFK to HND',
  provider: 'Google Flights',
  searchQuery: 'JFK to HND',
  originCode: 'JFK',
  destinationCode: 'HND',
  checkInDate: '2026-04-10',
});
assert.ok(flightLink.startsWith('https://www.google.com/travel/flights?q='));
assert.ok(flightLink.includes('JFK'));
assert.ok(flightLink.includes('HND'));
assert.ok(flightLink.includes('2026-04-10'));

const hotelLink = buildProviderDeepLink({
  type: 'hotel',
  title: 'Park Hyatt Tokyo',
  provider: 'Google Hotels',
  searchQuery: 'Park Hyatt Tokyo',
  city: 'Tokyo',
  checkInDate: '2026-04-10',
  checkOutDate: '2026-04-15',
});
assert.ok(hotelLink.startsWith('https://www.google.com/travel/hotels?'));
assert.ok(hotelLink.includes('checkin=2026-04-10'));
assert.ok(hotelLink.includes('checkout=2026-04-15'));

// 3. Shared Zod schemas
const validProposal = aiItineraryProposalArtifactSchema.parse({
  kind: 'itinerary_proposal',
  proposalId: 'prop-1',
  title: 'Spring in Tokyo',
  startDate: '2026-04-10',
  endDate: '2026-04-15',
  destinations: [{ city: 'Tokyo', country: 'Japan' }],
  reservations: [
    {
      type: 'hotel',
      title: 'Hotel Gracery Shinjuku',
      startDateTime: '2026-04-10T15:00:00Z',
    },
  ],
});
assert.equal(validProposal.reservations.length, 1);

assert.throws(() =>
  aiBookingIntentArtifactSchema.parse({
    kind: 'booking_intent',
    type: 'invalid_type',
    title: 'Test',
    provider: 'Google',
  })
);

const msgInput = sendAiMessageSchema.parse({ content: 'Plan a trip to Rome' });
assert.equal(msgInput.mode, 'auto');
assert.equal(msgInput.background, false);

const confirmInput = confirmBookingIntentSchema.parse({ confirmationNumber: 'ABC123' });
assert.equal(confirmInput.createReservation, true);
assert.equal(confirmInput.directCheckout, false);

console.log('ai-agents.test.ts passed');
