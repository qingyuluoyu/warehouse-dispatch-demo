CREATE TABLE IF NOT EXISTS demo_sessions (
  id TEXT PRIMARY KEY,
  merchant_token TEXT NOT NULL UNIQUE,
  driver_token TEXT NOT NULL UNIQUE,
  customer_token TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  state_json TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS demo_sessions_expiry ON demo_sessions (expires_at);
