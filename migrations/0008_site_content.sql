-- Editable website content managed from the admin dashboard.
-- One row per key: texts (wording overrides), services, courses, titles (page titles + description).
CREATE TABLE IF NOT EXISTS site_content (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
