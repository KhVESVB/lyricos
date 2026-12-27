PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS members (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  -- Legacy storage: 'admin' means manager; only BOOTSTRAP_ADMIN_EMAIL is the actual administrator.
  role TEXT NOT NULL CHECK(role IN ('admin','editor')),
  google_sub TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL REFERENCES members(email) ON DELETE CASCADE,
  google_sub TEXT NOT NULL,
  csrf TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS oauth_pending (
  token_hash TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_expiry ON oauth_pending(expires);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  commit_sha TEXT
);
CREATE TABLE IF NOT EXISTS login_buckets (
  bucket INTEGER NOT NULL,
  client TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY(bucket,client)
);
CREATE TABLE IF NOT EXISTS workspace_drafts (
 owner TEXT NOT NULL, song_id TEXT NOT NULL, payload TEXT NOT NULL, title TEXT NOT NULL,
 revision TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner,song_id)
);
CREATE TABLE IF NOT EXISTS workspace_reviews (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, song_id TEXT NOT NULL, payload TEXT NOT NULL,
 base_sha TEXT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('pending','processing','approved','returned')),
 feedback TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 decision_by TEXT, commit_sha TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS workspace_review_pending ON workspace_reviews(owner,song_id)
 WHERE status IN ('pending','processing');
CREATE INDEX IF NOT EXISTS workspace_review_order ON workspace_reviews(owner,updated_at);
