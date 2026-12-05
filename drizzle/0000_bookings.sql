CREATE TABLE IF NOT EXISTS gada_bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, request_key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, phone TEXT NOT NULL, type TEXT NOT NULL, day TEXT NOT NULL, slot TEXT NOT NULL, guests INTEGER NOT NULL, items TEXT NOT NULL, note TEXT NOT NULL, value INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'New', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS gada_booking_day ON gada_bookings(day, id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gada_owner_sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gada_login_limits (client TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
