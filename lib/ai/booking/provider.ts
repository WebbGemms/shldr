import { decryptString } from '@/lib/encryption';
import { db } from '@/db';
import { travelers } from '@/db/schema';
import { inArray } from 'drizzle-orm';

export interface DirectBookingPassenger {
  firstName: string;
  lastName: string;
  email: string | null;
  birthDate: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
  passportExpiration: string | null;
}

export interface DirectBookingResult {
  externalOrderId: string;
  confirmationNumber: string;
  totalPrice: string;
  currency: string;
  raw?: unknown;
}

export interface BookingProvider {
  readonly name: string;
  isConfigured(): boolean;
  executeOrder(params: {
    offerId: string;
    passengers: DirectBookingPassenger[];
    quotedPrice: string;
    currency: string;
  }): Promise<DirectBookingResult>;
}

/**
 * Loads and decrypts traveler PII strictly on the server for Phase 2 direct booking APIs.
 * Never pass the returned object to LLM prompts.
 */
export async function loadDecryptedPassengersForBooking(
  travelerIds: string[]
): Promise<DirectBookingPassenger[]> {
  if (travelerIds.length === 0) return [];

  const rows = await db.query.travelers.findMany({
    where: inArray(travelers.id, travelerIds),
  });

  return rows.map((t) => ({
    firstName: t.firstName,
    lastName: t.lastName,
    email: t.email,
    birthDate: t.birthDate,
    passportNumber: t.passportNumberEncrypted ? decryptString(t.passportNumberEncrypted) : null,
    passportCountry: t.passportCountry,
    passportExpiration: t.passportExpiration,
  }));
}

export class DuffelBookingProvider implements BookingProvider {
  readonly name = 'duffel';

  isConfigured(): boolean {
    return Boolean(process.env.DUFFEL_ACCESS_TOKEN?.trim());
  }

  async executeOrder(params: {
    offerId: string;
    passengers: DirectBookingPassenger[];
    quotedPrice: string;
    currency: string;
  }): Promise<DirectBookingResult> {
    const token = process.env.DUFFEL_ACCESS_TOKEN?.trim();
    if (!token) {
      throw new Error('DUFFEL_ACCESS_TOKEN is not configured for direct booking');
    }
    if (params.passengers.length === 0) {
      throw new Error('At least one traveler is required for direct booking');
    }

    const res = await fetch('https://api.duffel.com/air/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Duffel-Version': 'v2',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          type: 'instant',
          selected_offers: [params.offerId],
          payments: [
            {
              type: 'balance',
              amount: params.quotedPrice,
              currency: params.currency,
            },
          ],
          passengers: params.passengers.map((p, idx) => ({
            id: `pas_${idx}`,
            given_name: p.firstName,
            family_name: p.lastName,
            email: p.email ?? undefined,
            born_on: p.birthDate ?? undefined,
            identity_documents:
              p.passportNumber && p.passportCountry && p.passportExpiration
                ? [
                    {
                      type: 'passport',
                      unique_identifier: p.passportNumber,
                      issuing_country_code: p.passportCountry,
                      expires_on: p.passportExpiration,
                    },
                  ]
                : undefined,
          })),
        },
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Duffel booking failed (${res.status}): ${body}`);
    }

    const json = (await res.json()) as {
      data: {
        id: string;
        booking_reference: string;
        total_amount: string;
        total_currency: string;
      };
    };

    return {
      externalOrderId: json.data.id,
      confirmationNumber: json.data.booking_reference,
      totalPrice: json.data.total_amount,
      currency: json.data.total_currency,
      raw: json.data,
    };
  }
}

export function getDirectBookingProvider(providerName: string): BookingProvider | null {
  if (providerName.toLowerCase() === 'duffel') {
    return new DuffelBookingProvider();
  }
  return null;
}
