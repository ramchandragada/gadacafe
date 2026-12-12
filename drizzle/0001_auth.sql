CREATE TABLE staff (id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL COLLATE NOCASE UNIQUE, role TEXT NOT NULL CHECK(role IN ('owner','manager','kitchen','waiter','rider')), phone TEXT NOT NULL DEFAULT '', credential_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, auth_version INTEGER NOT NULL DEFAULT 1, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, totp_secret TEXT, pending_secret TEXT, pending_expires INTEGER NOT NULL DEFAULT 0, last_otp INTEGER NOT NULL DEFAULT -1);
--> statement-breakpoint
CREATE TABLE staff_sessions (id TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id), token_hash TEXT NOT NULL UNIQUE, auth_version INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, device TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX staff_sessions_staff ON staff_sessions(staff_id,expires_at);
--> statement-breakpoint
CREATE TABLE auth_rate (key TEXT PRIMARY KEY, until INTEGER NOT NULL, count INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT, actor_name TEXT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, before_json TEXT, after_json TEXT, device TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
--> statement-breakpoint
CREATE INDEX audit_log_time ON audit_log(created_at,id);
--> statement-breakpoint
CREATE TABLE staff_bootstrap (id INTEGER PRIMARY KEY CHECK (id=1));
