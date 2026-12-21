import { isWithinIndia } from '@/lib/schemas';

export const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'google.com',
  'maps.google.com',
  'www.google.co.in',
  'google.co.in',
]);

export interface ParsedCoords {
  lat: number;
  lng: number;
}

export function isAllowedMapsHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_MAPS_HOSTS.has(lower);
}

export function isShortMapsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'maps.app.goo.gl' ||
      (host === 'goo.gl' && parsed.pathname.startsWith('/maps'))
    );
  } catch {
    return false;
  }
}

export function isSafeMapsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return isAllowedMapsHost(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Extracts (lat, lng) directly from common Google Maps URL formats.
 * Also supports raw "12.998, 77.571" coordinate pasting.
 */
export function extractCoordsFromMapsUrl(input: string): ParsedCoords | null {
  const text = input.trim();
  if (!text) return null;

  // 1. Direct "lat, lng" input
  const rawPair = text.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (rawPair) {
    const lat = Number(rawPair[1]);
    const lng = Number(rawPair[2]);
    if (isValidIndiaCoord(lat, lng)) return { lat, lng };
  }

  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // keep raw text if malformed percent encoding
  }

  // 2. Precise place pin coordinates (!3dLAT!4dLNG)
  const dataPinMatch = decoded.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (dataPinMatch) {
    const lat = Number(dataPinMatch[1]);
    const lng = Number(dataPinMatch[2]);
    if (isValidIndiaCoord(lat, lng)) return { lat, lng };
  }

  // 3. Query params (?q=LAT,LNG, ?ll=LAT,LNG, ?query=LAT,LNG, destination=LAT,LNG)
  const queryMatch = decoded.match(
    /[?&](?:q|ll|query|destination|center)=(-?\d{1,2}\.\d+)(?:,|%2C|\s+)(-?\d{1,3}\.\d+)/i
  );
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (isValidIndiaCoord(lat, lng)) return { lat, lng };
  }

  // 4. Path viewport (@LAT,LNG,ZOOMz)
  const atMatch = decoded.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidIndiaCoord(lat, lng)) return { lat, lng };
  }

  // 5. /search/LAT,LNG
  const searchPathMatch = decoded.match(/\/search\/(-?\d{1,2}\.\d+)[,+\s]+(-?\d{1,3}\.\d+)/);
  if (searchPathMatch) {
    const lat = Number(searchPathMatch[1]);
    const lng = Number(searchPathMatch[2]);
    if (isValidIndiaCoord(lat, lng)) return { lat, lng };
  }

  return null;
}

export function isValidIndiaCoord(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && isWithinIndia(lat, lng);
}

/**
 * Builds an official Google Maps place search URL so users land on the shop/stall
 * detail card (open status, entrance, street view, Directions button) instead of raw pin routing.
 */
export function buildGoogleMapsPlaceUrl(place: {
  place_name: string;
  area: string;
  city: string;
  lat?: number;
  lng?: number;
}): string {
  const parts = [place.place_name, place.area, place.city]
    .map((part) => part.trim())
    .filter(Boolean);
  const query =
    parts.length > 0
      ? parts.join(', ')
      : typeof place.lat === 'number' && typeof place.lng === 'number'
        ? `${place.lat},${place.lng}`
        : '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
