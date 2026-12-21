import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  buildGoogleMapsPlaceUrl,
  extractCoordsFromMapsUrl,
  isSafeMapsUrl,
} from '../src/lib/geo/maps-link';
import { isIndianPincode, lookupLocalGeo } from '../src/lib/geo/pincode-lookup';
import { groupColocatedDishes } from '../src/lib/geo/clustering';
import {
  boundsQuerySchema,
  submissionFieldsSchema,
  slugifyDish,
} from '../src/lib/schemas';
import {
  detectImageMimeFromBytes,
  MAX_FULL_WEBP_BYTES,
  MAX_OG_JPEG_BYTES,
  MAX_THUMB_WEBP_BYTES,
  processDishImage,
} from '../src/lib/images/server-process';
import { BENGALURU_SEED_DISHES } from '../src/data/bengaluru-seed';
import { getDishBySlug } from '../src/lib/repository/dishes';
import { getBestTimeStatus } from '../src/lib/geo/best-time';

test('maps-link parser extracts coordinates from all standard Google Maps formats', () => {
  assert.deepEqual(
    extractCoordsFromMapsUrl('https://www.google.com/maps/place/CTR/@12.998245,77.571234,17z'),
    { lat: 12.998245, lng: 77.571234 }
  );

  assert.deepEqual(
    extractCoordsFromMapsUrl('https://www.google.com/maps?q=12.948812,77.575411'),
    { lat: 12.948812, lng: 77.575411 }
  );

  assert.deepEqual(
    extractCoordsFromMapsUrl(
      'https://www.google.com/maps/place/Vidyarthi+Bhavan/@12.945,77.571,16z/data=!3d12.94501!4d77.57142'
    ),
    { lat: 12.94501, lng: 77.57142 }
  );

  assert.deepEqual(extractCoordsFromMapsUrl('12.9716, 77.5946'), {
    lat: 12.9716,
    lng: 77.5946,
  });

  // Reject out-of-India coords (e.g. London)
  assert.equal(
    extractCoordsFromMapsUrl('https://www.google.com/maps/@51.5074,-0.1278,15z'),
    null
  );
});

test('maps-link SSRF guard only allows official Google Maps hostnames', () => {
  assert.equal(isSafeMapsUrl('https://maps.app.goo.gl/abc123'), true);
  assert.equal(isSafeMapsUrl('https://www.google.com/maps/place/Test'), true);
  assert.equal(isSafeMapsUrl('http://127.0.0.1:8080/admin'), false);
  assert.equal(isSafeMapsUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeMapsUrl('https://evil.example.com/maps?q=12.9,77.5'), false);
});

test('buildGoogleMapsPlaceUrl opens shop detail card instead of raw routing', () => {
  const url = buildGoogleMapsPlaceUrl({
    place_name: 'CTR Shri Sagar',
    area: 'Malleswaram',
    city: 'Bengaluru',
    lat: 12.99824,
    lng: 77.57123,
  });
  assert.equal(
    url,
    'https://www.google.com/maps/search/?api=1&query=CTR%20Shri%20Sagar%2C%20Malleswaram%2C%20Bengaluru'
  );
});

test('pincode and area lookup handles Bengaluru pincodes, aliases, and validation', () => {
  assert.equal(isIndianPincode('560003'), true);
  assert.equal(isIndianPincode('060003'), false);
  assert.equal(isIndianPincode('5600'), false);

  const pinMatch = lookupLocalGeo('560038');
  assert.ok(pinMatch);
  assert.match(pinMatch.label, /Indiranagar/);

  const aliasMatch = lookupLocalGeo('vv puram');
  assert.ok(aliasMatch);
  assert.match(aliasMatch.label, /VV Puram/);

  assert.equal(lookupLocalGeo('400001'), null);
});

test('groupColocatedDishes stacks stalls within 15m (e.g. VV Puram Food Street)', () => {
  const sample = [
    {
      id: 'a',
      slug: 'a',
      dish_name: 'Masala Puri',
      place_name: 'Stall 1',
      area: 'VV Puram',
      city: 'Bengaluru',
      lat: 12.94881,
      lng: 77.57541,
      thumb_url: '/a.webp',
      blurhash: null,
      dietary: 'veg' as const,
    },
    {
      id: 'b',
      slug: 'b',
      dish_name: 'Avarebele Dosa',
      place_name: 'Stall 2',
      area: 'VV Puram',
      city: 'Bengaluru',
      lat: 12.94884,
      lng: 77.57545,
      thumb_url: '/b.webp',
      blurhash: null,
      dietary: 'veg' as const,
    },
    {
      id: 'c',
      slug: 'c',
      dish_name: 'Benne Dosa',
      place_name: 'CTR',
      area: 'Malleswaram',
      city: 'Bengaluru',
      lat: 12.99824,
      lng: 77.57123,
      thumb_url: '/c.webp',
      blurhash: null,
      dietary: 'veg' as const,
    },
  ];

  const groups = groupColocatedDishes(sample, 15);
  assert.equal(groups.length, 2);
  const stack = groups.find((g) => g.dishes.length === 2);
  assert.ok(stack, 'expected 2 co-located VV Puram dishes to stack');
});

test('Zod schemas enforce 140-char descriptions, India bounds, and handle cleanup', () => {
  const ok = submissionFieldsSchema.safeParse({
    dish_name: 'Benne Masala Dosa',
    place_name: 'CTR Shri Sagar',
    area: 'Malleswaram',
    city: 'Bengaluru',
    dietary: 'veg',
    description: 'Crispy lace-edged dosa swimming in melting butter. Ask for extra red chutney.',
    lat: 12.9982,
    lng: 77.5712,
    credit_handle: '@@blr_foodie!',
    own_photo_confirmed: 'true',
  });
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data.credit_handle, '@blr_foodie');
  }

  const tooLong = submissionFieldsSchema.safeParse({
    dish_name: 'Test Dish',
    place_name: 'Test Place',
    area: 'Indiranagar',
    city: 'Bengaluru',
    dietary: 'veg',
    description: 'x'.repeat(141),
    lat: 12.97,
    lng: 77.64,
    own_photo_confirmed: true,
  });
  assert.equal(tooLong.success, false);

  const badBounds = boundsQuerySchema.safeParse({
    min_lat: 13.1,
    max_lat: 12.8,
    min_lng: 77.4,
    max_lng: 77.8,
  });
  assert.equal(badBounds.success, false);

  assert.equal(slugifyDish('Benne Masala Dosa', 'CTR Shri Sagar'), 'benne-masala-dosa-ctr-shri-sagar');
});

test('processDishImage rejects spoofed MIME, strips EXIF, and enforces byte budgets', async () => {
  const fakeBuffer = Buffer.from('not-actually-an-image-payload-123456');
  assert.equal(detectImageMimeFromBytes(fakeBuffer), null);

  await assert.rejects(() => processDishImage(fakeBuffer), /Unsupported or corrupted image/);

  // Create a synthetic 1000x1000 JPEG with EXIF metadata attached
  const jpegWithExif = await sharp({
    create: {
      width: 1000,
      height: 1000,
      channels: 3,
      background: { r: 215, g: 140, b: 60 },
    },
  })
    .withMetadata({ exif: { IFD0: { Artist: 'Private User GPS' } } })
    .jpeg({ quality: 92 })
    .toBuffer();

  assert.equal(detectImageMimeFromBytes(jpegWithExif), 'image/jpeg');

  const processed = await processDishImage(jpegWithExif);
  assert.ok(processed.fullWebp.length <= MAX_FULL_WEBP_BYTES);
  assert.ok(processed.thumbWebp.length <= MAX_THUMB_WEBP_BYTES);
  assert.ok(processed.ogJpeg.length <= MAX_OG_JPEG_BYTES);
  assert.ok(processed.blurhash.length >= 6);

  const fullMeta = await sharp(processed.fullWebp).metadata();
  const thumbMeta = await sharp(processed.thumbWebp).metadata();
  assert.equal(fullMeta.exif, undefined, 'EXIF metadata must be stripped from full WebP');
  assert.equal(thumbMeta.exif, undefined, 'EXIF metadata must be stripped from thumb WebP');
  assert.equal(thumbMeta.width, 120);
  assert.equal(thumbMeta.height, 120);
});

test('Bengaluru seed dataset meets every PRD field constraint', () => {
  assert.ok(BENGALURU_SEED_DISHES.length >= 40, `expected >= 40 dishes, got ${BENGALURU_SEED_DISHES.length}`);
  const slugs = new Set<string>();
  for (const d of BENGALURU_SEED_DISHES) {
    assert.ok(!slugs.has(d.slug), `duplicate slug: ${d.slug}`);
    slugs.add(d.slug);
    assert.ok(d.description.length <= 140, `description too long for ${d.slug}: ${d.description.length}`);
    assert.ok(d.lat >= 12.75 && d.lat <= 13.2, `unexpected Bengaluru lat for ${d.slug}`);
    assert.ok(d.lng >= 77.35 && d.lng <= 77.85, `unexpected Bengaluru lng for ${d.slug}`);
  }
});

test('getDishBySlug includes same_place_dishes for multi-dish restaurants', async () => {
  const ctr = await getDishBySlug('benne-masala-dosa-ctr');
  assert.ok(ctr);
  assert.ok(ctr.same_place_dishes && ctr.same_place_dishes.length >= 2);
  assert.ok(ctr.same_place_dishes.some((d) => d.slug === 'mangalore-buns-ctr'));
});

test('getBestTimeStatus evaluates IST windows and closed days accurately', () => {
  // 2026-12-21 is a Monday; 09:00 IST = 03:30 UTC
  const monday9amIst = new Date('2026-12-21T03:30:00Z');
  assert.deepEqual(
    getBestTimeStatus('7:30 AM – 12:30 PM · Closed Mon', monday9amIst),
    { state: 'closed', label: 'Closed Mon' }
  );

  // Tuesday 09:00 IST -> open
  const tuesday9amIst = new Date('2026-12-22T03:30:00Z');
  assert.deepEqual(
    getBestTimeStatus('7:30 AM – 12:30 PM · Closed Mon', tuesday9amIst),
    { state: 'open', label: 'Open around now' }
  );

  // Tuesday 16:00 IST (10:30 UTC) against evening window -> upcoming
  const tuesday4pmIst = new Date('2026-12-22T10:30:00Z');
  assert.deepEqual(
    getBestTimeStatus('6:00 PM – 11:00 PM', tuesday4pmIst),
    { state: 'upcoming', label: 'Opens 6:00 PM' }
  );

  // Overnight window (e.g. Rameshwaram 6:30 AM - 1:00 AM) at 00:15 IST (18:45 UTC prev day)
  const afterMidnightIst = new Date('2026-12-22T18:45:00Z');
  assert.deepEqual(
    getBestTimeStatus('6:30 AM – 1:00 AM', afterMidnightIst),
    { state: 'open', label: 'Open around now' }
  );
});
