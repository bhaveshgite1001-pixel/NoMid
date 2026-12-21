import { NextRequest, NextResponse } from 'next/server';
import { resolveMapsLinkSchema } from '@/lib/schemas';
import {
  extractCoordsFromMapsUrl,
  isAllowedMapsHost,
  isSafeMapsUrl,
} from '@/lib/geo/maps-link';
import {
  checkAndRecordRateLimit,
  extractClientIp,
  hashClientIp,
} from '@/lib/repository/rate-limit';

const MAX_REDIRECTS = 3;

export async function POST(request: NextRequest) {
  try {
    const ipHash = hashClientIp(extractClientIp(request.headers));
    const rate = await checkAndRecordRateLimit(ipHash, 'maps_resolve', 30, 60);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Too many lookups. Try dragging the pin.' }, { status: 429 });
    }

    const body = await request.json();
    const parsed = resolveMapsLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Paste a valid Google Maps link.' }, { status: 400 });
    }

    const inputUrl = parsed.data.url;

    // Fast path: direct coordinates inside URL or raw "lat, lng"
    const directCoords = extractCoordsFromMapsUrl(inputUrl);
    if (directCoords) {
      return NextResponse.json(directCoords);
    }

    // Strict SSRF allowlist before following redirects
    if (!isSafeMapsUrl(inputUrl)) {
      return NextResponse.json(
        { error: 'Only official Google Maps links are supported.' },
        { status: 400 }
      );
    }

    let currentUrl = inputUrl;
    for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);

      let response: Response;
      try {
        response = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'NoMid-MapPinResolver/1.0',
          },
        });
      } finally {
        clearTimeout(timeout);
      }

      const location = response.headers.get('location');
      if (!location) {
        // Also check response body/URL for embedded coordinates (rarely needed)
        const finalCoords = extractCoordsFromMapsUrl(response.url || currentUrl);
        if (finalCoords) return NextResponse.json(finalCoords);
        break;
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        break;
      }

      if (
        (nextUrl.protocol !== 'https:' && nextUrl.protocol !== 'http:') ||
        !isAllowedMapsHost(nextUrl.hostname)
      ) {
        return NextResponse.json(
          { error: 'Redirect left Google Maps domain.' },
          { status: 400 }
        );
      }

      const coordsFromRedirect = extractCoordsFromMapsUrl(nextUrl.toString());
      if (coordsFromRedirect) {
        return NextResponse.json(coordsFromRedirect);
      }

      currentUrl = nextUrl.toString();
    }

    return NextResponse.json(
      { error: 'Could not extract coordinates from that link. Drag the map pin directly instead.' },
      { status: 422 }
    );
  } catch (err) {
    console.error('[POST /api/utils/resolve-maps-link]', err);
    return NextResponse.json(
      { error: 'Unable to expand link right now. Please drop the pin on the map.' },
      { status: 500 }
    );
  }
}
