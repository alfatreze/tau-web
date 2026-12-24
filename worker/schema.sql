CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('meter', 'theme')), state TEXT NOT NULL CHECK (state IN ('waiting', 'approved', 'rejected', 'removed', 'replaced')),
  name TEXT NOT NULL, author TEXT NOT NULL, note TEXT NOT NULL, source TEXT NOT NULL, licence TEXT NOT NULL, version TEXT NOT NULL, ref TEXT NOT NULL,
  sha256 TEXT NOT NULL, size INTEGER NOT NULL, created INTEGER NOT NULL, decided INTEGER);
CREATE INDEX IF NOT EXISTS items_state ON items (state, kind, decided);
CREATE INDEX IF NOT EXISTS items_sha ON items (sha256);
CREATE TABLE IF NOT EXISTS hits (who TEXT NOT NULL, what TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS hits_who ON hits (who, what, at);
CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
