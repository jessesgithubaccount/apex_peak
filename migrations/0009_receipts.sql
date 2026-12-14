-- Receipts uploaded by hand from the admin "Business metrics" screen.
-- Money is stored as whole cents (amount_cents) so totals never pick up floating point drift.
-- The receipt file itself (photo or PDF) lives privately in R2 under receipts/<id>/ and is only
-- served through /api/admin/receipts/<id>/file, which needs the Cloudflare Access sign-in.
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  receipt_no TEXT NOT NULL DEFAULT '',
  receipt_date TEXT NOT NULL,                 -- YYYY-MM-DD, the day the customer paid
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'KES',
  customer_name TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  lead_id TEXT,                               -- optional link to a quote lead / order
  service TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT '',
  payment_ref TEXT NOT NULL DEFAULT '',       -- e.g. the M-Pesa transaction code
  notes TEXT NOT NULL DEFAULT '',
  file_key TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  file_type TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_receipts_date ON receipts(receipt_date);
CREATE INDEX IF NOT EXISTS idx_receipts_lead ON receipts(lead_id);
CREATE INDEX IF NOT EXISTS idx_receipts_email ON receipts(customer_email);
