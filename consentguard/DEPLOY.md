# Deploying ConsentGuard

ConsentGuard is a Next.js 14 app with a Prisma data layer. It runs on SQLite for local work and on PostgreSQL in production. The database is chosen from `DATABASE_URL`:

| `DATABASE_URL` | Schema used | Migrations |
| --- | --- | --- |
| `file:./dev.db` (default) | `prisma/schema.prisma` | `prisma/migrations` |
| `postgresql://…` | `prisma/postgres/schema.prisma` | `prisma/postgres/migrations` |

Every deployment path below applies migrations before the server starts (`scripts/start.mjs`). A failed migration stops the start, so you never serve a half-migrated database.

## Required environment

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | SQLite file or PostgreSQL connection string |
| `JWT_SECRET` | yes in production | 16+ random characters. `openssl rand -base64 32` |
| `APP_URL` | recommended | Public URL. Appears in receipts and webhook payloads |
| `SEED_DEMO_DATA` | optional | `true` (default) seeds demo data into an empty database. Set `false` for real data |
| `FRAME_ANCESTORS` | optional | CSP `frame-ancestors`. Defaults to `'self' https:` |

Rotating `JWT_SECRET` signs every user out. Nothing else is lost.

---

## 1. Docker Compose (app + PostgreSQL), recommended for a single server

```bash
export JWT_SECRET="$(openssl rand -base64 32)"
export POSTGRES_PASSWORD="choose-a-strong-password"
export APP_URL="https://consent.example.in"
docker compose up --build -d
```

- The app listens on port 3000. Put a TLS-terminating reverse proxy (Caddy, nginx, or a cloud load balancer) in front of it.
- The `db` service stores data in the `pgdata` volume. Back it up with `docker compose exec db pg_dump -U consentguard consentguard > backup.sql`.
- Check health: `curl -s localhost:3000/api/health`.

## 2. Docker image alone

```bash
docker build -t consentguard .
docker run -d -p 3000:3000 \
  -e DATABASE_URL="postgresql://user:pass@host:5432/consentguard?schema=public" \
  -e JWT_SECRET="$(openssl rand -base64 32)" \
  -e APP_URL="https://consent.example.in" \
  -e SEED_DEMO_DATA=false \
  consentguard
```

The image runs as a non-root user, has a health check on `/api/health`, and applies PostgreSQL migrations on boot.

## 3. Render (managed, Blueprint)

1. Push this repository to GitHub.
2. In Render choose **New → Blueprint** and select the repository. `render.yaml` creates:
   - a Docker web service `consentguard`, health-checked on `/api/health`, and
   - a managed PostgreSQL database `consentguard-db`, wired to `DATABASE_URL` automatically.
3. Render generates `JWT_SECRET`. Set `APP_URL` to the service URL it gives you (`https://consentguard.onrender.com`), then redeploy.
4. Set `SEED_DEMO_DATA` to `false` once you are done evaluating.

The free Postgres tier expires after 30 days, so use a paid plan for anything that must persist.

## 4. Vercel (serverless)

`vercel.json` sets the build to: select the PostgreSQL schema, run `prisma migrate deploy`, then `next build`.

1. Create a PostgreSQL database. Neon, Supabase, and Vercel Postgres all have free tiers. Vercel's serverless runtime cannot keep a SQLite file.
2. In the Vercel project settings → Environment Variables, add `DATABASE_URL` (the Postgres URL), `JWT_SECRET`, `APP_URL`, and `SEED_DEMO_DATA`.
3. Import the repository. Vercel reads `vercel.json` automatically.
4. The first request seeds demo data into an empty database when `SEED_DEMO_DATA` is `true`.

**Notes**

- Set `DATABASE_URL` for the build as well as the runtime. The build runs the migrations.
- The PDF generation and QR codes run in the Node.js runtime. Do not switch the API routes to the Edge runtime.
- The webhook retry worker is driven by requests. For steady retries, call `POST /api/v1/webhooks/deliveries` on a schedule (Vercel Cron, GitHub Actions, or any cron). Authenticate it as an admin API key.
- The region is set to `bom1` (Mumbai) for data residency. Change it in `vercel.json` if your DPDP risk assessment requires another region.

## 5. Bare Node.js (any VM)

```bash
npm ci
cp .env.example .env   # then edit DATABASE_URL and JWT_SECRET
npm run build
npm run start:prod      # applies migrations, then starts on $PORT (default 3000)
```

Run it under systemd or PM2 and put a reverse proxy in front. Use Node.js 20 or newer.

## 6. Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request to `main`:

1. `npm run typecheck`
2. `npm run lint`
3. `npm test` (Vitest: consent rules, audit chain, RBAC and auth, misc)
4. `npx prisma migrate deploy` against SQLite, then `npm run build`
5. `docker build` of the production image

## Post-deploy checklist

- [ ] `GET /api/health` returns `200`.
- [ ] `JWT_SECRET` is at least 16 random characters and is not the dev default.
- [ ] `SEED_DEMO_DATA` is `false` (or the demo accounts' passwords are changed).
- [ ] TLS is enforced, and `Strict-Transport-Security` is present in the response headers.
- [ ] Database backups run, and a restore has been tested.
- [ ] `GET /api/v1/audit/verify` (as admin or auditor) reports `valid: true`.
- [ ] Webhook endpoints use `https://`.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Start exits with "migration failed" | Check `DATABASE_URL` and that the database is reachable. Run `npx prisma migrate status --schema <schema>` |
| `JWT_SECRET must be set` at boot | Set `JWT_SECRET` (16+ chars) in production |
| Prisma engine errors in Docker | The image installs `openssl`. Use `node:20-bookworm-slim` or later |
| Login locks out | Five failed attempts lock an account for 15 minutes. Wait, or unlock as an admin |
| Build fails on Vercel with schema errors | Make sure `DATABASE_URL` is available at build time |
