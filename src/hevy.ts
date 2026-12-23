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

export class HevyClient {
  constructor(private session: Session) {}

  get user(): SessionUser {
    return this.session.user;
  }

  async get<T>(path: string): Promise<T> {
    if (this.session.expires_at <= Date.now() / 1000) this.session = await getSession();
    let res = await this.request(path);
    if (res.status === 401) {
      this.session = await getSession(true);
      res = await this.request(path);
    }
    if (res.status === 401) throw new SignedOutError();
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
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
