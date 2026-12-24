import { afterEach, describe, expect, it, vi } from "vitest";
import { HevyClient, HevyError, type Session } from "./hevy";

const SESSION: Session = { access_token: "at", expires_at: Date.now() / 1000 + 3600, user: { id: "u", username: "jane", profile_pic: "" } };

function client(responses: (number | "network")[]) {
  const waits: number[] = [];
  const spy = vi.fn(async () => {
    const r = responses.shift() ?? 200;
    if (r === "network") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ ok: r }), { status: r });
  });
  vi.stubGlobal("fetch", spy);
  return { c: new HevyClient(SESSION, async (ms) => void waits.push(ms)), spy, waits };
}

afterEach(() => vi.unstubAllGlobals());

describe("HevyClient retries", () => {
  it("backs off on 429 and then succeeds", async () => {
    const { c, spy, waits } = client([429, 429, 200]);
    expect(await c.get("/v1/workouts?page=1")).toEqual({ ok: 200 });
    expect(spy).toHaveBeenCalledTimes(3);
    expect(waits).toHaveLength(2);
    expect(waits[1]!).toBeGreaterThan(waits[0]!);
  });

  it("gives up with a rate_limited error after the last retry", async () => {
    const { c, spy } = client([429, 429, 429, 429, 429, 429]);
    await expect(c.get("/x")).rejects.toMatchObject({ kind: "rate_limited" });
    expect(spy).toHaveBeenCalledTimes(5);
  });

  it("retries dropped connections and reports offline", async () => {
    const ok = client(["network", 200]);
    expect(await ok.c.get("/x")).toEqual({ ok: 200 });
    const bad = client(["network", "network", "network", "network", "network"]);
    const err = (await bad.c.get("/x").catch((e: unknown) => e)) as HevyError;
    expect(err).toBeInstanceOf(HevyError);
    expect(err.kind).toBe("offline");
  });

  it("retries 5xx but not other client errors", async () => {
    expect(await client([503, 200]).c.get("/x")).toEqual({ ok: 200 });
    const { c, spy } = client([404]);
    await expect(c.get("/x")).rejects.toMatchObject({ kind: "http" });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
