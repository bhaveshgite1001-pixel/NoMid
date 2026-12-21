-- NoMid: Dish-First India Food Map (MVP v1)
-- Migration 0001: Extensions, Enums, Core Tables, Indexes, and RLS

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dietary_type') THEN
    CREATE TYPE dietary_type AS ENUM ('veg', 'egg', 'non_veg');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moderation_status') THEN
    CREATE TYPE moderation_status AS ENUM ('pending', 'approved', 'rejected', 'archived');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'report_reason') THEN
    CREATE TYPE report_reason AS ENUM ('closed', 'wrong_location', 'wrong_timing');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS dishes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  dish_name TEXT NOT NULL CHECK (char_length(trim(dish_name)) BETWEEN 2 AND 80),
  place_name TEXT NOT NULL CHECK (char_length(trim(place_name)) BETWEEN 2 AND 100),
  area TEXT NOT NULL CHECK (char_length(trim(area)) BETWEEN 2 AND 80),
  city TEXT NOT NULL CHECK (char_length(trim(city)) BETWEEN 2 AND 60),
  dietary dietary_type NOT NULL DEFAULT 'veg',
  description VARCHAR(140) NOT NULL CHECK (char_length(trim(description)) BETWEEN 8 AND 140),
  best_time TEXT CHECK (best_time IS NULL OR char_length(best_time) <= 80),
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN 6.0 AND 38.0),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN 67.0 AND 99.0),
  photo_url TEXT NOT NULL,
  thumb_url TEXT NOT NULL,            -- 120x120 WebP strictly < 15 KB for map pins
  og_image_url TEXT,                  -- JPEG variant for reliable WhatsApp link previews
  blurhash TEXT,                      -- Instant placeholder on slow mobile networks
  credit_handle TEXT CHECK (credit_handle IS NULL OR char_length(credit_handle) <= 40),
  status moderation_status NOT NULL DEFAULT 'pending',
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(dish_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(place_name, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(area, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(city, '')), 'C')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dishes_location ON dishes USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_dishes_status_city ON dishes (status, city);
CREATE INDEX IF NOT EXISTS idx_dishes_search_vector ON dishes USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_dishes_name_trgm ON dishes USING GIN (dish_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_dishes_place_trgm ON dishes USING GIN (place_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_dishes_area_trgm ON dishes USING GIN (area gin_trgm_ops);

CREATE TABLE IF NOT EXISTS dish_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dish_id UUID NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  reason report_reason NOT NULL,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 280),
  reporter_hash TEXT NOT NULL,        -- sha256(ip + salt) for dedup without storing IP
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dish_reports_dish_reason ON dish_reports (dish_id, reason);
CREATE INDEX IF NOT EXISTS idx_dish_reports_dedup ON dish_reports (dish_id, reason, reporter_hash, created_at);

-- Keep updated_at current on updates
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_dishes_updated_at ON dishes;
CREATE TRIGGER trg_dishes_updated_at
  BEFORE UPDATE ON dishes
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Row Level Security: public read ONLY on approved dishes; all writes via service role
ALTER TABLE dishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dish_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read approved dishes" ON dishes;
CREATE POLICY "Public can read approved dishes"
  ON dishes
  FOR SELECT
  USING (status = 'approved');

-- Storage bucket guidance (create in Supabase Dashboard or CLI):
--   Bucket name: dish-media (public read, no public write)
--   Paths:
--     full/<slug>-<hash>.webp   (max 150 KB, 800px wide, EXIF stripped)
--     thumb/<slug>-<hash>.webp  (max 15 KB, 120x120 cover)
--     og/<slug>-<hash>.jpg      (max 120 KB, 600x600 JPEG for WhatsApp previews)
