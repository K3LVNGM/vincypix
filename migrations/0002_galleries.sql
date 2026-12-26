-- Client galleries: staff accounts, galleries, photos and storage accounting.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  salt TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE invites (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  user_id TEXT REFERENCES users (id) ON DELETE CASCADE, -- set = password reset for that person
  expires_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE galleries (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  client_name TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  pin_enc TEXT,                                -- encrypted, NULL = no PIN
  expires_on TEXT,                             -- YYYY-MM-DD, last day the client can open it
  download_mode TEXT NOT NULL DEFAULT 'high' CHECK (download_mode IN ('high', 'original')),
  downloads INTEGER NOT NULL DEFAULT 1,
  cover_id TEXT,
  created_at INTEGER NOT NULL,
  last_opened_at INTEGER
);
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries (id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  size_thumb INTEGER NOT NULL,
  size_web INTEGER NOT NULL,
  size_full INTEGER NOT NULL,
  crc32 INTEGER NOT NULL,                      -- of the download file, lets us stream ZIPs cheaply
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_photos_gallery ON photos (gallery_id, status, filename);
CREATE TABLE attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);

-- Running total of stored bytes, kept in step by triggers.
CREATE TABLE storage (id INTEGER PRIMARY KEY CHECK (id = 1), bytes INTEGER NOT NULL);
INSERT INTO storage (id, bytes) VALUES (1, 0);
CREATE TRIGGER photos_added AFTER INSERT ON photos BEGIN
  UPDATE storage SET bytes = bytes + NEW.size_thumb + NEW.size_web + NEW.size_full WHERE id = 1;
END;
CREATE TRIGGER photos_removed AFTER DELETE ON photos BEGIN
  UPDATE storage SET bytes = bytes - OLD.size_thumb - OLD.size_web - OLD.size_full WHERE id = 1;
END;
