-- Player reports (Google Play user-generated content policy) and account deletion support.
CREATE TABLE IF NOT EXISTS reports (
  id           BIGSERIAL PRIMARY KEY,
  reporter_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reported_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reported_name TEXT NOT NULL DEFAULT '',
  reason       TEXT NOT NULL,
  details      TEXT NOT NULL DEFAULT '',
  chat         JSONB NOT NULL DEFAULT '[]',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_open ON reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_reported ON reports (reported_id);
