import { NextRequest, NextResponse } from 'next/server';
import { searchQuerySchema } from '@/lib/schemas';
import { searchApprovedDishes } from '@/lib/repository/dishes';

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = searchQuerySchema.safeParse(params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Search query must be at least 2 characters', details: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const dishes = await searchApprovedDishes(parsed.data.q, parsed.data.veg_only);
    return NextResponse.json(
      { dishes, matchCount: dishes.length },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
        },
      }
    );
  } catch (err) {
    console.error('[GET /api/dishes/search]', err);
    return NextResponse.json({ error: 'Search failed. Please try again.' }, { status: 500 });
  }
}
