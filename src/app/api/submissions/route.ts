import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { submissionFieldsSchema, slugifyDish } from '@/lib/schemas';
import {
  MAX_RAW_UPLOAD_BYTES,
  processDishImage,
} from '@/lib/images/server-process';
import { getServerEnv } from '@/lib/env';
import { getAdminSupabase } from '@/lib/supabase/admin';
import { insertPendingSubmission } from '@/lib/repository/dishes';
import {
  checkAndRecordRateLimit,
  extractClientIp,
  hashClientIp,
} from '@/lib/repository/rate-limit';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const ipHash = hashClientIp(extractClientIp(request.headers));
    const rate = await checkAndRecordRateLimit(ipHash, 'submission', 5, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many submissions. Please try again in an hour.' },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const photo = formData.get('photo');

    if (!(photo instanceof File) || photo.size === 0) {
      return NextResponse.json({ error: 'Dish photo is required.' }, { status: 400 });
    }

    if (photo.size > MAX_RAW_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Photo is too large. Keep uploads under 5 MB.' },
        { status: 413 }
      );
    }

    const rawFields = {
      dish_name: formData.get('dish_name'),
      place_name: formData.get('place_name'),
      area: formData.get('area'),
      city: formData.get('city'),
      dietary: formData.get('dietary') ?? 'veg',
      description: formData.get('description'),
      best_time: formData.get('best_time') ?? undefined,
      lat: formData.get('lat'),
      lng: formData.get('lng'),
      credit_handle: formData.get('credit_handle') ?? undefined,
      own_photo_confirmed: formData.get('own_photo_confirmed'),
    };

    const parsed = submissionFieldsSchema.safeParse(rawFields);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Please check your submission fields.',
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await photo.arrayBuffer());
    const processed = await processDishImage(rawBuffer);

    const shortHash = crypto.randomBytes(4).toString('hex');
    const baseSlug = slugifyDish(parsed.data.dish_name, parsed.data.place_name);
    const slug = `${baseSlug}-${shortHash}`;

    let photoUrl = `pending-local://${slug}.webp`;
    let thumbUrl = `pending-local://${slug}-thumb.webp`;
    let ogImageUrl = `pending-local://${slug}-og.jpg`;

    const admin = getAdminSupabase();
    if (admin) {
      const bucket = getServerEnv().SUPABASE_STORAGE_BUCKET;
      const fullPath = `full/${slug}.webp`;
      const thumbPath = `thumb/${slug}.webp`;
      const ogPath = `og/${slug}.jpg`;

      const [fullRes, thumbRes, ogRes] = await Promise.all([
        admin.storage.from(bucket).upload(fullPath, processed.fullWebp, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        }),
        admin.storage.from(bucket).upload(thumbPath, processed.thumbWebp, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        }),
        admin.storage.from(bucket).upload(ogPath, processed.ogJpeg, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        }),
      ]);

      if (fullRes.error || thumbRes.error || ogRes.error) {
        console.error('[POST /api/submissions] Storage error', {
          full: fullRes.error,
          thumb: thumbRes.error,
          og: ogRes.error,
        });
        return NextResponse.json(
          { error: 'Failed to store uploaded photo. Please try again.' },
          { status: 500 }
        );
      }

      photoUrl = admin.storage.from(bucket).getPublicUrl(fullPath).data.publicUrl;
      thumbUrl = admin.storage.from(bucket).getPublicUrl(thumbPath).data.publicUrl;
      ogImageUrl = admin.storage.from(bucket).getPublicUrl(ogPath).data.publicUrl;
    }

    const saved = await insertPendingSubmission({
      slug,
      dish_name: parsed.data.dish_name,
      place_name: parsed.data.place_name,
      area: parsed.data.area,
      city: parsed.data.city,
      dietary: parsed.data.dietary,
      description: parsed.data.description,
      best_time: parsed.data.best_time,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      photo_url: photoUrl,
      thumb_url: thumbUrl,
      og_image_url: ogImageUrl,
      blurhash: processed.blurhash,
      credit_handle: parsed.data.credit_handle,
    });

    return NextResponse.json(
      {
        ok: true,
        id: saved.id,
        status: 'pending',
        message: 'Thanks! Your dish is queued for a quick check before appearing on the map.',
        metrics: {
          fullBytes: processed.fullWebp.length,
          thumbBytes: processed.thumbWebp.length,
          ogBytes: processed.ogJpeg.length,
          persistedToCloud: saved.persistedToCloud,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to process submission';
    const isClientError =
      message.includes('Unsupported or corrupted') ||
      message.includes('maximum upload size');
    console.error('[POST /api/submissions]', err);
    return NextResponse.json({ error: message }, { status: isClientError ? 400 : 500 });
  }
}
