# My Fitness

Weekday routine and personal-best reps kept in files you own. Same crest family as My List and My Money; the mark is a compact dumbbell inside the shield.

The public site is [https://myfitness.horothenic.com/](https://myfitness.horothenic.com/).

## Run (local first)

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:5175/](http://127.0.0.1:5175/). Data stays in this browser until you connect Drive.

## Google Drive

Drive is optional. This browser stays the source until you sign in. The app uses the `drive.file` scope, so it only sees the one `my-fitness.json` it creates.

### Long sign-in (Cloudflare Worker)

Google's browser tokens last about an hour. The free Cloudflare Worker in `worker/` keeps a refresh token so the phone can wake up and sync without signing in again.

Do these steps on the machine that already holds the Google Cloud / Cloudflare secrets for the family apps (same pattern as My Money / My List).

#### 1. Google Cloud — enable Drive

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Pick the project used for the family apps (or create one).
3. Enable **Google Drive API**.

#### 2. OAuth consent screen

1. APIs & Services → OAuth consent screen.
2. User type: External (or Internal if you have Workspace).
3. App name: **My Fitness**. Support email: yours.
4. Scopes: add `https://www.googleapis.com/auth/drive.file` if it is not already there.
5. While the app is in **Testing**, add every Google account that will sign in as a **test user** — and know that Google **expires refresh tokens after 7 days** in Testing. Publish the app (**Production**) when you want stay-signed-in to last months.
6. Testing is enough for family smoke checks; Production is what keeps phones signed in past a week.

#### 3. OAuth client (Web application)

1. Credentials → Create credentials → OAuth client ID → **Web application**.
2. You can reuse the same Web client as My List / My Money if origins and redirects below are added to that client.
3. Authorized JavaScript origins:

   - `http://127.0.0.1:5175`
   - `http://localhost:5175`
   - `https://myfitness.horothenic.com`

4. Authorized redirect URIs (local Worker + production Worker):

   - `http://127.0.0.1:8787/auth/callback`
   - `https://my-fitness-auth.horothenic.workers.dev/auth/callback`

   After deploy, if Cloudflare gives a different `*.workers.dev` hostname, add that exact `/auth/callback` URL too.

5. Copy the **Client ID** and **Client secret**. The secret is only for the Worker — never put it in the Vite app or GitHub Pages build.

#### 4. Cloudflare Worker + KV

```bash
cd worker
npm install
npx wrangler login
npx wrangler kv namespace create SESSIONS
npx wrangler kv namespace create SESSIONS --preview
```

Paste the two ids into `worker/wrangler.toml` (`id` and `preview_id`).

Confirm `ALLOWED_ORIGINS` includes local Vite and production:

```toml
ALLOWED_ORIGINS = "http://127.0.0.1:5175,http://localhost:5175,http://127.0.0.1:5173,http://localhost:5173,https://myfitness.horothenic.com"
```

#### 5. Worker secrets and deploy

```bash
cd worker
npx wrangler secret put GOOGLE_CLIENT_ID
# paste the same Client ID the Vite app will use

npx wrangler secret put GOOGLE_CLIENT_SECRET
# paste the Client secret from Google Cloud

npx wrangler deploy
```

GitHub Pages only ships the frontend. After merging Worker auth changes, redeploy from this machine with `cd worker && npx wrangler deploy` — Pages alone will not update `my-fitness-auth`.

Note the Worker URL (expected: `https://my-fitness-auth.horothenic.workers.dev`). Hit `/` in a browser — you should see `{"ok":true,"service":"my-fitness-auth"}`.

Optional local Worker for redirect testing:

```bash
npx wrangler dev --port 8787
```

#### 6. Vite env (local)

Copy `.env.example` to `.env.local`:

```bash
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
VITE_AUTH_URL=https://my-fitness-auth.horothenic.workers.dev
```

Restart `npm run dev`. Settings → Google Drive should open the Worker popup, then create or open `my-fitness.json`.

Without `VITE_AUTH_URL`, the app still signs in with Google's browser token client. That path needs a tap again after the token expires (~1 hour).

#### 7. GitHub Pages secrets

In the GitHub repo Settings → Secrets and variables → Actions, add:

- `VITE_GOOGLE_CLIENT_ID` — same Client ID
- `VITE_AUTH_URL` — `https://my-fitness-auth.horothenic.workers.dev`

Push to `main` (or run the Pages workflow). Custom domain `myfitness.horothenic.com` uses `public/CNAME`.

#### 8. Smoke check

1. Local: connect Drive, log today’s reps, refresh — data returns.
2. Second device / phone: same Google account → Settings → Google Drive → file matches.
3. Sign out in Settings → source returns to This browser; Worker session cleared on next logout call.

## Phone / PWA

```bash
npm run build
npm run preview
```

Add to Home Screen from Safari/Chrome. With the Worker configured, reopen should refresh the Drive session without a full Google consent every time.

## Worker owner checklist (secrets)

Keep these only on the trusted machine / Cloudflare dashboard — never commit them:

| Secret | Where |
| --- | --- |
| Google OAuth Client ID | Worker secret + `VITE_GOOGLE_CLIENT_ID` / GitHub Actions |
| Google OAuth Client secret | Worker secret only |
| Wrangler login | Cloudflare account that owns `my-fitness-auth` |
| KV `SESSIONS` | Holds short OAuth state + long-lived refresh tokens |

Rotate: create a new OAuth client secret in Google → `wrangler secret put GOOGLE_CLIENT_SECRET` → redeploy. Existing refresh tokens may require users to Sign out and connect Drive again.
