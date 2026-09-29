import assert from 'node:assert/strict';
import { propagateSharedFlightConfirmations } from '../lib/flight-confirmations';

function flight(confirmationNumber: string | null, providerName: string | null) {
  return { type: 'flight' as const, confirmationNumber, providerName };
}

// Missing confirmation is copied from another leg on the same airline.
{
  const reservations = [
    flight('BXVNTN', 'Lufthansa'),
    flight(null, 'Lufthansa'),
    flight(null, 'British Airways'),
    flight('ABC123', 'British Airways'),
  ];
  propagateSharedFlightConfirmations(reservations);
  assert.equal(reservations[0].confirmationNumber, 'BXVNTN');
  assert.equal(reservations[1].confirmationNumber, 'BXVNTN');
  assert.equal(reservations[2].confirmationNumber, 'ABC123');
  assert.equal(reservations[3].confirmationNumber, 'ABC123');
}

// Nothing changes when a provider has multiple distinct confirmations.
{
  const reservations = [
    flight('AAA', 'Lufthansa'),
    flight('BBB', 'Lufthansa'),
    flight(null, 'Lufthansa'),
  ];
  propagateSharedFlightConfirmations(reservations);
  assert.equal(reservations[0].confirmationNumber, 'AAA');
  assert.equal(reservations[1].confirmationNumber, 'BBB');
  assert.equal(reservations[2].confirmationNumber, null);
}

// Fallback: if only one confirmation exists across all trip flights, apply it globally.
{
  const reservations = [
    flight('SHARED', null),
    flight(null, null),
  ];
  propagateSharedFlightConfirmations(reservations);
  assert.equal(reservations[0].confirmationNumber, 'SHARED');
  assert.equal(reservations[1].confirmationNumber, 'SHARED');
}

console.log('flight-confirmations tests passed');
