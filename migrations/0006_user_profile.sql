-- Store everything a customer entered in the Get Quote form on their user record.
ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN whatsapp_number TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN phone_on_whatsapp TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN location TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN consent_followup INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN data_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN updated_at TEXT;
