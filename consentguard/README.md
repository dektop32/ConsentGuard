# ConsentGuard

**Consent management for the Digital Personal Data Protection Act, 2023.**

ConsentGuard records what each person agreed to, under which notice version, and when they changed their mind. It shows that record to the person, to compliance officers, and to auditors, and it gives other services a single API to check consent before they process data.

- Four roles: **Admin**, **Compliance Officer**, **Auditor**, and **Data Principal** (user).
- Consent engine with mandatory purposes, idempotent grants, forced re-consent on policy change, expiry with reminders, and withdrawal.
- SHA-256 hash-chained audit trail with verification that reports the first broken entry.
- Versioned policy manager with side-by-side diffs.
- Receipts with QR codes, PDF download, and a public verification page that contains no personal data.
- Data-rights workflow: export (JSON or CSV), access requests, and typed-confirmation erasure.
- Developer hub: hashed API keys, a live consent-check playground, code snippets, and HMAC-signed webhooks with retry and a test event.
- Insights: trends, funnel, purpose performance, policy impact, activity heatmap, and a PDF compliance report.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        U[Data principal<br/>browser or PWA]
        O[Compliance officer<br/>and admin]
        A[Auditor]
        S[Partner service<br/>x-api-key]
    end

    subgraph App[Next.js 14 App Router]
        UI[Pages and components<br/>Tailwind, Framer Motion, Recharts]
        MW[Middleware<br/>security headers, auth gate]
        API[/api/v1 REST<br/>Zod validation, RBAC, rate limits/]
        OAS[/api/openapi.json and /docs/]
    end

    subgraph Core[Domain services]
        CE[Consent engine<br/>rules, grants, withdrawals, re-consent]
        AC[Audit chain<br/>SHA-256, append-only]
        WH[Webhooks<br/>HMAC signing, retry queue]
        RP[Receipts and PDF<br/>pdf-lib, QR]
        AN[Analytics]
    end

    DB[(Prisma<br/>SQLite dev / PostgreSQL prod)]
    HOOK[Customer webhook endpoints]

    U --> UI
    O --> UI
    A --> UI
    S --> API
    UI --> MW --> API
    API --> CE
    API --> AC
    API --> RP
    API --> AN
    CE --> AC
    CE --> WH
    WH --> HOOK
    CE --> DB
    AC --> DB
    RP --> DB
    AN --> DB
    API --> OAS
```

## Quick start

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env        # defaults use SQLite and seed demo data
npx prisma migrate deploy   # or: npm run db:push
npm run dev                 # http://localhost:3000
```

The first request seeds 25 demo principals, five purposes, four policy versions, more than 150 consent events over 60 days, notifications, and a webhook receiver.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build and server |
| `npm run start:prod` | Applies migrations, then starts (used by Docker and Render) |
| `npm test` | Vitest unit tests |
| `npm run typecheck` / `npm run lint` | Type-check and lint |
| `npm run db:reset` | Wipes the local database |
| `docker compose up --build` | App and PostgreSQL |

Deployment instructions for Docker, Render, Vercel, and bare Node.js are in [DEPLOY.md](DEPLOY.md).

## Demo accounts

All accounts share the password **`Demo@1234`**. Each account is also available as a one-click button on the login page.

| Role | Email | Name | What you can do |
| --- | --- | --- | --- |
| Admin | `admin@consentguard.in` | Ananya Iyer | Everything, including erasure, API keys, webhooks, and user roles |
| Compliance officer | `officer@consentguard.in` | Rohan Mehta | Users, purposes, policies, insights |
| Auditor | `auditor@consentguard.in` | Kavya Rao | Audit trail and verification, read-only policies and purposes |
| Data principal | `user@consentguard.in` | Arjun Sharma | Consent centre, receipts, data rights |

## Roles and permissions

| Capability | Admin | Officer | Auditor | User |
| --- | :-: | :-: | :-: | :-: |
| Manage own consents, receipts, data rights | | | | ✓ |
| Read users, purposes, policies, insights | ✓ | ✓ | read-only | |
| Write purposes and policies, publish, force re-consent | ✓ | ✓ | | |
| Read and verify the audit chain | ✓ | | ✓ | |
| Erase a principal, manage API keys and webhooks | ✓ | | | |

Enforced server-side in `src/lib/constants.ts` and `src/lib/auth.ts`. The client only hides navigation.

## API

Base path `/api/v1`. Every response is `{ "data": … }` or `{ "error": { "code", "message", "details" } }`. Lists return `meta` with `page`, `pageSize`, `total`, and `totalPages`. Authenticate with a session cookie, `Authorization: Bearer <jwt>`, or `x-api-key: cg_live_…`.

Interactive reference: `/docs`. Machine-readable: `/api/openapi.json`.

| Method | Path | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/auth/login`, `/auth/refresh`, `/auth/logout` | Session lifecycle | Public |
| GET | `/auth/me` | Current user and session summary | Any |
| GET | `/consents` | The caller's consent state per purpose | User |
| POST | `/consents/grant`, `/consents/withdraw` | Grant or withdraw one purpose (idempotent) | User |
| POST | `/consents/bulk`, `/consents/reconsent` | Bulk update, re-confirm after a policy change | User |
| GET | `/consents/check?subject=&purpose=` | Is processing allowed right now? | API key or admin |
| GET | `/receipts`, `/receipts/{id}` | Consent receipts | User or admin |
| GET | `/receipts/{id}/pdf` | Receipt PDF | Owner or admin |
| GET | `/receipts/verify/{id}` | Public verification, no personal data | Public |
| GET, POST | `/purposes` | List or create purposes | Read: staff. Write: admin or officer |
| PATCH, DELETE | `/purposes/{id}` | Edit, pause, or delete (only if unused) | Admin or officer |
| POST | `/purposes/reorder` | Persist drag-and-drop order | Admin or officer |
| GET, POST | `/policies` | List or create draft policy versions | Staff |
| GET, PATCH | `/policies/{id}` | Read or edit a draft | Staff |
| POST | `/policies/{id}/publish` | Publish, optionally forcing re-consent | Admin or officer |
| GET | `/policies/diff?from=&to=` | Line diff between versions | Staff |
| GET | `/users` | Paged, filterable, sortable list | Admin or officer |
| POST | `/users` | Create a principal, returns a temporary password | Admin or officer |
| GET, PATCH | `/users/{id}` | Details, consent timeline, suspend or reactivate | Admin or officer |
| POST | `/users/bulk` | Bulk suspend, activate, or remind | Admin or officer |
| POST | `/users/{id}/erase` | Erase personal data | Admin |
| GET | `/me/export` | Export own data (JSON or CSV) | User |
| GET, POST | `/me/data-requests` | Access, correction, and erasure requests | User |
| POST | `/me/erase` | Self-erasure with typed confirmation | User |
| GET | `/audit` | Paged audit trail with filters | Admin or auditor |
| GET | `/audit/verify` | Verify the hash chain, returns the first broken entry | Admin or auditor |
| GET | `/analytics/overview`, `/timeseries`, `/by-purpose`, `/funnel`, `/heatmap`, `/policy-impact` | Insights data | Staff |
| GET | `/analytics/report` | 30-day compliance report (PDF) | Staff |
| GET, POST | `/api-keys` | List or create API keys (full key shown once) | Admin |
| DELETE | `/api-keys/{id}` | Revoke a key | Admin |
| GET, POST | `/webhooks` | List or create endpoints (secret shown once) | Admin |
| PATCH, DELETE | `/webhooks/{id}` | Update or delete an endpoint | Admin |
| POST | `/webhooks/{id}/test` | Send a signed test event | Admin |
| GET | `/webhooks/{id}/deliveries` | Delivery history, filterable by status | Admin |
| POST | `/webhooks/deliveries/{id}/retry` | Retry a failed delivery | Admin |
| POST | `/webhooks/deliveries` | Process due retries (for a scheduler) | Admin |
| GET, POST | `/notifications`, `/notifications/read-all` | In-app notifications | Any |
| GET | `/search` | Global search (used by ⌘K) | Staff |
| GET | `/health` (outside `/api/v1`) | Health check for load balancers | Public |

Webhook deliveries are signed with HMAC-SHA256. The header `X-ConsentGuard-Signature` is `t=<unix>,v1=<hex>`, computed over `t + "." + body` with the endpoint secret. Deliveries retry with exponential backoff.

### Example

```bash
curl -s "https://consent.example.in/api/v1/consents/check?subject=arjun.sharma@consentguard.in&purpose=MARKETING" \
  -H "x-api-key: cg_live_…"
# {"data":{"found":true,"allowed":true,"reason":"granted", …}}
```

## DPDP Act 2023 mapping

This table maps product features to the sections of the Act most relevant to consent management. It is an engineering mapping, not legal advice. Have counsel review your notices and processes.

| DPDP Act provision | What it requires | How ConsentGuard addresses it |
| --- | --- | --- |
| §5 Notice | Clear notice of data collected, purpose, and rights, before consent | Plain-language purposes and versioned policy notices, shown before any grant |
| §6(1) Consent | Free, specific, informed, unconditional, unambiguous, with clear affirmative action | Per-purpose opt-in with no pre-ticked optional purposes. Essential purposes are labelled and separated |
| §6(4) Withdrawal | Withdrawal as easy as giving consent, with consequences explained | One-click withdrawal from the consent centre, no further steps. Effect on services is recorded |
| §6(6) Records | Demonstrate that consent was obtained | Consent receipts with hash and policy version, plus a verifiable audit trail |
| §7 Legitimate uses | Processing without consent only in listed cases | Essential purposes are flagged `mandatory`. They are always granted, cannot be withdrawn, and are not affected by policy re-consent |
| §8(3)–(5) Obligations | Accountability, security safeguards, breach handling | Hash-chained audit, RBAC, hashed API keys, rate limiting, account lockout, security headers, and audit entries for admin actions such as publishing, erasure, and key revocation |
| §8(7) Erasure | Erase data when purpose is served or consent withdrawn | Typed-confirmation erasure, plus erasure through the data-rights workflow. Audit entries are kept in pseudonymised form |
| §9 Children | Verifiable parental consent for under-18s | Not yet implemented. Verifiable parental consent and age assurance are on the roadmap |
| §11 Right to access | Summary of data processed and recipients | Data export as JSON or CSV, and a full consent timeline |
| §12 Correction and erasure | Correct inaccurate data, erase when no longer needed | Profile correction and erasure requests, tracked to completion |
| §13 Grievance redressal | A means to raise grievances | Data-request tracker. Grievance officer details can be set in the policy notice |
| §14 Right to nominate | Nominate a person to exercise rights | On the roadmap |

## Security

- Passwords are hashed with bcrypt. Five failed logins lock the account for 15 minutes.
- JWTs are signed with HS256 (`jose`). Access cookies are `HttpOnly` and `SameSite=Lax`.
- API keys are shown once, stored as SHA-256 hashes, and can be revoked.
- Every write validates input with Zod. Responses use a consistent error envelope.
- Rate limits apply to login, consent checks, and API calls.
- Security headers include CSP, HSTS, `X-Content-Type-Options`, and `Referrer-Policy`.
- The audit log is append-only. Each entry stores the previous hash. `GET /audit/verify` recomputes every hash and reports the first mismatch.
- Audit payloads and the public receipt verifier carry no personal data. Audit records use a pseudonymous subject ID.

## Project layout

```
src/
  app/
    (app)/            authenticated pages (dashboard, consent, receipts, policies, purposes, users, audit, insights, developer, data-rights, notifications, settings)
    api/v1/           REST API
    api/health/       health check
    api/openapi.json/ OpenAPI document
    docs/             API reference
    verify/[id]/      public receipt verification
  components/         design system, charts, command palette, app shell
  lib/
    consent-rules.ts  consent state machine and access decisions
    consent-service.ts
    audit-chain.ts    SHA-256 chain and verification
    webhooks.ts       signing, delivery, retry
    receipt-pdf.ts, report-pdf.ts
    client/           browser API client, auth and theme providers
prisma/               SQLite schema and migrations, PostgreSQL schema and migrations
tests/                Vitest suites
scripts/              start script, DB selector, seed and reset
```

## Roadmap

- Parental consent flow and age assurance for §9.
- Nominee management for §14.
- Consent-manager registration and interoperability with the Consent Manager framework.
- Background job runner (BullMQ or a managed queue) in place of request-driven retries.
- SSO (OIDC) for staff accounts and SCIM provisioning.
- Multi-tenant organisations with per-tenant data residency.
- Localised notices beyond English, Hindi, and Kannada.
- Automated DPIA export.

## Licence

Internal project. Add a licence before publishing.
