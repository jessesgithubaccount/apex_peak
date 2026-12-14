CREATE TABLE IF NOT EXISTS quote_leads (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  phone_on_whatsapp TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  service TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  step TEXT NOT NULL DEFAULT 'first',
  step_index INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress',
  consent_followup INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  follow_up_at TEXT,
  followup_sent_at TEXT,
  admin_notified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_quote_leads_updated ON quote_leads(updated_at);
CREATE INDEX IF NOT EXISTS idx_quote_leads_status ON quote_leads(status);
CREATE INDEX IF NOT EXISTS idx_quote_leads_email ON quote_leads(email);
