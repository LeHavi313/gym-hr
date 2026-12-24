// Browser-side client for api.hevyapp.com. The API allows any origin, so calls go
// straight from the user's browser with their own access token.

export const API_BASE = "https://api.hevyapp.com";

export interface SessionUser {
  id: string;
  username: string;
  profile_pic: string;
}

export interface Session {
  access_token: string;
  expires_at: number;
  user: SessionUser;
}

export class SignedOutError extends Error {}

// Refresh tokens are single-use, so never refresh from two tabs at once.
async function withSessionLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("ghr-session", fn);
  }
  return fn();
}

export async function getSession(force = false): Promise<Session> {
  return withSessionLock(async () => {
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force }),
      credentials: "same-origin",
    });
    if (res.status === 401) throw new SignedOutError();
    if (!res.ok) throw new Error(`session: HTTP ${res.status}`);
    return (await res.json()) as Session;
  });
}

export async function logout(): Promise<void> {
  await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
}

export type HevyErrorKind = "rate_limited" | "offline" | "server" | "http";

export class HevyError extends Error {
  constructor(public kind: HevyErrorKind, message: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// Hevy sends no Retry-After on 429 (as of 12/2026), so back off on our own: about 1, 2, 4, 8 s.
const RETRIES = 4;
const backoff = (attempt: number) => 1000 * 2 ** attempt * (0.75 + Math.random() * 0.5);

export class HevyClient {
  constructor(
    private session: Session,
    private wait: (ms: number) => Promise<void> = sleep,
  ) {}

  get user(): SessionUser {
    return this.session.user;
  }

  async get<T>(path: string): Promise<T> {
    if (this.session.expires_at <= Date.now() / 1000) this.session = await getSession();
    let res = await this.retrying(path);
    if (res.status === 401) {
      this.session = await getSession(true);
      res = await this.retrying(path);
    }
    if (res.status === 401) throw new SignedOutError();
    if (!res.ok) throw new HevyError("http", `${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  // Retries rate limits, server errors and dropped connections with exponential backoff.
  private async retrying(path: string): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      let res: Response | null = null;
      try {
        res = await this.request(path);
      } catch (err) {
        if (attempt >= RETRIES) throw new HevyError("offline", `${path}: ${(err as Error).name}`);
      }
      if (res) {
        const retryable = res.status === 429 || res.status >= 500;
        if (!retryable) return res;
        if (attempt >= RETRIES) throw new HevyError(res.status === 429 ? "rate_limited" : "server", `${path}: HTTP ${res.status}`);
      }
      const after = Number(res?.headers.get("Retry-After"));
      await this.wait(Number.isFinite(after) && after > 0 ? Math.min(after, 60) * 1000 : backoff(attempt));
    }
  }

  private request(path: string): Promise<Response> {
    return fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${this.session.access_token}`, Accept: "application/json" },
    });
  }
}

export interface UserInfo {
  data: { id: string; username: string; name?: string; url?: string; weight_unit?: "kg" | "lbs" };
}

export interface WorkoutCount {
  workout_count: number;
}
