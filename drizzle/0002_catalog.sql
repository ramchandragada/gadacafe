CREATE TABLE stores(id TEXT PRIMARY KEY,name TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE settings(store_id TEXT PRIMARY KEY REFERENCES stores(id),data TEXT NOT NULL CHECK(json_valid(data)),revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0));
--> statement-breakpoint
CREATE TABLE categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,station TEXT NOT NULL,sort_order INTEGER NOT NULL,visible INTEGER NOT NULL CHECK(visible IN(0,1)),image TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE items(id TEXT PRIMARY KEY,category_id TEXT NOT NULL REFERENCES categories(id),name TEXT NOT NULL,description TEXT NOT NULL,image TEXT NOT NULL,diet TEXT NOT NULL CHECK(diet IN('Veg','Egg','Non-veg')),base_price INTEGER NOT NULL CHECK(base_price>=0),active INTEGER NOT NULL CHECK(active IN(0,1)),available_now INTEGER NOT NULL CHECK(available_now IN(0,1)),sort_order INTEGER NOT NULL,tags TEXT NOT NULL CHECK(json_valid(tags)));
--> statement-breakpoint
CREATE INDEX items_category_sort ON items(category_id,sort_order);
--> statement-breakpoint
CREATE TABLE item_variants(id TEXT PRIMARY KEY,item_id TEXT NOT NULL REFERENCES items(id),label TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),sort_order INTEGER NOT NULL,UNIQUE(item_id,label));
--> statement-breakpoint
CREATE TABLE modifier_groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,min_selections INTEGER NOT NULL,max_selections INTEGER NOT NULL CHECK(max_selections>=min_selections));
--> statement-breakpoint
CREATE TABLE modifiers(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES modifier_groups(id),label TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),sort_order INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE category_modifier_groups(category_id TEXT NOT NULL REFERENCES categories(id),group_id TEXT NOT NULL REFERENCES modifier_groups(id),PRIMARY KEY(category_id,group_id));
--> statement-breakpoint
CREATE TABLE item_modifier_groups(item_id TEXT NOT NULL REFERENCES items(id),group_id TEXT NOT NULL REFERENCES modifier_groups(id),PRIMARY KEY(item_id,group_id));
--> statement-breakpoint
CREATE TABLE catalog_images(id TEXT PRIMARY KEY,data BLOB NOT NULL);
