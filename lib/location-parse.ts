import { COUNTRY_ALIASES, inferCountryFromLocation } from './email-parser';

export { inferCountryFromLocation };

export interface ParsedDestination {
  city: string;
  state: string | null;
  country: string;
}

// Country names and aliases that may appear as the trailing token of a
// city/address segment, e.g. "Arzachena Italy" → "Arzachena".
const COUNTRY_SUFFIX_RE = new RegExp(
  `\\s+(?:${[...Object.keys(COUNTRY_ALIASES), ...new Set(Object.values(COUNTRY_ALIASES))]
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})$`,
  'i'
);

/**
 * Strips postal codes, province abbreviations and trailing country names off
 * a city segment — e.g. "07028 Santa Teresa di Gallura SS" or "1201 GENEVA"
 * → "Santa Teresa di Gallura" / "Geneva".
 */
export function cleanCityPart(part: string): string {
  let city = part
    .replace(/\s+\d{4,6}$/, '')
    .replace(/^\d{4,6}[\s-]*/, '')
    .replace(/\s+[A-Z]{2}$/, '')
    .replace(COUNTRY_SUFFIX_RE, '')
    .trim();
  // Normalise ALL-CAPS names ("GENEVA" → "Geneva").
  if (/\p{Lu}/u.test(city) && !/\p{Ll}/u.test(city)) {
    city = city
      .toLowerCase()
      .replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep, c) => sep + c.toUpperCase());
  }
  return city;
}

/**
 * Best-effort parse of a free-form location into city/state/country.
 * Returns null when a country can't be determined — callers should skip the
 * destination rather than store a row the trip PATCH schema would reject.
 */
export function parseLocationDestination(location: string): ParsedDestination | null {
  // "…, City, Country" (possibly "…, ZIP City PROV, Country").
  const parts = location
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const country =
      inferCountryFromLocation(last) ??
      (/^[\p{L}' .-]{2,}$/u.test(last) ? last : inferCountryFromLocation(location));
    const city = cleanCityPart(parts[parts.length - 2]);
    if (country && city) return { city, state: null, country };
  }

  // Single-line address ending in "PROV ZIP CC", e.g.
  // "Via Antares 1 Santa Teresa di Gallura SS 07028 IT" — the format some
  // booking emails produce. The city is taken as everything after the last
  // digit in the remaining head (i.e. past the street number).
  const tail = location.match(/\b([A-Z]{2})\s+\d{4,6}\s+([A-Z]{2}|[A-Za-z]{3,})\s*$/);
  if (tail) {
    const country = inferCountryFromLocation(tail[2]);
    if (country) {
      const head = location.slice(0, tail.index).replace(/[,\s]+$/, '');
      const city = cleanCityPart(/\d/.test(head) ? (head.split(/\d+/).pop() ?? '') : head);
      if (city) return { city, state: tail[1], country };
    }
  }

  const country = inferCountryFromLocation(location);
  if (!country) return null;
  const city = cleanCityPart(location);
  return city ? { city, state: null, country } : null;
}
