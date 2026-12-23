// Pure helpers for the Worker. Kept out of index.ts because workerd treats every
// export of the entry module as an entrypoint.

export const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
export const TOKEN_URL = "https://hevy.com/api/token";

export const STATE_COOKIE = "__Host-ghr_state";
export const ACCESS_COOKIE = "__Host-ghr_at";
export const REFRESH_COOKIE = "__Host-ghr_rt";
export const USER_COOKIE = "__Host-ghr_user";
const ALL_COOKIES = [STATE_COOKIE, ACCESS_COOKIE, REFRESH_COOKIE, USER_COOKIE];

export function cookie(name: string, value: string, maxAge: number): string {
  // __Host- prefix: Secure, Path=/, no Domain. Browsers accept Secure cookies on http://localhost.
  return `${name}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

export function clearAll(): string[] {
  return ALL_COOKIES.map((name) => cookie(name, "", 0));
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function encodeJson(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeJson<T>(value: string | undefined): T | null {
  if (!value) return null;
  try {
    const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function redirect(location: string, setCookies: string[] = []): Response {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const c of setCookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

export function json(data: unknown, status = 200, setCookies: string[] = []): Response {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const c of setCookies) headers.append("Set-Cookie", c);
  return new Response(JSON.stringify(data), { status, headers });
}

export function methodNotAllowed(): Response {
  return json({ error: "method_not_allowed" }, 405);
}

// Hevy profile photos are served from CloudFront. Anything else is refused, so the
// avatar route cannot be used to fetch arbitrary URLs.
export function safeImageUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase();
    const ok = host.endsWith(".cloudfront.net") || host === "hevyapp.com" || host.endsWith(".hevyapp.com") || host === "hevy.com" || host.endsWith(".hevy.com");
    return ok ? u : null;
  } catch {
    return null;
  }
}
