import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isWithinIndia } from '@/lib/schemas';
import { isIndianPincode, lookupLocalGeo } from '@/lib/geo/pincode-lookup';
import {
  checkAndRecordRateLimit,
  extractClientIp,
  hashClientIp,
} from '@/lib/repository/rate-limit';

const querySchema = z.object({
  q: z.string().trim().min(2, 'Enter a pincode or area name').max(100),
});

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q') ?? '';
  const parsed = querySchema.safeParse({ q });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a valid 6-digit pincode or area name.' },
      { status: 400 }
    );
  }

  const clean = parsed.data.q;

  // 1. Instant local lookup for Bengaluru pincodes & popular areas
  const local = lookupLocalGeo(clean);
  if (local) {
    return NextResponse.json(
      { ...local, source: 'local' },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  }

  // 2. Fallback: OpenStreetMap Nominatim (restricted to India) for any other pincode/area
  try {
    const ipHash = hashClientIp(extractClientIp(request.headers));
    const rate = await checkAndRecordRateLimit(ipHash, 'maps_resolve', 30, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many lookups. Try again shortly.' },
        { status: 429 }
      );
    }

    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');
    url.searchParams.set('countrycodes', 'in');
    if (isIndianPincode(clean)) {
      url.searchParams.set('postalcode', clean);
    } else {
      url.searchParams.set('q', clean);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    let res: Response;
    try {
      res = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'NoMid-IndiaFoodMap/1.0',
          'Accept-Language': 'en',
        },
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: 'Could not look up that area right now.' },
        { status: 502 }
      );
    }

    const results = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
    }>;

    const first = results[0];
    if (!first?.lat || !first?.lon) {
      return NextResponse.json(
        { error: `Could not find "${clean}" in India.` },
        { status: 404 }
      );
    }

    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinIndia(lat, lng)) {
      return NextResponse.json(
        { error: 'Only locations inside India are supported.' },
        { status: 404 }
      );
    }

    const labelParts = (first.display_name || clean).split(',').slice(0, 2);
    const label = labelParts.map((s) => s.trim()).join(', ');
    const zoom = isIndianPincode(clean) ? 14.3 : 13.5;

    return NextResponse.json(
      { lat, lng, label, zoom, source: 'nominatim' },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    console.error('[GET /api/utils/geocode]', err);
    return NextResponse.json(
      { error: 'Location lookup timed out. Try a Bengaluru pincode or area.' },
      { status: 504 }
    );
  }
}
