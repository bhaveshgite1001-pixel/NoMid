-- NoMid: Migration 0002 - Spatial RPCs, Search RPC, and Moderation View

-- Viewport bounding-box fetch (matches PRD contract)
CREATE OR REPLACE FUNCTION get_dishes_in_bounds(
  min_lat DOUBLE PRECISION,
  min_lng DOUBLE PRECISION,
  max_lat DOUBLE PRECISION,
  max_lng DOUBLE PRECISION,
  veg_only BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  dish_name TEXT,
  place_name TEXT,
  area TEXT,
  city TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  thumb_url TEXT,
  blurhash TEXT,
  dietary dietary_type
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT
    d.id,
    d.slug,
    d.dish_name,
    d.place_name,
    d.area,
    d.city,
    d.lat,
    d.lng,
    d.thumb_url,
    d.blurhash,
    d.dietary
  FROM dishes d
  WHERE d.status = 'approved'
    AND (NOT veg_only OR d.dietary = 'veg')
    AND d.location && ST_MakeEnvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography
  ORDER BY d.created_at DESC
  LIMIT 250;
$$;

-- Instant prefix & fuzzy search across dish_name, place_name, area, and city
CREATE OR REPLACE FUNCTION search_dishes(
  query_text TEXT,
  veg_only BOOLEAN DEFAULT FALSE,
  max_results INT DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  dish_name TEXT,
  place_name TEXT,
  area TEXT,
  city TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  thumb_url TEXT,
  blurhash TEXT,
  dietary dietary_type,
  score DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH q AS (
    SELECT
      trim(query_text) AS raw,
      plainto_tsquery('english', trim(query_text)) AS ts_q
  )
  SELECT
    d.id,
    d.slug,
    d.dish_name,
    d.place_name,
    d.area,
    d.city,
    d.lat,
    d.lng,
    d.thumb_url,
    d.blurhash,
    d.dietary,
    (
      coalesce(ts_rank(d.search_vector, q.ts_q), 0) * 2.0 +
      CASE WHEN lower(d.dish_name) LIKE lower(q.raw) || '%' THEN 1.5 ELSE 0 END +
      greatest(
        similarity(d.dish_name, q.raw),
        similarity(d.place_name, q.raw),
        similarity(d.area, q.raw),
        similarity(d.city, q.raw)
      )
    )::double precision AS score
  FROM dishes d, q
  WHERE d.status = 'approved'
    AND (NOT veg_only OR d.dietary = 'veg')
    AND char_length(q.raw) >= 2
    AND (
      d.search_vector @@ q.ts_q
      OR d.dish_name ILIKE '%' || q.raw || '%'
      OR d.place_name ILIKE '%' || q.raw || '%'
      OR d.area ILIKE '%' || q.raw || '%'
      OR d.city ILIKE '%' || q.raw || '%'
      OR similarity(d.dish_name, q.raw) > 0.28
    )
  ORDER BY score DESC, d.dish_name ASC
  LIMIT least(greatest(max_results, 1), 100);
$$;

-- Edge case #5: Flag approved dishes with >= 2 independent 'closed' reports for manual verification
CREATE OR REPLACE VIEW dishes_needing_review AS
SELECT
  d.id,
  d.slug,
  d.dish_name,
  d.place_name,
  d.area,
  d.city,
  d.status,
  count(DISTINCT r.reporter_hash) FILTER (WHERE r.reason = 'closed') AS distinct_closed_reports,
  count(r.id) AS total_reports,
  max(r.created_at) AS latest_report_at
FROM dishes d
JOIN dish_reports r ON r.dish_id = d.id
WHERE d.status = 'approved'
GROUP BY d.id
HAVING count(DISTINCT r.reporter_hash) FILTER (WHERE r.reason = 'closed') >= 2
ORDER BY distinct_closed_reports DESC, latest_report_at DESC;
