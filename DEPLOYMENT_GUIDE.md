# PowerGuard AI — Production Deployment Guide

Active production stack across **Netlify** (Next.js frontend), **Railway** (Express + TypeScript API), **Hugging Face Spaces** (FastAPI AI microservice), and **Supabase** (`egvgaohplvjrldfkhlkq` for Auth, PostgreSQL, Realtime, and Edge Functions).

> [!NOTE]
> **Legacy Platforms Deprecated**: Render (`render.yaml`) and Vercel (`vercel.json`, `apps/web/vercel.json`, `DEPLOYMENT.md`, `docs/DEPLOYMENT_VERCEL.md`) are kept as deprecated/legacy references only. Do not create new deployments on Render or Vercel.

---

## 1. Platform Settings Matrix

| Service | Platform | Root / Base Directory | Build Command | Start Command | Port | Healthcheck Path |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Next.js Frontend** | **Netlify** | `apps/web` *(via root `netlify.toml`)* | `npm ci && npm run build` | Managed by `@netlify/plugin-nextjs` | Netlify edge/runtime | `/api/health` |
| **Express + TS API** | **Railway** | `apps/server` *(via `apps/server/railway.toml`)* | `npm ci --include=dev && npx prisma generate && npm run build` | `node dist/index.js` | `PORT` (injected by Railway, fallback `3000`, bound on `0.0.0.0`) | `/health` *(and `/api/health`)* |
| **FastAPI AI Engine** | **Hugging Face Spaces** | `apps/ai` *(Docker SDK)* | Docker build via `apps/ai/Dockerfile` (`python:3.12-slim`, UID `1000`, `requirements-serving.txt`) | `uvicorn app.main:app --host 0.0.0.0 --port 7860` | `7860` (`app_port: 7860`) | `/health` |
| **DB / Auth / Realtime / Edge** | **Supabase (`egvgaohplvjrldfkhlkq`)** | `supabase/` | `supabase functions deploy ingest-telemetry` | Managed by Supabase | Managed (`443` / `5432`) | `/functions/v1/ingest-telemetry` |

> **Hugging Face Spaces Monorepo Tip**: If connecting this monorepo to a Hugging Face Docker Space that expects `Dockerfile` and `README.md` at repository root, split and push `apps/ai`:
> ```bash
> git subtree split --prefix=apps/ai -b hf-ai-space
> git push <hf-space-remote> hf-ai-space:main
> ```
> Or ensure your Space root contains `apps/ai/README.md` YAML front-matter (`sdk: docker`, `app_port: 7860`), `apps/ai/Dockerfile`, `apps/ai/requirements-serving.txt`, `apps/ai/app/`, and `apps/ai/trained_models/`.

---

## 2. Environment Variables & URL Cross-Linking

Configure every variable below in each platform's dashboard **before triggering final deploys**. Never commit `.env` or `.env.local` files or expose server secrets under `NEXT_PUBLIC_*`.

### URL Cross-Link Flow
1. **Hugging Face Space URL** (`https://<hf-user>-<space-name>.hf.space`)
   -> Set as `AI_SERVICE_URL` on **Railway** and **Netlify**.
2. **Railway API URL** (`https://<powerguard-server>.up.railway.app`)
   -> Set as `BACKEND_URL`, `NEXT_PUBLIC_WS_URL`, and `PUBLIC_SERVER_URL` on **Netlify** / **Railway**.
   *(Browser requests to `/api/*` go same-origin through Netlify `apps/web/next.config.ts` rewrites to Railway `BACKEND_URL` unless matched by Next.js App Router routes; Socket.IO connects directly to `NEXT_PUBLIC_WS_URL` using `/api/auth/socket-token`.)*
3. **Netlify Site URL** (`https://<your-site>.netlify.app`)
   -> Set as `NEXT_PUBLIC_APP_URL` and `ALLOWED_REDIRECT_HOSTS` on **Netlify**, add to `CORS_ORIGIN` on **Railway** (and optionally `CORS_ORIGINS` on **HF Space**), and add to **Supabase Auth -> URL Configuration -> Site URL & Redirect URLs**.

### A. Hugging Face Spaces (`apps/ai`)
| Variable | Type | Required | Value / Notes |
| :--- | :--- | :--- | :--- |
| `PORT` | Plain | Yes (Space injects `7860`) | `7860` |
| `CORS_ORIGINS` | Plain | Recommended | Comma-separated origins: `https://<powerguard-server>.up.railway.app,https://<your-site>.netlify.app` |

### B. Railway (`apps/server`)
| Variable | Type | Required | Value / Notes |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Plain | Yes | `production` |
| `PORT` | Managed | Auto-injected | Railway injects `PORT` (app defaults to `Number(process.env.PORT) \|\| 3000` on `0.0.0.0`) |
| `DATABASE_URL` | Secret | Yes | Supabase PostgreSQL **Session Pooler** URI with `?schema=app` so Prisma tables stay isolated from `public.*` |
| `JWT_SECRET` | Secret | Yes | Strong 32+ char random string |
| `JWT_REFRESH_SECRET` | Secret | Yes | Distinct strong 32+ char random string |
| `CSRF_SECRET` | Secret | Yes | Distinct strong 32+ char random string |
| `JWT_EXPIRES_IN` | Plain | Optional | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Plain | Optional | `7d` |
| `CORS_ORIGIN` | Plain | Yes | `https://<your-site>.netlify.app` (comma-separated if multiple domains) |
| `COOKIE_DOMAIN` | Plain | Leave empty | Leave unset when Netlify rewrites `/api/*` to Railway |
| `SUPABASE_URL` | Plain | Yes | `https://egvgaohplvjrldfkhlkq.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Plain | Yes | Project `egvgaohplvjrldfkhlkq` publishable key |
| `SUPABASE_JWKS_URL` | Plain | Yes | `https://egvgaohplvjrldfkhlkq.supabase.co/auth/v1/.well-known/jwks.json` |
| `AI_SERVICE_URL` | Plain | Recommended | `https://<hf-user>-<space-name>.hf.space` |
| `IOT_DEVICE_API_KEY` | Secret | Recommended | Strong generated device API key for Express `/api/ingest` |
| `ENABLE_MQTT` | Plain | Optional | `false` (unless a TLS MQTT broker `MQTT_BROKER_URL` is configured) |
| `ENABLE_LEGACY_SCHEDULER` | Plain | Optional | `false` (keeps production startup non-blocking) |

### C. Netlify (`apps/web`)
| Variable | Scope | Required | Value / Notes |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_NAME` | Browser | Yes | `PowerGuard AI` |
| `NEXT_PUBLIC_APP_URL` | Browser | Yes | `https://<your-site>.netlify.app` |
| `NEXT_PUBLIC_API_URL` | Browser | Yes | `/api` |
| `BACKEND_URL` | Server runtime | Yes | `https://<powerguard-server>.up.railway.app` |
| `NEXT_PUBLIC_WS_URL` | Browser | Yes | `https://<powerguard-server>.up.railway.app` |
| `AI_SERVICE_URL` | Server runtime | Recommended | `https://<hf-user>-<space-name>.hf.space` |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser | Yes | `https://egvgaohplvjrldfkhlkq.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser | Yes | Project `egvgaohplvjrldfkhlkq` publishable key |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser | Optional | Anon/publishable key alias supported by `src/lib/supabase/config.ts` |
| `ALLOWED_REDIRECT_HOSTS` | Server runtime | Recommended | `<your-site>.netlify.app` |
| `IOT_DEVICE_API_KEY` | Server runtime | Recommended | Matches Express / hardware `x-api-key` for `/api/ingest` |
| `NEXT_PUBLIC_FIREBASE_*` / `FIREBASE_*` | Legacy optional | Only if Firebase Auth/Firestore enabled | Do NOT hardcode keys in source; keep server Admin credentials strictly server-side |

> [!IMPORTANT]
> **Production Bypass Flags**: Leave `ALLOW_LOCAL_INGEST_BYPASS`, `ENABLE_DEMO_SIMULATOR`, and `NEXT_PUBLIC_ENABLE_DEMO_AUTH` unset (or `false`) in Netlify/Railway production environments. Set them only inside `apps/web/.env.local` for local ESP32 / simulator testing.

---

## 3. Preserved Supabase Architecture & Legacy Firebase Overlap

### Preserved Supabase Setup (`egvgaohplvjrldfkhlkq`)
- Existing SQL migrations (`supabase/migrations/*`) and Edge Function (`supabase/functions/ingest-telemetry/index.ts`) are preserved untouched.
- Tables `public.devices`, `public.power_logs`, and `public.alerts` keep strict `auth.uid()` RLS policies (`supabase_realtime` enabled on `alerts` and `power_logs`), along with SHA-256 `x-device-token` verification, automatic `OVERLOAD` alerts in `ingest-telemetry`, and the remote `check_offline_devices()` `pg_cron` job.
- Prisma (`apps/server/prisma/schema.prisma`) targets `?schema=app` so application tables never collide with `public.*`.
- **Supabase Dashboard Auth Action Required**: Under **Authentication -> URL Configuration**, set **Site URL** to `https://<your-site>.netlify.app` and add `https://<your-site>.netlify.app/supabase-auth/callback` (plus `http://localhost:3000/supabase-auth/callback` for local dev) under **Redirect URLs**.

### Firebase vs. Supabase Architecture Overlap
- **Supabase** powers `/iot-monitor*` (`src/lib/supabase/*`, `src/app/supabase-auth/callback/route.ts`), Edge telemetry ingestion (`ingest-telemetry`), and TNPDCL billing sync (`/consumer/billing`, `/admin/billing`).
- **Firebase** (`apps/web/src/lib/firebase.ts`, `firebase-admin.ts`, `firestore-service.ts`, `apps/flutter/lib/firebase_options.dart`) remains wired as a legacy auth/Firestore store for `/consumer`, `/utility`, `/admin` demo fallback pipelines. Both are preserved intentionally; configure Firebase env vars on Netlify only if actively using Firebase login flows alongside Supabase.

---

## 4. Verification & Smoke Tests

Run these checks once all three services are deployed:

### Health Endpoints
```bash
# 1. Hugging Face Space (FastAPI)
curl -fsS https://<hf-user>-<space-name>.hf.space/health

# 2. Railway (Express API — both /health and /api/health)
curl -fsS https://<powerguard-server>.up.railway.app/health
curl -fsS https://<powerguard-server>.up.railway.app/api/health

# 3. Netlify (Next.js frontend runtime & ML status)
curl -fsS https://<your-site>.netlify.app/api/health
```

### Safe Telemetry Ingestion Smoke Tests
Never pass real production tokens into shared logs. Store the test token in a shell variable first:

1. **Supabase `ingest-telemetry` Edge Function (`x-device-token` SHA-256 flow)**:
   ```bash
   export PG_DEVICE_TOKEN="<one-time-token-from-/iot-monitor>"
   curl -fsS -X POST "https://egvgaohplvjrldfkhlkq.supabase.co/functions/v1/ingest-telemetry" \
     -H "Content-Type: application/json" \
     -H "x-device-token: ${PG_DEVICE_TOKEN}" \
     -d '{"voltage": 230.2, "current_amps": 4.5, "power_watts": 1035.9}'
   ```

2. **Netlify / Express `/api/ingest` Pipeline (`x-api-key` flow)**:
   ```bash
   export PG_IOT_API_KEY="<value-matching-IOT_DEVICE_API_KEY>"
   curl -fsS -X POST "https://<your-site>.netlify.app/api/ingest" \
     -H "Content-Type: application/json" \
     -H "x-api-key: ${PG_IOT_API_KEY}" \
     -d '{"meterId":"MTR-SMOKE-01","voltage":230.5,"current":5.2,"power":1198.6,"powerFactor":0.95,"frequency":50.0,"isSimulated":true,"dataSource":"SIMULATOR_NORMAL"}'
   ```
