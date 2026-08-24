# URL Shortener with Analytics

A production-style URL shortener built to demonstrate core backend systems concepts: collision-free ID generation, caching strategy, rate limiting, and async write patterns — not just CRUD.

**Live demo:** https://url-shortener-vert-omega.vercel.app
**Backend API:** https://url-shortener-8kac.onrender.com
*(Backend is on Render's free tier — the first request after inactivity may take up to 50s to respond while the instance wakes up.)*

## What it does

- Sign up / log in (Supabase Auth)
- Paste a long URL, get a short link back instantly
- Short links redirect to the original URL and log click analytics in the background

## Tech stack

- **Frontend:** React (Vite) + Tailwind CSS, deployed on Vercel
- **Backend:** Node.js + Express, deployed on Render
- **Database:** PostgreSQL (Supabase)
- **Cache:** Redis (Upstash)
- **Auth:** Supabase Auth

## Design decisions

**1. Collision-free short codes via Base62 encoding**
Instead of generating a random string and checking for collisions (which gets slower as the table grows), each URL gets Postgres's auto-incrementing `id`, which is then encoded into Base62 (`0-9a-zA-Z`). Since every `id` is already unique, every short code is guaranteed unique too — no collision checks, no retries.

**2. Redis caching with a cache-aside pattern**
On redirect, the server checks Redis first. On a cache hit, it redirects immediately without touching Postgres. On a miss, it queries Postgres, redirects the user, and then writes the result into Redis (with a 24h TTL) so the next request for that link is fast. This keeps read latency low on hot links without adding write complexity — the cache is only ever populated lazily, on demand.

**3. Rate limiting with Redis**
A fixed-window counter (`INCR` + `EXPIRE` on a per-IP key) limits requests to `/api/*` to 100 per 10-minute window. This is a simpler, cheaper-to-reason-about cousin of a token bucket — its known tradeoff is that a burst right at a window boundary can let through close to 2x the limit in a short span, which a sliding-window log would avoid at the cost of more complexity. The limiter fails **open**: if Redis itself is unreachable, requests are allowed through rather than blocking all traffic.

**4. Non-blocking click analytics**
Click events (IP, referrer, timestamp) are logged asynchronously via `setImmediate()` after the redirect response is already sent. The user's redirect is never delayed by an analytics write.

## Known limitations

- Rate limiting is per-IP and fixed-window, not distributed across multiple server instances (fine for a single Render instance, would need a shared strategy at scale).
- Free-tier hosting means the backend spins down after inactivity (Render) and the DB/cache are on shared free instances (Supabase, Upstash) — not representative of production capacity, but sufficient to demonstrate the architecture.
- Click analytics currently store IP and referrer only; device/browser parsing (via `ua-parser-js`) is wired into the dependency list but not yet surfaced in a dashboard UI.

## Local setup

\`\`\`bash
# Backend
cd backend
npm install
# add .env with DATABASE_URL, REDIS_URL
npm start

# Frontend
cd frontend
npm install
# add .env with VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_API_URL
npm run dev
\`\`\`