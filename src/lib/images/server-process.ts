import sharp, { type Sharp } from 'sharp';
import { encode } from 'blurhash';

export const MAX_RAW_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw upload cap
export const MAX_FULL_WEBP_BYTES = 150 * 1024; // 150 KB strict budget
export const MAX_THUMB_WEBP_BYTES = 15 * 1024; // 15 KB strict budget
export const MAX_OG_JPEG_BYTES = 120 * 1024; // 120 KB WhatsApp-friendly JPEG

export interface ProcessedDishImages {
  fullWebp: Buffer;
  thumbWebp: Buffer;
  ogJpeg: Buffer;
  blurhash: string;
}

/**
 * Validates file signature (magic bytes) to prevent spoofed MIME extensions.
 */
export function detectImageMimeFromBytes(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'image/webp';
  }

  return null;
}

/**
 * Strips all EXIF/ICC/GPS metadata (via .rotate() + default metadata removal in sharp),
 * generates budget-capped full WebP, 120x120 pin thumb WebP, WhatsApp OG JPEG, and BlurHash.
 */
export async function processDishImage(rawBuffer: Buffer): Promise<ProcessedDishImages> {
  if (rawBuffer.length > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Image exceeds maximum upload size of 5 MB.');
  }

  const detectedMime = detectImageMimeFromBytes(rawBuffer);
  if (!detectedMime) {
    throw new Error('Unsupported or corrupted image. Upload a JPEG, PNG, or WebP photo.');
  }

  // 1. Full card photo (800px wide WebP, <= 150 KB, EXIF stripped)
  const fullWebp = await encodeWebpUnderBudget(
    sharp(rawBuffer).rotate().resize({ width: 800, withoutEnlargement: true }),
    MAX_FULL_WEBP_BYTES,
    [82, 74, 66, 56, 46, 36]
  );

  // 2. Map pin thumbnail (120x120 WebP, <= 15 KB, EXIF stripped)
  const thumbWebp = await encodeWebpUnderBudget(
    sharp(rawBuffer).rotate().resize(120, 120, { fit: 'cover', position: 'centre' }),
    MAX_THUMB_WEBP_BYTES,
    [76, 66, 56, 46, 36]
  );

  // 3. WhatsApp OpenGraph preview image (600x600 JPEG, <= 120 KB, EXIF stripped)
  const ogJpeg = await encodeJpegUnderBudget(
    sharp(rawBuffer).rotate().resize(600, 600, { fit: 'cover', position: 'centre' }),
    MAX_OG_JPEG_BYTES,
    [82, 74, 64, 54, 44]
  );

  // 4. BlurHash placeholder (32x32 RGBA)
  const { data, info } = await sharp(rawBuffer)
    .rotate()
    .resize(32, 32, { fit: 'cover', position: 'centre' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const blurhash = encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3);

  return { fullWebp, thumbWebp, ogJpeg, blurhash };
}

async function encodeWebpUnderBudget(
  pipeline: Sharp,
  maxBytes: number,
  qualities: number[]
): Promise<Buffer> {
  let lastBuffer = Buffer.alloc(0);
  for (const quality of qualities) {
    const buf = await pipeline.clone().webp({ quality, effort: 5 }).toBuffer();
    lastBuffer = buf;
    if (buf.length <= maxBytes) return buf;
  }
  return lastBuffer;
}

async function encodeJpegUnderBudget(
  pipeline: Sharp,
  maxBytes: number,
  qualities: number[]
): Promise<Buffer> {
  let lastBuffer = Buffer.alloc(0);
  for (const quality of qualities) {
    const buf = await pipeline.clone().jpeg({ quality, mozjpeg: true }).toBuffer();
    lastBuffer = buf;
    if (buf.length <= maxBytes) return buf;
  }
  return lastBuffer;
}
