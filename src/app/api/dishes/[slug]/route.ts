import { NextRequest, NextResponse } from 'next/server';
import { getDishBySlug } from '@/lib/repository/dishes';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!slug || slug.length > 120) {
    return NextResponse.json({ error: 'Invalid dish slug' }, { status: 400 });
  }

  try {
    const dish = await getDishBySlug(slug);
    if (!dish) {
      return NextResponse.json({ error: 'Dish not found' }, { status: 404 });
    }

    return NextResponse.json(dish, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    console.error('[GET /api/dishes/[slug]]', err);
    return NextResponse.json({ error: 'Unable to load dish' }, { status: 500 });
  }
}
