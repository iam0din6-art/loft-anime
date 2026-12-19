CREATE TABLE leaderboard_users (
  discord_id TEXT PRIMARY KEY NOT NULL,
  nickname TEXT NOT NULL CHECK (length(nickname) BETWEEN 2 AND 24),
  nickname_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE leaderboard_events (
  discord_id TEXT NOT NULL REFERENCES leaderboard_users(discord_id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('anime', 'manga')),
  media_id INTEGER NOT NULL CHECK (media_id > 0),
  unit_key TEXT NOT NULL CHECK (length(unit_key) BETWEEN 1 AND 136),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (discord_id, media_type, media_id, unit_key)
);

CREATE INDEX leaderboard_events_daily
  ON leaderboard_events (discord_id, created_at);
