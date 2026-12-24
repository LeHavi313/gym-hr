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

Demo without an account: `/?sample` shows a review of a fictional employee.

### Visual checks (dev only, not deployed)
```sh
npx vite                                   # then open:
# http://localhost:5173/dev/card.html?seed=17&period=week&unit=kg&anon=0   share PNG from synthetic data (seed=0: empty account)
```
Headless Chrome cannot make a window narrower than about 500 px. To see a page at a true 375 px, load it in an iframe:
```sh
mkdir -p /tmp/ghr-harness && echo '<iframe style="border:0;width:375px;height:4200px" src="http://localhost:8787/?sample"></iframe>' > /tmp/ghr-harness/m.html
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --window-size=600,4200 \
  --virtual-time-budget=6000 --screenshot=/tmp/m.png file:///tmp/ghr-harness/m.html
```
`public/og.png` and `public/apple-touch-icon.png` are screenshots of `dev/og.html` and `dev/icon.html` (1200x630 and 180x180).

## Deploy (Cloudflare Workers, free plan)
```sh
npm run deploy                                   # checks, build, wrangler deploy
grep '^HEVY_CLIENT_SECRET=' .dev.vars | cut -d= -f2- | npx wrangler secret put HEVY_CLIENT_SECRET   # once, or after rotating
```

## Privacy
See [privacy.html](privacy.html), served at `/privacy`.
