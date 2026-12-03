-- Open requests from any online player, with blocking and an opt-out.
ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_requests BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked ON blocks (blocked_id);
