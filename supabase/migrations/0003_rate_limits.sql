-- NoMid: Migration 0003 - Serverless-Safe Rate Limiting & Zero-PII Event Counters

CREATE TABLE IF NOT EXISTS rate_limit_events (
  id BIGSERIAL PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  action TEXT NOT NULL,                 -- 'submission' | 'report' | 'maps_resolve'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup
  ON rate_limit_events (ip_hash, action, created_at DESC);

ALTER TABLE rate_limit_events ENABLE ROW LEVEL SECURITY;

-- Zero-PII product metrics table (Directions click rate, share rate)
CREATE TABLE IF NOT EXISTS dish_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN ('directions_click', 'share_click', 'sheet_open', 'near_me_click')),
  dish_slug TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dish_events_type_created
  ON dish_events (event_type, created_at DESC);

ALTER TABLE dish_events ENABLE ROW LEVEL SECURITY;

-- Cleanup helper (can be triggered via pg_cron or manual maintenance)
CREATE OR REPLACE FUNCTION cleanup_old_rate_limit_events()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
AS $$
  DELETE FROM rate_limit_events WHERE created_at < NOW() - INTERVAL '48 hours';
$$;
