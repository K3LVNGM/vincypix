-- Site editing: packages and photos saved by staff, kept as versions so that a mistake can be undone.
CREATE TABLE content (
  key TEXT NOT NULL CHECK (key IN ('packages', 'photos')),
  version INTEGER NOT NULL,                    -- the highest one is live
  data TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  saved_by TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (key, version)
);
-- Files behind the site's own photos. Client gallery photos stay in `photos`.
CREATE TABLE site_photos (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  sizes TEXT NOT NULL,                         -- JSON list of [width, bytes]
  bytes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  created_at INTEGER NOT NULL
);
CREATE TRIGGER site_photos_added AFTER INSERT ON site_photos BEGIN
  UPDATE storage SET bytes = bytes + NEW.bytes WHERE id = 1;
END;
CREATE TRIGGER site_photos_removed AFTER DELETE ON site_photos BEGIN
  UPDATE storage SET bytes = bytes - OLD.bytes WHERE id = 1;
END;

-- Client galleries: albums inside a gallery, a cover style, and the client's favourites.
ALTER TABLE galleries ADD COLUMN cover_style TEXT NOT NULL DEFAULT 'split';
ALTER TABLE galleries ADD COLUMN theme TEXT NOT NULL DEFAULT 'light';
ALTER TABLE galleries ADD COLUMN favourites INTEGER NOT NULL DEFAULT 1;
CREATE TABLE albums (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX idx_albums_gallery ON albums (gallery_id, position);
ALTER TABLE photos ADD COLUMN album_id TEXT REFERENCES albums (id) ON DELETE SET NULL;
CREATE TABLE pick_lists (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,             -- the cookie on the client's device
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  sent_at INTEGER,                             -- set when the client presses Send to Vincy
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_pick_lists_gallery ON pick_lists (gallery_id);
CREATE TABLE picks (
  list_id TEXT NOT NULL REFERENCES pick_lists (id) ON DELETE CASCADE,
  photo_id TEXT NOT NULL REFERENCES photos (id) ON DELETE CASCADE,
  PRIMARY KEY (list_id, photo_id)
) WITHOUT ROWID;
CREATE INDEX idx_picks_photo ON picks (photo_id);
