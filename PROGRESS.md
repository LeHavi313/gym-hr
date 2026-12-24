# PROGRESS - funny (Funniest Idea entry)

Last updated: 12/24/2026. Current phase: **3 Polish done 12/24/2026** (all six items live). Next: **4 Submission pack**. Hevy integration review in progress since 12/24/2026.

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
- Share image: client-side PNG drawn on a canvas by our own code (no library, decided 12/24/2026), Web Share API with a file, download fallback.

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

## Phase 2 log (12/24/2026)
- Live with Javi's data (471 workouts, kg). He has not sent screenshots or load time yet: ask once in phase 3, don't block on it.
- Code:
  - `src/review/facts.ts`: pure normalize (API to Workout, sorted, junk-safe) and `computeFacts(all, "week"|"month", now)`. Covers attendance, volume, working sets, minutes per set, departments (muscle groups to 7 departments), PRs (heaviest working set, or most reps for rep-only types, vs all history before the period; assisted and cardio skipped), warm-up/failure/drop counts, late/early/weekend sessions, default titles ("Morning Workout"...), week streak, gap before the period, ghosted exercise (5+ sessions, 60+ days unseen).
  - `src/review/review.ts`: `buildReview` turns facts into the document: employee file and job title ladder, overall stamp, KPI table, department ratings, up to 4 manager comments (scored rules, highest first), Employee of the Week/Month, 3 goals. Variety is seeded by `hash(userId|period|periodIndex)`: stable within a period, changes the next one. Status: onboarding (0 workouts), probation (<5), no_show (none in period), active.
  - `src/data.ts`: all workout pages (pageSize 10, pool of 6, cap 300 pages) plus all exercise templates (pageSize 100), progress callback.
  - `src/render.ts` (DOM via textContent only) and `src/main.ts` (Weekly 1:1 / Monthly Review tabs). Styles in `src/style.css`.
- Baselines: week vs previous 28 days / 4; month vs previous 30 days. Ratings by ratio: >=1.15 exceeds, >=0.85 meets, >=0.5 needs, else PIP.
- Weights shown in the user's unit (`/v1/user/info` weight_unit, lbs to "lb"). Funny equivalents (office chairs 15 kg, water jugs 19 kg, photocopiers 100 kg) also convert.
- Tests: 30 pass (`npm run check`), including a seeded random sweep: 400 histories x 2 periods x 2 units, asserting no NaN/undefined/Infinity, at most 4 comments, exactly 3 unique goals, and sentences that end properly. Vitest runs with TZ=UTC.

## Phase 3 log (12/24/2026)
All six items deployed to the live URL as each was finished (Hevy is reviewing the app now).
1. [x] **Shareable PNG** (`src/share.ts`): the card is drawn on a canvas (1080 px wide, 1350-1920 tall): header, employee file, stamp, KPIs, up to 2 comments, award if it fits, footer "gym-hr.lehavi313.workers.dev" + "Independent app, not affiliated with Hevy". Rendered ahead of the tap (iOS only opens the share sheet inside the tap). "Hide my name and photo" shows "[Redacted]" and "?". Avatar: Hevy's CloudFront has no usable CORS, so the Worker serves the user's own photo at `GET /api/avatar` from the URL in their user cookie, only from `*.cloudfront.net` / hevy hosts, image types only, max 2 MB, no edge caching (privacy page updated). Javi tested 12/24/2026 on Android: share works, his photo shows.
2. [x] **Load time**: Javi measured about 2 s for 471 workouts. **Decision 12/24/2026: no IndexedDB cache** (not worth the privacy and invalidation cost). Revisit only if a tester with 2,000+ workouts complains.
3. [x] **Sample review** (`src/sample.ts`): fictional "Pat Sample (fictional)", 16 weeks of synthetic chest-and-arms training through the same engine, dated relative to today. Shown on the landing page ("See a sample review first"), at **`/?sample`** (demo link for judges and the submission form), and on the empty-account onboarding screen. Red "SAMPLE" banner and watermark; no share panel on the sample. Probation footnote: "full ratings start at 5 workouts on file (you have N)".
4. [x] **Comment bank** 47 to about 100 lines: every rule has 2-3 variants; new rules for RPE (high, low, RPE 10 sets), supersets, same routine, exercise variety (high, low), long agendas, Monday and Friday sessions. New facts: `avgRpe`, `rpeMaxSets`, `supersetSessions` (2+ exercises sharing a `superset_id`), `topRoutine` (`routine_id`), weekday counts, `distinctExercises`, `exercisesPerSession`. Test: no 5-word phrase repeated between the summary and the comments in 1,600 random reviews.
5. [x] **Mobile at 375 px**: KPI rows stack (name + rating, then result), smaller stamp and avatar, brand row wraps. Favicon (`public/favicon.svg`, red "HR" stamp, no Hevy logo), `apple-touch-icon.png`, OG/Twitter tags with `public/og.png` (1200x630).
6. [x] **Errors**: `HevyClient` retries 429, 5xx and dropped connections 4 times with backoff (about 1, 2, 4, 8 s; uses Retry-After if Hevy ever sends one). Notices for offline / rate limited / other, with "Try again" that also fires on the `online` event. A failed `/api/session` (offline) no longer shows the signed-out page.
- Tests: 48 pass (`npm run check`): Worker 19 (incl. avatar allowlist), review 18, card layout 6 (300 random accounts x 2 periods x 2 units, all text inside the card and above the footer), sample 1, client retries 4.
- Visual checks without Javi's phone: headless Chrome. Card: `npx vite`, then `/dev/card.html?seed=17&period=week&anon=1`. Page at a true 375 px: Chrome's headless window cannot be narrower than about 500 px, so load the page inside a 375 px iframe (harness in `README.md`). Javi can also use Chrome DevTools device mode (Cmd+Opt+I, Cmd+Shift+M, iPhone SE).
- Not done, still wanted before 01/09/2027: Javi + about 4 friends test on their own accounts (TODO-JAVI step 7).

## Next: phase 4 (Submission pack), in this order
1. README for judges: what it is, how to try it (connect, or `/?sample`), privacy summary, tech, the "no AI" note.
2. Privacy note re-read against the final feature set.
3. Testing instructions for judges with an empty account (point at `/?sample` and the onboarding screen).
4. 3 screenshots: Weekly 1:1 on mobile, the share PNG, the sample/onboarding state (headless Chrome, sample data, no personal data).
5. SUBMISSION.md with every form answer. Check the app name "Gym HR" for trademarks first (open question).

## Open questions
- Final app name (working name "Gym HR"; check it is not someone's trademark before phase 4).
- Is there a token revoke endpoint for "Disconnect"? None in openapi.json (12/23/2026). Plan: clear the cookie and local data, and tell users how to remove the app in Hevy.
- Refresh token lifetime: not documented.
