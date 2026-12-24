# TODO-JAVI - funny (Gym HR)

Only the steps Claude cannot do. Do them in order. Remaining time is about 8 minutes. Everything here is free.
Never paste the **client secret** into the chat. Paste it only where step 4 says.

## 1. Personal GitHub account: DONE 12/23/2026
`LeHavi313` (jgimenezvidal@gmail.com) is active in gh, and this repo's pushes are pinned to it.

## 2. Cloudflare account: DONE 12/23/2026
Wrangler is logged in to the personal account. workers.dev name: `lehavi313`. App URL: `https://gym-hr.lehavi313.workers.dev`.

## 3. Hevy OAuth app: DONE 12/23/2026, both redirect URIs and the three scopes checked from a screenshot

<details><summary>Original steps</summary>

1. Open https://developers.hevy.com/apps and log in with **your own** Hevy account.
2. Click **Create an app**. Fill in the form **Create an OAuth app**:
   - **Application name**: `Gym HR (companion for Hevy)`
   - **Redirect URIs**: put the first value in the first box, then click the add button for the second:
     - `https://gym-hr.lehavi313.workers.dev/callback`
     - `http://localhost:8787/callback`
   - **Scopes**: tick exactly these three and nothing else:
     - **Read workouts and exercise history** (`read-workout`)
     - **Read exercises and pinned notes** (`read-exercise`)
     - **Read the profile** (`read-profile`)
   - **Public logo URL**: leave empty (Claude adds it later).
   - **Webhook URL**: leave empty.
   - Tick **I agree to the Hevy API Developer Terms**.
3. Click **Create app**.
4. The next screen shows **Client ID** and **Client secret**. The secret is shown **only once**: click **Copy** next to it and go straight to step 4 below before closing the page. If you lose it, use **Rotate client secret** on the app page to get a new one.

</details>

## 4. Where the client ID and secret go
Local copy DONE 12/23/2026: the secret was rotated and written from the clipboard into `.dev.vars` (43 chars, mode 600, gitignored). The client ID is in PROGRESS.md. Remaining: Claude sends the secret to Cloudflare from `.dev.vars` after the first deploy (`wrangler secret put`), so the dashboard steps below are only a fallback.
 (about 3 min)
- **Client ID**: this one is not secret. Paste it to Claude in the chat. It goes in `wrangler.toml` in the repo.
- **Client secret**, local copy for testing:
  1. In Finder, open `Side-Hustles/04-hevy-labs/funny/`.
  2. Create a plain text file named exactly `.dev.vars` (TextEdit: Format > Make Plain Text, and save without a `.txt` ending).
  3. Put this single line in it and save:
     `HEVY_CLIENT_SECRET=paste-the-secret-here`
  4. The file is already in `.gitignore`, so it is never committed. Claude will not open it.
- **Client secret**, production copy (do this when Claude says the first deploy is done in phase 1):
  1. Open https://dash.cloudflare.com, then **Workers & Pages** and the **gym-hr** worker.
  2. Open **Settings**, then **Variables and Secrets**, then **Add**.
  3. Type: **Secret**. Variable name: `HEVY_CLIENT_SECRET`. Value: the secret. Click **Deploy** (or **Save**).
  4. Tell Claude it is done.
- Optionally also save the secret in your password manager.

## 5. Apply for integration review: DONE 12/24/2026 (status "In review")

<details><summary>Answers used</summary>

Removes the 10-account limit. Hevy says it takes 5-7 days.
1. Open https://developers.hevy.com/apps, click **Gym HR (companion for Hevy)**, then **Apply for review to remove the limits**.
2. Fill in the fields, copying each value:
   - **Your name**: `Javier Gimenez`
   - **Your email**: `jgimenezvidal@gmail.com`
   - **Describe your application in two short sentences**:
     `Gym HR turns your real Hevy training into a deadpan corporate performance review: a weekly 1:1, KPI tables, ratings per muscle group and blunt manager comments. It is read-only, runs in your browser, stores nothing on a server and uses no AI.`
   - **Link to something that demonstrates your project**: `https://gym-hr.lehavi313.workers.dev`
   - **Terms of Service URL**: leave empty
   - **Privacy Policy URL**: `https://gym-hr.lehavi313.workers.dev/privacy`
   - Tick **Include my app in Hevy Labs**
   - Tick **I am not building a clone of Hevy or a competing product**
3. Submit, and send Claude a screenshot of the app page afterwards.
</details>

## 6. Watch for Hevy's review email (no action until it arrives)
Hevy replies from `developers@hevyapp.com` within 5-7 days (expected by about 12/31/2026). Check spam too. When it arrives, paste or screenshot it to Claude: it is an approval, questions, or feedback.

## 7. Friends test (before 01/09/2027, about 5 minutes of your time)
Send this to the 4 friends on Hevy (WhatsApp is fine):
> I made a silly companion app for Hevy that writes you a corporate performance review from your workouts. Read-only, takes 10 seconds: https://gym-hr.lehavi313.workers.dev . Tell me the line that made you laugh and anything that looks broken.

The app is limited to 10 connected accounts until Hevy approves it, so 4 friends plus you fit. Paste their replies (or screenshots) to Claude.

## 8. Optional: app logo in the Hevy portal
Only if the app page at https://developers.hevy.com/apps lets you edit it while "In review". Do not withdraw the review application to do this.
1. Open the app **Gym HR (companion for Hevy)**, then edit.
2. **Public logo URL**: `https://gym-hr.lehavi313.workers.dev/apple-touch-icon.png`
3. Save. If there is no edit option, skip this; it is not required.
