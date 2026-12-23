# Gym HR

Your body's HR department. Gym HR turns your real Hevy training into a deadpan corporate performance review.

Gym HR is an independent companion app for Hevy. It is not made, sponsored or endorsed by Hevy.

Live: https://gym-hr.lehavi313.workers.dev

## How it works
- Static front end (Vite + TypeScript) served by one Cloudflare Worker.
- The Worker only does the Hevy OAuth token exchange (`/login`, `/callback`, `/api/session`, `/api/logout`). Tokens are kept in HttpOnly cookies. There is no database.
- The browser calls `api.hevyapp.com` directly with the user's token, so workouts never touch our server.
- Scopes: `read-workout`, `read-exercise`, `read-profile`. Read-only.

## Run it
Needs Node 20+ and a Hevy OAuth app whose redirect URIs include `http://localhost:8787/callback`.

```sh
npm install
echo "HEVY_CLIENT_SECRET=your-secret" > .dev.vars   # gitignored
npm run dev          # build, then serve on http://localhost:8787
npm run check        # typecheck + tests
```

The client ID is set in `wrangler.jsonc` (`HEVY_CLIENT_ID`).

## Deploy (Cloudflare Workers, free plan)
```sh
npm run deploy                                   # checks, build, wrangler deploy
grep '^HEVY_CLIENT_SECRET=' .dev.vars | cut -d= -f2- | npx wrangler secret put HEVY_CLIENT_SECRET   # once, or after rotating
```

## Privacy
See [privacy.html](privacy.html), served at `/privacy`.
