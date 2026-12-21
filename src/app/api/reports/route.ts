import { NextRequest, NextResponse } from 'next/server';
import { reportPayloadSchema } from '@/lib/schemas';
import { insertDishReport } from '@/lib/repository/dishes';
import {
  checkAndRecordRateLimit,
  extractClientIp,
  hashClientIp,
} from '@/lib/repository/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const ipHash = hashClientIp(extractClientIp(request.headers));
    const rate = await checkAndRecordRateLimit(ipHash, 'report', 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many reports submitted recently. Please try again later.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = reportPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid report payload', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = await insertDishReport({
      dish_id: parsed.data.dish_id,
      reason: parsed.data.reason,
      note: parsed.data.note,
      reporter_hash: ipHash,
    });

    return NextResponse.json(
      {
        ok: true,
        duplicate: result.duplicate,
        message: 'Thanks for the heads up. We will verify this silently.',
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/reports]', err);
    return NextResponse.json({ error: 'Unable to submit report right now.' }, { status: 500 });
  }
}
