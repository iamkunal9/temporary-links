CREATE TABLE links (
  slug TEXT PRIMARY KEY,
  destination TEXT, -- erased once the link expires
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX links_expires_at ON links (expires_at);
