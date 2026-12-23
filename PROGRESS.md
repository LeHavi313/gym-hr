# PROGRESS - funny (Funniest Idea entry)

Last updated: 12/23/2026. Current phase: **1 Skeleton done 12/24/2026** (live login verified with Javi's account). Integration review submitted 12/24/2026 ("In review"). Next: **2 Core feature**. Javi chose to stay on Opus for phase 1 (12/23/2026).

## Concept: Gym HR (working name)
Your body's HR department, a companion app for Hevy. It turns your real Hevy training into a deadpan corporate **performance review**, written in templates and plain code, with no AI.

Why it can win Funniest Idea: no public entry uses the office format (survey on 12/23/2026 found roast, court, missing-person, stock market, receipt, bingo, boss fight, Wrapped and archetype cards). Every joke is tied to a real number from the user's data, and the humor works for anyone with a desk job.

Why people keep using it: a new **Weekly 1:1** every week and a **Monthly Review** that compares against your own previous period, plus an "Employee of the Week" award for your best lift.

Why people share it: the review is a fake HR document, exported as a PNG through the phone share sheet.

### Smallest version that wins (phase 2 scope)
One review page with a period switch: **Weekly 1:1** (last 7 days vs. your 4-week average) and **Monthly Review** (last 30 days vs. the previous 30).
1. Employee file: Hevy username and photo, job title from data ("Intern" under 5 workouts, "Senior Bench Associate" and so on), tenure since the first workout, department = most-trained muscle group.
2. Overall rating stamp: Exceeds expectations / Meets / Needs improvement / Performance Improvement Plan.
3. KPI table: Attendance (sessions), Output (volume in the user's unit), Time management (duration, minutes per set, i.e. "breaks"), Deliverables (PRs), Cross-functional collaboration (muscle balance, leg share).
4. Department ratings per muscle group (from exercise templates' `primary_muscle_group`).
5. Three manager comments chosen by data triggers from a template bank (target: 80+ lines).
6. Goals for next period, generated from the data.
7. Footer: HR stamp, "Generated from your Hevy data", "Independent companion app, not affiliated with or endorsed by Hevy".

States judges will hit: no workouts = "New hire onboarding packet" plus a clearly labeled **sample review** (fictional employee); 1-4 workouts = "Probation review"; kg and lb from `/v1/user/info`; cardio-only, bodyweight-only and duration-only sets must not break any KPI.

Not in scope unless time remains: webhook auto-refresh, yearly review, LLM text, sharing between users (Hevy terms need approval for that).

## Stack (decided 12/23/2026)
- Host: **Cloudflare Workers** free plan, one Worker serving the static assets plus `/callback` and `/api/refresh` for the token exchange. Secret in Cloudflare env vars (`HEVY_CLIENT_SECRET`), client ID as a plain var.
- Front end: Vite + TypeScript, no framework. The browser calls api.hevyapp.com directly (CORS allows any origin, so each user gets their own IP rate limit).
- Tokens (plan, confirm in phase 1): refresh token in an HttpOnly Secure cookie set by the Worker, access token in memory only. No database and no training data stored server side.
- Tests: Vitest on the review engine (pure functions: workouts to facts to text), run on fixtures plus synthetic edge cases (0, 1, 3 workouts, lbs, cardio-only, duration-only sets, custom exercises).
- No LLM (decided 12/23/2026): zero cost, no Hevy AI approval, nothing extra to disclose.
- Share image: client-side PNG plus the Web Share API, with a download fallback. Library chosen in phase 2.

## OAuth scopes (minimum)
| Scope | Why |
|---|---|
| `read-workout` | workouts, count, exercise history: all KPIs |
| `read-exercise` | `primary_muscle_group` per template, for department ratings (checked in openapi.json 12/23/2026) |
| `read-profile` | `weight_unit` from `/v1/user/info`, so kg/lb is correct without asking |

Not requested: routines, body measurements (health data), every modify scope. The app writes nothing to Hevy.

Hevy OAuth app: created 12/23/2026 in Javi's Hevy account `javigimenezz`, name "Gym HR (companion for Hevy)", status Development (10-account limit). Client ID (not secret): `bf7c5ce7a0aa652730b885e707a2ee58`. The first secret appeared in a chat screenshot, so it is being rotated; rotated 12/23/2026 and written from the clipboard into `.dev.vars` (never shown). Redirect URIs and the three scopes checked against a portal screenshot 12/23/2026.

Redirect URIs: `https://gym-hr.lehavi313.workers.dev/callback` and `http://localhost:8787/callback` (wrangler dev).

## Accounts and identity
- Personal accounts only: never Javi's work GitHub account or work email (specifics in Claude's local memory; this repo is public) (12/23/2026). The repo uses `jgimenezvidal@gmail.com` (set in this repo's local git config only) and will be pushed to GitHub **LeHavi313**. Pushes are pinned by a repo-local credential helper that uses `gh auth token --user LeHavi313` (12/23/2026).
- Cloudflare: personal account, workers.dev name `lehavi313`, so the app is at `https://gym-hr.lehavi313.workers.dev`. Wrangler is already logged in (shared setup from the rest-games terminal): do not log in again, and never run `wrangler pages project create`.
- Hevy OAuth app in Javi's own Hevy developer account (needs Hevy Pro).

## Milestones (backwards from the deadline 01/16/2027 23:59 PST = 01/17/2027 08:59 Madrid)
| By | Milestone |
|---|---|
| 12/23/2026 | Phase 0: concept, stack, scopes, TODO-JAVI (done) |
| 12/28/2026 | Phase 1: OAuth login end to end on the live workers.dev URL with Javi's account; privacy page live; **apply for integration review** (Hevy says 5-7 days) |
| 01/04/2027 | Phase 2: review engine plus Weekly 1:1 and Monthly Review on real data, tests green |
| 01/09/2027 | Phase 3: empty and probation states, sample review, mobile layout, PNG share; Javi plus about 4 friends test |
| 01/12/2027 | Phase 4: README, privacy note, testing instructions, 3 screenshots, SUBMISSION.md |
| 01/14/2027 | Phase 5: fresh-subagent judge review with an empty account, fixes |
| 01/15/2027 | Javi submits the Typeform (one day of buffer) |
| 01/16/2027 23:59 PST | Hard deadline |
| until 01/19/2027 | Promotion for Community Choice (connected accounts) |

## Done
- [x] Survey of public entries (12/23/2026), summarized above.
- [x] Decisions: concept HR performance review, Cloudflare Workers, no LLM, personal email for git (12/23/2026).
- [x] `git init`, local git identity, `.gitignore` covering `.env` and `.dev.vars` before any commit. Nothing committed yet.
- [x] Portal fields checked against the developers.hevy.com JS bundle (create form: Application name max 50, Redirect URIs, Scopes, Public logo URL, Webhook URL, terms checkbox; the review form needs a demo URL, so apply after phase 1).

## Phase 1 log (12/23/2026)
- Repo: https://github.com/LeHavi313/gym-hr, **public since 12/24/2026** (Javi's choice, so the privacy contact can be its issues page; his email stays off the site). First commit 1a250bc.
- Live: https://gym-hr.lehavi313.workers.dev, with `HEVY_CLIENT_SECRET` uploaded from `.dev.vars` by `wrangler secret put`.
- Worker routes: `/login` (state in an HttpOnly cookie, redirect to Hevy), `/callback` (state check, code exchange, cookies), `POST /api/session` (returns the access token, refreshes when expired or forced), `POST /api/logout`. Cookies: `__Host-ghr_{state,at,rt,user}`, HttpOnly, Secure, SameSite=Lax. `profile_pic` and `username` only come with the code exchange, so they are kept in the `user` cookie.
- The front end serializes refreshes across tabs with `navigator.locks` (refresh tokens are single-use).
- Gotcha: workerd treats every export of the entry module as an entrypoint, so helpers live in `worker/lib.ts`.
- npm 11 blocks install scripts: approved `workerd` and `esbuild` only (in `allowScripts` in package.json).
- Tests: 16 Vitest checks on the Worker (login, callback state and errors, session refresh and rotation, logout). `npm run check`.
- Local and live smoke tests pass (pages, /login redirect, signed-out 401, forged callback rejected).
- [x] Javi logged in on the live URL 12/24/2026: @javigimenezz, avatar, 471 workouts, kg. Worker logs clean (0 errors). His account is a good heavy-data test case; judges' empty accounts are the other extreme.
- [x] Integration review applied 12/24/2026, status "In review", 1 of 10 accounts connected. Hevy says they test every app themselves within 5-7 days: **ship the phase 2 review to the live URL as early as possible** so reviewers see the real feature, not the stub.

## Next
1. Javi's phase-1 steps are all done (12/23/2026). Only TODO-JAVI step 5 (apply for review) remains, after the first deploy. Claude pushes the secret to Cloudflare itself from `.dev.vars`.
2. Phase 2: review engine (pure functions plus Vitest) on real data, Weekly 1:1 and Monthly Review, deployed early because Hevy reviewers test the live app. Save one real-shaped exercise_templates sample to ../fixtures if needed (synthetic, no personal data).

## Open questions
- Final app name (working name "Gym HR"; check it is not someone's trademark before phase 4).
- Is there a token revoke endpoint for "Disconnect"? None in openapi.json (12/23/2026). Plan: clear the cookie and local data, and tell users how to remove the app in Hevy.
- Refresh token lifetime: not documented.
