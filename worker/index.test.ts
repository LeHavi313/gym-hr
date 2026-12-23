import { afterEach, describe, expect, it, vi } from "vitest";
import worker, { type Env } from "./index";
import { AUTHORIZE_URL, TOKEN_URL, decodeJson, encodeJson, parseCookies } from "./lib";

const env: Env = {
  ASSETS: { fetch: async () => new Response("asset") } as unknown as Fetcher,
  HEVY_CLIENT_ID: "client-123",
  HEVY_CLIENT_SECRET: "secret-xyz",
};

const ORIGIN = "https://gym-hr.example.workers.dev";

function call(path: string, init: RequestInit & { cookies?: Record<string, string> } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookies) headers.set("Cookie", Object.entries(init.cookies).map(([k, v]) => `${k}=${v}`).join("; "));
  return worker.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }), env);
}

function setCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const i = pair!.indexOf("=");
    out[pair!.slice(0, i)] = pair!.slice(i + 1);
  }
  return out;
}

function mockToken(response: unknown, status = 200) {
  const spy = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(response), { status, headers: { "Content-Type": "application/json" } }),
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

const TOKENS = {
  access_token: "at-1",
  token_type: "Bearer",
  expires_in: 3600,
  refresh_token: "rt-1",
  user_id: "u-1",
  username: "jane_lifts",
  profile_pic: "https://example.com/p.jpg",
};

afterEach(() => vi.unstubAllGlobals());

describe("cookie helpers", () => {
  it("round-trips JSON including non-ASCII", () => {
    const v = { username: "josé_ñ", n: 1 };
    expect(decodeJson(encodeJson(v))).toEqual(v);
    expect(encodeJson(v)).not.toMatch(/[+/=;, ]/);
  });
  it("rejects garbage", () => {
    expect(decodeJson("%%%")).toBeNull();
    expect(decodeJson(undefined)).toBeNull();
  });
  it("parses cookie headers", () => {
    expect(parseCookies("a=1; b=x=y ;c")).toEqual({ a: "1", b: "x=y" });
    expect(parseCookies(null)).toEqual({});
  });
});

describe("/login", () => {
  it("redirects to Hevy with client id, redirect uri and a state cookie", async () => {
    const res = await call("/login");
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("Location")!);
    expect(`${loc.origin}${loc.pathname}`).toBe(AUTHORIZE_URL);
    expect(loc.searchParams.get("client_id")).toBe("client-123");
    expect(loc.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/callback`);
    const state = loc.searchParams.get("state")!;
    expect(state).toMatch(/^[0-9a-f]{48}$/);
    expect(setCookies(res)["__Host-ghr_state"]).toBe(state);
    const raw = res.headers.getSetCookie()[0]!;
    for (const attr of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) expect(raw).toContain(attr);
  });
});

describe("/callback", () => {
  it("exchanges the code and sets session cookies", async () => {
    const spy = mockToken(TOKENS);
    const res = await call("/callback?code=abc&state=s1", { cookies: { "__Host-ghr_state": "s1" } });
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/");

    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe(TOKEN_URL);
    const body = new URLSearchParams(init!.body as URLSearchParams);
    expect(Object.fromEntries(body)).toEqual({
      grant_type: "authorization_code",
      code: "abc",
      client_id: "client-123",
      client_secret: "secret-xyz",
    });

    const c = setCookies(res);
    expect(c["__Host-ghr_state"]).toBe("");
    expect(c["__Host-ghr_rt"]).toBe("rt-1");
    expect(decodeJson<{ t: string }>(c["__Host-ghr_at"])!.t).toBe("at-1");
    expect(decodeJson(c["__Host-ghr_user"])).toEqual({ id: "u-1", username: "jane_lifts", profile_pic: "https://example.com/p.jpg" });
    // The secret and tokens must never appear in the URL.
    expect(res.headers.get("Location")).not.toMatch(/at-1|rt-1|secret/);
  });

  it("rejects a state mismatch without calling Hevy", async () => {
    const spy = mockToken(TOKENS);
    const res = await call("/callback?code=abc&state=evil", { cookies: { "__Host-ghr_state": "s1" } });
    expect(res.headers.get("Location")).toBe("/?error=bad_state");
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects a missing state cookie", async () => {
    const res = await call("/callback?code=abc&state=s1");
    expect(res.headers.get("Location")).toBe("/?error=bad_state");
  });

  it("passes through a user decline", async () => {
    const res = await call("/callback?error=access_denied&state=s1", { cookies: { "__Host-ghr_state": "s1" } });
    expect(res.headers.get("Location")).toBe("/?error=access_denied");
  });

  it("handles a failed token exchange", async () => {
    mockToken({ error: "invalid_grant" }, 400);
    const res = await call("/callback?code=abc&state=s1", { cookies: { "__Host-ghr_state": "s1" } });
    expect(res.headers.get("Location")).toBe("/?error=token_exchange");
    expect(setCookies(res)["__Host-ghr_rt"]).toBeUndefined();
  });
});

describe("/api/session", () => {
  const user = encodeJson({ id: "u-1", username: "jane_lifts", profile_pic: "" });

  it("returns a still-valid access token without refreshing", async () => {
    const spy = mockToken(TOKENS);
    const at = encodeJson({ t: "at-live", exp: Math.floor(Date.now() / 1000) + 600 });
    const res = await call("/api/session", { method: "POST", cookies: { "__Host-ghr_at": at, "__Host-ghr_rt": "rt-0", "__Host-ghr_user": user } });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { access_token: string; user: { username: string } };
    expect(data.access_token).toBe("at-live");
    expect(data.user.username).toBe("jane_lifts");
    expect(spy).not.toHaveBeenCalled();
  });

  it("refreshes when the access token is gone and stores the rotated refresh token", async () => {
    const spy = mockToken({ ...TOKENS, access_token: "at-2", refresh_token: "rt-2" });
    const res = await call("/api/session", { method: "POST", cookies: { "__Host-ghr_rt": "rt-0", "__Host-ghr_user": user } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { access_token: string }).access_token).toBe("at-2");
    const body = Object.fromEntries(new URLSearchParams(spy.mock.calls[0]![1]!.body as URLSearchParams));
    expect(body).toMatchObject({ grant_type: "refresh_token", refresh_token: "rt-0" });
    expect(setCookies(res)["__Host-ghr_rt"]).toBe("rt-2");
  });

  it("refreshes when forced even if the access token looks valid", async () => {
    const spy = mockToken({ ...TOKENS, access_token: "at-3", refresh_token: "rt-3" });
    const at = encodeJson({ t: "at-stale", exp: Math.floor(Date.now() / 1000) + 600 });
    const res = await call("/api/session", { method: "POST", body: JSON.stringify({ force: true }), cookies: { "__Host-ghr_at": at, "__Host-ghr_rt": "rt-0" } });
    expect(((await res.json()) as { access_token: string }).access_token).toBe("at-3");
    expect(spy).toHaveBeenCalledOnce();
  });

  it("is 401 and clears cookies when signed out or refresh fails", async () => {
    expect((await call("/api/session", { method: "POST" })).status).toBe(401);
    mockToken({ error: "invalid_grant" }, 400);
    const res = await call("/api/session", { method: "POST", cookies: { "__Host-ghr_rt": "rt-dead" } });
    expect(res.status).toBe(401);
    expect(setCookies(res)["__Host-ghr_rt"]).toBe("");
  });

  it("refuses GET", async () => {
    expect((await call("/api/session")).status).toBe(405);
  });
});

describe("/api/logout and fallthrough", () => {
  it("clears every cookie", async () => {
    const c = setCookies(await call("/api/logout", { method: "POST" }));
    expect(Object.keys(c).sort()).toEqual(["__Host-ghr_at", "__Host-ghr_rt", "__Host-ghr_state", "__Host-ghr_user"]);
    expect(Object.values(c).every((v) => v === "")).toBe(true);
  });
  it("serves assets for other paths and 404s unknown api routes", async () => {
    expect(await (await call("/")).text()).toBe("asset");
    expect((await call("/api/nope")).status).toBe(404);
  });
});

describe("/api/avatar", () => {
  const userCookie = (pic: string) => ({ "__Host-ghr_user": encodeJson({ id: "u-1", username: "jane", profile_pic: pic }) });
  const PIC = "https://d2l9nsnmtah87f.cloudfront.net/profile-images/jane.jpg";

  function mockImage(type = "image/jpeg", status = 200) {
    const spy = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(new Uint8Array([1, 2, 3]), { status, headers: { "Content-Type": type } }),
    );
    vi.stubGlobal("fetch", spy);
    return spy;
  }

  it("proxies the user's own Hevy photo from the same origin", async () => {
    const spy = mockImage();
    const res = await call("/api/avatar", { cookies: userCookie(PIC) });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toContain("private");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(String(spy.mock.calls[0]![0])).toBe(PIC);
  });

  it("refuses hosts that are not Hevy's", async () => {
    for (const pic of ["https://evil.example.com/a.jpg", "http://d2l9nsnmtah87f.cloudfront.net/a.jpg", "https://cloudfront.net.evil.com/a.jpg", "https://x.cloudfront.net:8443/a.jpg", "javascript:alert(1)", ""]) {
      const spy = mockImage();
      const res = await call("/api/avatar", { cookies: userCookie(pic) });
      expect(res.status, pic).toBe(404);
      expect(spy).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
    }
  });

  it("refuses non-image responses and signed-out requests", async () => {
    mockImage("text/html");
    expect((await call("/api/avatar", { cookies: userCookie(PIC) })).status).toBe(404);
    mockImage("image/png", 403);
    expect((await call("/api/avatar", { cookies: userCookie(PIC) })).status).toBe(404);
    expect((await call("/api/avatar")).status).toBe(404);
    expect((await call("/api/avatar", { method: "POST", cookies: userCookie(PIC) })).status).toBe(405);
  });
});
