import { NextRequest, NextResponse } from 'next/server';
import { boundsQuerySchema } from '@/lib/schemas';
import { getDishesInBounds } from '@/lib/repository/dishes';

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = boundsQuerySchema.safeParse(params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid bounding box parameters', details: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const { dishes, truncated } = await getDishesInBounds(
      {
        minLat: parsed.data.min_lat,
        minLng: parsed.data.min_lng,
        maxLat: parsed.data.max_lat,
        maxLng: parsed.data.max_lng,
      },
      parsed.data.veg_only
    );

    return NextResponse.json(
      { dishes, truncated },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        },
      }
    );
  } catch (err) {
    console.error('[GET /api/dishes]', err);
    return NextResponse.json({ error: 'Unable to load dishes right now' }, { status: 500 });
  }
}
