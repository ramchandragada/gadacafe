# GADA Cafe architecture
The existing site uses a Cloudflare Worker on Sites, D1 through the DB binding, and esbuild to bundle HTML renderers and static files. The menu is server-rendered from lib/menu.json. The booking API stores both table reservations and takeaway requests in gada_bookings and authenticates CafeMitra using hashed passcodes and database-backed sessions. Public customer pages and the legacy booking API remain available during the pilot.

The operations pilot uses a separate Sites project and database. New operational data uses additive migrations. Production booking data stays in the original project. Build with npm ci and npm run build. Sites deployment packages dist/server/index.js, the hosting manifest and the Drizzle migrations, saves a Git revision and publishes that revision. Publishing a GitHub branch alone does not deploy it.

Use strict TypeScript for new operations modules and reuse the existing Worker handler. Prove transactionality, authorization and recovery on the pilot before production cutover. Keep public delivery disabled until staff have validated the settings, payment arrangements and fulfilment process.
