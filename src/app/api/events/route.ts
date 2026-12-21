import { NextRequest, NextResponse } from 'next/server';
import { eventPayloadSchema } from '@/lib/schemas';
import { recordDishEvent } from '@/lib/repository/dishes';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = eventPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    await recordDishEvent(parsed.data.event, parsed.data.dish_slug);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 202 });
  }
}
