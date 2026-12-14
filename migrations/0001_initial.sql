CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Web', client TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL, challenge TEXT NOT NULL DEFAULT '', solution TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0,
  home_images TEXT NOT NULL DEFAULT '[]', service_images TEXT NOT NULL DEFAULT '[]',
  other_images TEXT NOT NULL DEFAULT '[]', images TEXT NOT NULL DEFAULT '[]',
  video TEXT NOT NULL DEFAULT '', testimonials TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at);
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry ON admin_sessions(expires_at);
