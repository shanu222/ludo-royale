-- Ludo Royale online: players, friendships, finished games.
CREATE TABLE IF NOT EXISTS users (
  id           BIGSERIAL PRIMARY KEY,
  token_hash   TEXT UNIQUE NOT NULL,
  name         TEXT NOT NULL,
  avatar       TEXT NOT NULL DEFAULT '🦁',
  friend_code  TEXT UNIQUE NOT NULL,
  games        INTEGER NOT NULL DEFAULT 0,
  wins         INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS friendships (
  id            BIGSERIAL PRIMARY KEY,
  requester_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at  TIMESTAMPTZ,
  CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX IF NOT EXISTS friendships_addressee ON friendships (addressee_id, status);
CREATE INDEX IF NOT EXISTS friendships_requester ON friendships (requester_id, status);

CREATE TABLE IF NOT EXISTS games (
  id          BIGSERIAL PRIMARY KEY,
  room_kind   TEXT NOT NULL,
  mode        TEXT NOT NULL,
  power       BOOLEAN NOT NULL DEFAULT false,
  players     JSONB NOT NULL,
  winner_ids  BIGINT[] NOT NULL DEFAULT '{}',
  moves       INTEGER NOT NULL DEFAULT 0,
  started_at  TIMESTAMPTZ NOT NULL,
  ended_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS games_ended ON games (ended_at DESC);
