// Gym HR Worker: serves the static app and does the Hevy OAuth token exchange.
// Nothing is stored server side. Tokens live in HttpOnly cookies on the user's browser.

import {
  ACCESS_COOKIE,
  AUTHORIZE_URL,
  REFRESH_COOKIE,
  STATE_COOKIE,
  TOKEN_URL,
  USER_COOKIE,
  clearAll,
  cookie,
  decodeJson,
  encodeJson,
  json,
  methodNotAllowed,
  parseCookies,
  safeImageUrl,
  randomToken,
  redirect,
  timingSafeEqual,
} from "./lib";

export interface Env {
  ASSETS: Fetcher;
  HEVY_CLIENT_ID: string;
  HEVY_CLIENT_SECRET: string;
}

// Refresh token lifetime is not documented; keep the cookie for 90 days.
const REFRESH_MAX_AGE = 90 * 24 * 3600;
// Treat the access token as expired a minute early.
const ACCESS_SKEW = 60;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const AVATAR_MAX_BYTES = 2_000_000;

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  user_id?: string;
  username?: string;
  profile_pic?: string;
}

interface SessionUser {
  id: string;
  username: string;
  profile_pic: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    switch (url.pathname) {
      case "/login":
        return login(url, env);
      case "/callback":
        return callback(request, url, env);
      case "/api/session":
        return request.method === "POST" ? session(request, env) : methodNotAllowed();
      case "/api/logout":
        return request.method === "POST" ? logout() : methodNotAllowed();
      case "/api/avatar":
        return request.method === "GET" ? avatar(request) : methodNotAllowed();
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

// ---------- routes ----------

function login(url: URL, env: Env): Response {
  const state = randomToken();
  const authorize = new URL(AUTHORIZE_URL);
  authorize.searchParams.set("client_id", env.HEVY_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/callback`);
  authorize.searchParams.set("state", state);
  return redirect(authorize.toString(), [cookie(STATE_COOKIE, state, 600)]);
}

async function callback(request: Request, url: URL, env: Env): Promise<Response> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const clearState = cookie(STATE_COOKIE, "", 0);
  const fail = (reason: string) => redirect(`/?error=${encodeURIComponent(reason)}`, [clearState]);

  const error = url.searchParams.get("error");
  if (error) return fail(error === "access_denied" ? "access_denied" : "authorize_failed");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = cookies[STATE_COOKIE];
  if (!code || !state || !expected || !timingSafeEqual(state, expected)) return fail("bad_state");

  const tokens = await requestTokens(env, { grant_type: "authorization_code", code });
  if (!tokens) return fail("token_exchange");

  const user: SessionUser = {
    id: tokens.user_id ?? "",
    username: tokens.username ?? "",
    profile_pic: tokens.profile_pic ?? "",
  };
  return redirect("/", [clearState, ...tokenCookies(tokens), cookie(USER_COOKIE, encodeJson(user), REFRESH_MAX_AGE)]);
}

// Returns a valid access token for the browser to call api.hevyapp.com directly.
// Refreshes when the access token is missing, expired, or the client asks (force).
async function session(request: Request, env: Env): Promise<Response> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const body = await request.json<{ force?: boolean }>().catch(() => ({}) as { force?: boolean });
  const user = decodeJson<SessionUser>(cookies[USER_COOKIE]) ?? { id: "", username: "", profile_pic: "" };

  const access = decodeJson<{ t: string; exp: number }>(cookies[ACCESS_COOKIE]);
  const now = Math.floor(Date.now() / 1000);
  if (!body.force && access && access.exp > now) {
    return json({ access_token: access.t, expires_at: access.exp, user });
  }

  const refreshToken = cookies[REFRESH_COOKIE];
  if (!refreshToken) return json({ error: "signed_out" }, 401, clearAll());

  const tokens = await requestTokens(env, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (!tokens) return json({ error: "signed_out" }, 401, clearAll());

  const exp = now + tokens.expires_in - ACCESS_SKEW;
  return json({ access_token: tokens.access_token, expires_at: exp, user }, 200, tokenCookies(tokens, now));
}

// Serves the signed-in user's own Hevy photo from our origin, so the share card's
// canvas is not tainted by a cross-origin image. Only the URL Hevy gave us at
// sign-in (stored in the user cookie) is fetched, and only from Hevy's image hosts.
async function avatar(request: Request): Promise<Response> {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const user = decodeJson<SessionUser>(cookies[USER_COOKIE]);
  const src = user?.profile_pic ? safeImageUrl(user.profile_pic) : null;
  if (!src) return json({ error: "no_avatar" }, 404);
  try {
    const res = await fetch(src, { headers: { Accept: "image/*" }, redirect: "manual" });
    const type = (res.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!res.ok || !AVATAR_TYPES.has(type)) {
      console.log(`avatar failed: HTTP ${res.status} ${type || "no type"} from ${src.hostname}`);
      return json({ error: "no_avatar" }, 404);
    }
    const body = await res.arrayBuffer();
    if (body.byteLength > AVATAR_MAX_BYTES) return json({ error: "no_avatar" }, 404);
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch (err) {
    console.log(`avatar failed: ${(err as Error).name} from ${src.hostname}`);
    return json({ error: "no_avatar" }, 404);
  }
}

function logout(): Response {
  return json({ ok: true }, 200, clearAll());
}

// ---------- Hevy token endpoint ----------

async function requestTokens(env: Env, params: Record<string, string>): Promise<TokenResponse | null> {
  const body = new URLSearchParams({ ...params, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET });
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
    });
    if (!res.ok) {
      // Log the status only: the body could echo request details.
      console.log(`token ${params.grant_type} failed: HTTP ${res.status}`);
      return null;
    }
    const data = (await res.json()) as Partial<TokenResponse>;
    if (!data.access_token || !data.refresh_token || typeof data.expires_in !== "number") {
      console.log(`token ${params.grant_type} failed: unexpected response shape`);
      return null;
    }
    return data as TokenResponse;
  } catch (err) {
    console.log(`token ${params.grant_type} failed: ${(err as Error).name}`);
    return null;
  }
}

function tokenCookies(tokens: TokenResponse, now = Math.floor(Date.now() / 1000)): string[] {
  const ttl = Math.max(0, tokens.expires_in - ACCESS_SKEW);
  return [
    cookie(ACCESS_COOKIE, encodeJson({ t: tokens.access_token, exp: now + ttl }), ttl),
    // Refresh tokens rotate: always save the new one.
    cookie(REFRESH_COOKIE, tokens.refresh_token, REFRESH_MAX_AGE),
  ];
}

