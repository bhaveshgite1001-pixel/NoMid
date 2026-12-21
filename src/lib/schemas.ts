import { z } from 'zod';

export const INDIA_BOUNDS = {
  minLat: 6.0,
  maxLat: 38.0,
  minLng: 67.0,
  maxLng: 99.0,
} as const;

export const dietarySchema = z.enum(['veg', 'egg', 'non_veg']);
export const reportReasonSchema = z.enum(['closed', 'wrong_location', 'wrong_timing']);
export const analyticsEventSchema = z.enum([
  'directions_click',
  'share_click',
  'sheet_open',
  'near_me_click',
]);

export const boundsQuerySchema = z
  .object({
    min_lat: z.coerce.number().min(-90).max(90),
    min_lng: z.coerce.number().min(-180).max(180),
    max_lat: z.coerce.number().min(-90).max(90),
    max_lng: z.coerce.number().min(-180).max(180),
    veg_only: z
      .enum(['true', 'false', '1', '0'])
      .optional()
      .transform((v) => v === 'true' || v === '1'),
  })
  .refine((data) => data.min_lat <= data.max_lat, {
    message: 'min_lat must be <= max_lat',
  })
  .refine((data) => data.min_lng <= data.max_lng, {
    message: 'min_lng must be <= max_lng',
  });

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters').max(80),
  veg_only: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export const submissionFieldsSchema = z.object({
  dish_name: z.string().trim().min(2, 'Dish name is required').max(80),
  place_name: z.string().trim().min(2, 'Place or stall name is required').max(100),
  area: z.string().trim().min(2, 'Locality/area is required').max(80),
  city: z.string().trim().min(2, 'City is required').max(60),
  dietary: dietarySchema.default('veg'),
  description: z
    .string()
    .trim()
    .min(8, 'Add a short 2-line pitch (min 8 chars)')
    .max(140, 'Keep description under 140 characters'),
  best_time: z
    .string()
    .trim()
    .max(80, 'Timing tag must be under 80 characters')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  lat: z.coerce
    .number()
    .min(INDIA_BOUNDS.minLat, 'Pin must be within India')
    .max(INDIA_BOUNDS.maxLat, 'Pin must be within India'),
  lng: z.coerce
    .number()
    .min(INDIA_BOUNDS.minLng, 'Pin must be within India')
    .max(INDIA_BOUNDS.maxLng, 'Pin must be within India'),
  credit_handle: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => {
      if (!v) return undefined;
      const cleaned = v.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
      return cleaned.length > 0 ? `@${cleaned}` : undefined;
    }),
  own_photo_confirmed: z
    .union([z.literal('true'), z.literal(true)])
    .refine((v) => v === true || v === 'true', {
      message: 'Please confirm this is your own original photo',
    }),
});

export const reportPayloadSchema = z.object({
  dish_id: z.string().min(1).max(100),
  reason: reportReasonSchema,
  note: z
    .string()
    .trim()
    .max(280)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const resolveMapsLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(10, 'Paste a valid Google Maps link')
    .max(1000),
});

export const eventPayloadSchema = z.object({
  event: analyticsEventSchema,
  dish_slug: z.string().trim().max(120).optional(),
});

export function isWithinIndia(lat: number, lng: number): boolean {
  return (
    lat >= INDIA_BOUNDS.minLat &&
    lat <= INDIA_BOUNDS.maxLat &&
    lng >= INDIA_BOUNDS.minLng &&
    lng <= INDIA_BOUNDS.maxLng
  );
}

export function slugifyDish(dishName: string, placeName: string): string {
  const base = `${dishName}-${placeName}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'dish';
}
