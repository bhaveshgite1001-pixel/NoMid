import type { BoundingBox, DishDetailDTO, DishPinDTO, ReportReason } from '@/types/dish';
import { getPublicSupabase } from '@/lib/supabase/public';
import { getAdminSupabase } from '@/lib/supabase/admin';
import { BENGALURU_SEED_DISHES } from '@/data/bengaluru-seed';

// In-memory store for local dev fallback when Supabase env vars are not configured.
// Submissions stay strictly in pendingSubmissions and NEVER appear in public queries!
const pendingSubmissions: Array<Record<string, unknown>> = [];
const localReports: Array<{
  id: string;
  dish_id: string;
  reason: ReportReason;
  note?: string;
  reporter_hash: string;
  created_at: string;
}> = [];
const localEvents: Array<{ event_type: string; dish_slug?: string; created_at: string }> = [];

function toPinDTO(dish: DishDetailDTO): DishPinDTO {
  return {
    id: dish.id,
    slug: dish.slug,
    dish_name: dish.dish_name,
    place_name: dish.place_name,
    area: dish.area,
    city: dish.city,
    lat: dish.lat,
    lng: dish.lng,
    thumb_url: dish.thumb_url,
    blurhash: dish.blurhash,
    dietary: dish.dietary,
  };
}

export async function getDishesInBounds(
  bbox: BoundingBox,
  vegOnly: boolean
): Promise<{ dishes: DishPinDTO[]; truncated: boolean }> {
  const supabase = getPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase.rpc('get_dishes_in_bounds', {
      min_lat: bbox.minLat,
      min_lng: bbox.minLng,
      max_lat: bbox.maxLat,
      max_lng: bbox.maxLng,
      veg_only: vegOnly,
    });

    if (!error && Array.isArray(data)) {
      const dishes = data as DishPinDTO[];
      return { dishes, truncated: dishes.length >= 250 };
    }
    console.warn('[repository] get_dishes_in_bounds RPC failed, falling back to local seed:', error?.message);
  }

  const filtered = BENGALURU_SEED_DISHES.filter((d) => {
    if (vegOnly && d.dietary !== 'veg') return false;
    return (
      d.lat >= bbox.minLat &&
      d.lat <= bbox.maxLat &&
      d.lng >= bbox.minLng &&
      d.lng <= bbox.maxLng
    );
  }).slice(0, 250);

  return { dishes: filtered.map(toPinDTO), truncated: filtered.length >= 250 };
}

export async function searchApprovedDishes(
  query: string,
  vegOnly: boolean
): Promise<DishPinDTO[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const supabase = getPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase.rpc('search_dishes', {
      query_text: trimmed,
      veg_only: vegOnly,
      max_results: 50,
    });

    if (!error && Array.isArray(data)) {
      return (data as DishPinDTO[]).map((pin) => ({
        id: pin.id,
        slug: pin.slug,
        dish_name: pin.dish_name,
        place_name: pin.place_name,
        area: pin.area,
        city: pin.city,
        lat: pin.lat,
        lng: pin.lng,
        thumb_url: pin.thumb_url,
        blurhash: pin.blurhash,
        dietary: pin.dietary,
      }));
    }
    console.warn('[repository] search_dishes RPC failed, falling back to local seed:', error?.message);
  }

  const q = trimmed.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = BENGALURU_SEED_DISHES.filter((d) => !vegOnly || d.dietary === 'veg')
    .map((d) => {
      const name = d.dish_name.toLowerCase();
      const place = d.place_name.toLowerCase();
      const area = d.area.toLowerCase();
      const city = d.city.toLowerCase();
      const haystack = `${name} ${place} ${area} ${city}`;

      const matchesAll = tokens.every((t) => haystack.includes(t));
      if (!matchesAll) return null;

      let score = 0;
      if (name.startsWith(q)) score += 10;
      else if (name.includes(q)) score += 6;
      if (place.includes(q)) score += 4;
      if (area.includes(q)) score += 3;
      if (city.includes(q)) score += 1;

      return { dish: d, score };
    })
    .filter((item): item is { dish: DishDetailDTO; score: number } => item !== null)
    .sort((a, b) => b.score - a.score || a.dish.dish_name.localeCompare(b.dish.dish_name))
    .slice(0, 50);

  return scored.map((item) => toPinDTO(item.dish));
}

export async function getDishBySlug(slug: string): Promise<DishDetailDTO | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const supabase = getPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('dishes')
      .select(
        'id, slug, dish_name, place_name, area, city, lat, lng, thumb_url, photo_url, og_image_url, blurhash, dietary, description, best_time, credit_handle, created_at'
      )
      .eq('slug', cleanSlug)
      .eq('status', 'approved')
      .maybeSingle();

    if (!error && data) {
      const detail = data as DishDetailDTO;
      const { data: siblingRows } = await supabase
        .from('dishes')
        .select('id, slug, dish_name, place_name, area, city, lat, lng, thumb_url, blurhash, dietary')
        .eq('status', 'approved')
        .ilike('place_name', detail.place_name)
        .ilike('area', detail.area)
        .ilike('city', detail.city)
        .order('dish_name', { ascending: true })
        .limit(20);

      if (Array.isArray(siblingRows) && siblingRows.length > 1) {
        detail.same_place_dishes = siblingRows as DishPinDTO[];
      }
      return detail;
    }
    if (error) {
      console.warn('[repository] getDishBySlug failed, falling back to local seed:', error.message);
    }
  }

  const found = BENGALURU_SEED_DISHES.find((d) => d.slug === cleanSlug);
  if (!found) return null;

  const placeKey = found.place_name.trim().toLowerCase();
  const areaKey = found.area.trim().toLowerCase();
  const cityKey = found.city.trim().toLowerCase();

  const siblings = BENGALURU_SEED_DISHES.filter(
    (d) =>
      d.place_name.trim().toLowerCase() === placeKey &&
      d.area.trim().toLowerCase() === areaKey &&
      d.city.trim().toLowerCase() === cityKey
  ).map(toPinDTO);

  return siblings.length > 1 ? { ...found, same_place_dishes: siblings } : found;
}

export async function insertPendingSubmission(record: {
  slug: string;
  dish_name: string;
  place_name: string;
  area: string;
  city: string;
  dietary: 'veg' | 'egg' | 'non_veg';
  description: string;
  best_time?: string;
  lat: number;
  lng: number;
  photo_url: string;
  thumb_url: string;
  og_image_url: string;
  blurhash: string;
  credit_handle?: string;
}): Promise<{ id: string; persistedToCloud: boolean }> {
  const admin = getAdminSupabase();
  if (admin) {
    const { data, error } = await admin
      .from('dishes')
      .insert({
        slug: record.slug,
        dish_name: record.dish_name,
        place_name: record.place_name,
        area: record.area,
        city: record.city,
        dietary: record.dietary,
        description: record.description,
        best_time: record.best_time ?? null,
        location: `SRID=4326;POINT(${record.lng} ${record.lat})`,
        lat: record.lat,
        lng: record.lng,
        photo_url: record.photo_url,
        thumb_url: record.thumb_url,
        og_image_url: record.og_image_url,
        blurhash: record.blurhash,
        credit_handle: record.credit_handle ?? null,
        status: 'pending',
      })
      .select('id')
      .single();

    if (error) {
      throw new Error(`Failed to save submission: ${error.message}`);
    }
    return { id: String(data.id), persistedToCloud: true };
  }

  const localId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  pendingSubmissions.push({
    id: localId,
    ...record,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
  return { id: localId, persistedToCloud: false };
}

export async function insertDishReport(input: {
  dish_id: string;
  reason: ReportReason;
  note?: string;
  reporter_hash: string;
}): Promise<{ duplicate: boolean }> {
  const admin = getAdminSupabase();
  const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  if (admin) {
    const { count } = await admin
      .from('dish_reports')
      .select('id', { count: 'exact', head: true })
      .eq('dish_id', input.dish_id)
      .eq('reason', input.reason)
      .eq('reporter_hash', input.reporter_hash)
      .gte('created_at', cutoffIso);

    if (count && count > 0) {
      return { duplicate: true };
    }

    const { error } = await admin.from('dish_reports').insert({
      dish_id: input.dish_id,
      reason: input.reason,
      note: input.note ?? null,
      reporter_hash: input.reporter_hash,
    });
    if (error) throw new Error(`Failed to save report: ${error.message}`);
    return { duplicate: false };
  }

  const dup = localReports.some(
    (r) =>
      r.dish_id === input.dish_id &&
      r.reason === input.reason &&
      r.reporter_hash === input.reporter_hash &&
      r.created_at >= cutoffIso
  );
  if (dup) return { duplicate: true };

  localReports.push({
    id: `rep-${Date.now()}`,
    ...input,
    created_at: new Date().toISOString(),
  });
  return { duplicate: false };
}

export async function recordDishEvent(
  eventType: 'directions_click' | 'share_click' | 'sheet_open' | 'near_me_click',
  dishSlug?: string
): Promise<void> {
  const admin = getAdminSupabase();
  if (admin) {
    await admin.from('dish_events').insert({
      event_type: eventType,
      dish_slug: dishSlug ?? null,
    });
    return;
  }

  localEvents.push({
    event_type: eventType,
    dish_slug: dishSlug,
    created_at: new Date().toISOString(),
  });
}
