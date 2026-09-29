import assert from 'node:assert/strict';
import { getReservationDetailLines, type APIReservation } from '../hooks/use-reservations';

function flightReservation(overrides: Partial<APIReservation> = {}): APIReservation {
  return {
    id: 'r1',
    tripId: 't1',
    type: 'flight',
    title: 'MIA → FRA',
    startDateTime: '2026-09-15T16:40:00.000Z',
    source: 'calendar_import',
    ...overrides,
  };
}

// Imported flight (e.g. from TripIt) shows the provider/airline name.
{
  const lines = getReservationDetailLines(flightReservation({
    providerName: 'Lufthansa',
    notes: 'Departs 4:40 PM EDT\nFlight Number 463\nArrive 7:55 AM CEST — Frankfurt (FRA)',
  }));
  assert.equal(lines[0]?.text, 'Lufthansa', 'should show provider/airline name first');
  assert.ok(lines.some(l => l.text.includes('Flight Number 463')), 'should keep flight number line');
}

// Imported flight surfaces confirmation number from column when absent from notes.
{
  const lines = getReservationDetailLines(flightReservation({
    providerName: 'Lufthansa',
    confirmationNumber: 'BXVNTN',
    notes: 'Departs 4:40 PM EDT\nFlight Number 463\nArrive 7:55 AM CEST — Frankfurt (FRA)',
  }));
  const confirmationLine = lines.find(l => l.text.startsWith('Confirmation:'));
  assert.ok(confirmationLine, 'should emit a confirmation line');
  assert.equal(confirmationLine?.text, 'Confirmation: BXVNTN');
  assert.equal(confirmationLine?.copyValue, 'BXVNTN');
}

// Imported flight does not duplicate confirmation number already present in notes.
{
  const lines = getReservationDetailLines(flightReservation({
    providerName: 'Lufthansa',
    confirmationNumber: 'BXVNTN',
    notes: 'Flight Number 463\nConfirmation: BXVNTN\nArrive 7:55 AM CEST — Frankfurt (FRA)',
  }));
  const confirmationLines = lines.filter(l => l.text.includes('BXVNTN'));
  assert.equal(confirmationLines.length, 1, 'should only show confirmation once');
}

// Manually entered flight still shows airline in flight number line.
{
  const lines = getReservationDetailLines(flightReservation({
    source: 'manual',
    confirmationNumber: 'ABC123',
    details: {
      flight: {
        airline: 'LH',
        flightNumber: '463',
        departureAirport: 'MIA',
        arrivalAirport: 'FRA',
      },
    },
  }));
  assert.ok(lines.some(l => l.text === 'Flight Number LH 463'), 'should show airline + flight number');
  assert.ok(lines.some(l => l.text === 'MIA → FRA'), 'should show route');
  assert.ok(lines.some(l => l.text === 'Confirmation: ABC123'), 'should show confirmation');
}

console.log('use-reservations tests passed');
