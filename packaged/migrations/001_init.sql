CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  feedback TEXT NOT NULL,
  project_context TEXT NOT NULL DEFAULT '',
  preview_json TEXT NOT NULL,
  report_json TEXT,
  markdown TEXT,
  pdf_base64 TEXT,
  stripe_session_id TEXT,
  payment_intent_id TEXT,
  checkout_idempotency_key TEXT,
  customer_email TEXT,
  download_token_hash TEXT,
  generation_error TEXT,
  generation_attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  paid_at TEXT,
  delivered_at TEXT,
  refunded_at TEXT
);

CREATE INDEX IF NOT EXISTS orders_stripe_session_id_idx ON orders (stripe_session_id);
CREATE INDEX IF NOT EXISTS orders_payment_intent_id_idx ON orders (payment_intent_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
