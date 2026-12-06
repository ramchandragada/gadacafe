CREATE TABLE dining_tables(id TEXT PRIMARY KEY,number TEXT NOT NULL UNIQUE,area TEXT NOT NULL,seats INTEGER NOT NULL CHECK(seats>0),status TEXT NOT NULL DEFAULT 'free' CHECK(status IN ('free','occupied','bill_requested','cleaning')),order_id TEXT UNIQUE);
--> statement-breakpoint
CREATE TABLE customers(phone TEXT PRIMARY KEY,name TEXT NOT NULL,addresses TEXT NOT NULL DEFAULT '[]',order_count INTEGER NOT NULL DEFAULT 0,last_order TEXT,blocked INTEGER NOT NULL DEFAULT 0,block_reason TEXT NOT NULL DEFAULT '',offers_consent INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE orders(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL UNIQUE,token TEXT NOT NULL UNIQUE,request_key TEXT NOT NULL UNIQUE,request_hash TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('delivery','takeaway','dine-in','swiggy','zomato')),number TEXT GENERATED ALWAYS AS ('GC-' || CASE channel WHEN 'delivery' THEN 'D' WHEN 'dine-in' THEN 'DI' WHEN 'swiggy' THEN 'S' WHEN 'zomato' THEN 'Z' ELSE 'T' END || '-' || printf('%06d',seq)) STORED UNIQUE,status TEXT NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,distance_km REAL NOT NULL,table_id TEXT REFERENCES dining_tables(id),guests INTEGER NOT NULL,waiter_id TEXT,rider_id TEXT,subtotal INTEGER NOT NULL,discount INTEGER NOT NULL DEFAULT 0,packaging INTEGER NOT NULL,delivery_fee INTEGER NOT NULL,taxable INTEGER NOT NULL,cgst INTEGER NOT NULL,sgst INTEGER NOT NULL,round_off INTEGER NOT NULL,total INTEGER NOT NULL,tax_mode TEXT NOT NULL,pricing_rules TEXT NOT NULL,payment_mode TEXT NOT NULL,payment_status TEXT NOT NULL DEFAULT 'unpaid',notes TEXT NOT NULL,scheduled_at TEXT,eta_minutes INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,cancel_reason TEXT,cancel_by TEXT,version INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX orders_status_created ON orders(status,created_at);
--> statement-breakpoint
CREATE INDEX orders_phone_status ON orders(phone,status);
--> statement-breakpoint
CREATE INDEX orders_rider ON orders(rider_id,status);
--> statement-breakpoint
CREATE TABLE kots(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,number TEXT GENERATED ALWAYS AS ('KOT-' || printf('%06d',seq)) STORED UNIQUE,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,station TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,printed_at TEXT);
--> statement-breakpoint
CREATE INDEX kots_order ON kots(order_id);
--> statement-breakpoint
CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,item_id TEXT NOT NULL,name TEXT NOT NULL,variant_id TEXT,variant TEXT NOT NULL,modifiers TEXT NOT NULL,category_id TEXT NOT NULL,station TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),unit_price INTEGER NOT NULL,line_total INTEGER NOT NULL,note TEXT NOT NULL,seat TEXT NOT NULL,kot_id TEXT REFERENCES kots(id),status TEXT NOT NULL DEFAULT 'queued',void_reason TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX order_items_order ON order_items(order_id);
--> statement-breakpoint
CREATE TABLE order_timeline(seq INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,status TEXT NOT NULL,at TEXT NOT NULL,actor TEXT NOT NULL,reason TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE INDEX timeline_orders ON order_timeline(order_id,seq);
--> statement-breakpoint
CREATE TABLE payments(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,mode TEXT NOT NULL CHECK(mode IN('cash','upi')),amount INTEGER NOT NULL CHECK(amount>0),utr TEXT NOT NULL DEFAULT '',collected_by TEXT NOT NULL,verified_by TEXT,created_at TEXT NOT NULL,verified_at TEXT,provider TEXT,provider_ref TEXT UNIQUE);
--> statement-breakpoint
CREATE INDEX payments_order ON payments(order_id);
--> statement-breakpoint
CREATE TABLE invoice_sequences(year INTEGER PRIMARY KEY,last_number INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE invoices(order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,year INTEGER NOT NULL,serial INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(year,serial));
--> statement-breakpoint
CREATE TABLE order_feedback(order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),comment TEXT NOT NULL,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE order_mutations(key TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,fingerprint TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE order_guards(value INTEGER CHECK(value=1));
--> statement-breakpoint
CREATE TABLE order_rate(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE rider_duty(rider_id TEXT PRIMARY KEY,on_duty INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE cash_handover(id TEXT PRIMARY KEY,rider_id TEXT NOT NULL,expected INTEGER NOT NULL,actual INTEGER NOT NULL,note TEXT NOT NULL,created_at TEXT NOT NULL,confirmed_at TEXT,confirmed_by TEXT);
