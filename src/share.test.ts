import { describe, expect, it } from "vitest";
import { computeFacts, normalize } from "./review/facts";
import { buildReview, type Review, type Unit } from "./review/review";
import { NOW, TEMPLATES, randomHistory } from "./review/testdata";
import { CARD_WIDTH, SITE, drawCard, wrap } from "./share";

interface Drawn {
  text: string;
  left: number;
  right: number;
  y: number;
  size: number;
}

// A fake 2D context: records text with an estimated width (generous, so real fonts
// are narrower than what we test) and tracks translate() for the stamp.
function fakeCtx() {
  const drawn: Drawn[] = [];
  let tx = 0, ty = 0;
  const stack: [number, number][] = [];
  const state = { font: "16px sans-serif", textAlign: "left" as CanvasTextAlign };
  const size = () => Number(/(\d+)px/.exec(state.font)?.[1] ?? 16);
  const measure = (t: string) => t.length * size() * 0.6;
  const target = {
    get font() { return state.font; },
    set font(v: string) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v: CanvasTextAlign) { state.textAlign = v; },
    measureText: (t: string) => ({ width: measure(t) }),
    fillText: (t: string, x: number, y: number) => {
      const w = measure(t);
      const ax = x + tx;
      const left = state.textAlign === "right" ? ax - w : state.textAlign === "center" ? ax - w / 2 : ax;
      drawn.push({ text: t, left, right: left + w, y: y + ty, size: size() });
    },
    save: () => stack.push([tx, ty]),
    restore: () => ([tx, ty] = stack.pop() ?? [0, 0]),
    translate: (x: number, y: number) => ((tx += x), (ty += y)),
  };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => {}),
    set: (t, k, v) => {
      if (k in t) (t as Record<string | symbol, unknown>)[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, drawn };
}

const USER = { id: "5c3a9b8e-1f2d-4e6a-9b7c-0d1e2f3a4b5c", username: "jane_lifts" };

function reviewOf(seed: number, period: "week" | "month", unit: Unit, user = USER): Review {
  return buildReview({ facts: computeFacts(normalize(randomHistory(seed), TEMPLATES), period, NOW), unit, user });
}

function render(r: Review, anonymous = false) {
  const { ctx, drawn } = fakeCtx();
  const height = drawCard(ctx, r, { avatar: null, anonymous });
  // Second pass at the final height, as the browser does.
  const final = fakeCtx();
  expect(drawCard(final.ctx, r, { avatar: null, anonymous }, height)).toBe(height);
  return { height, drawn: final.drawn, firstPass: drawn };
}

function assertCard(r: Review, anonymous = false) {
  const { height, drawn } = render(r, anonymous);
  expect(height).toBeGreaterThanOrEqual(1350);
  expect(height).toBeLessThanOrEqual(1920);
  const footer = drawn.slice(-2);
  expect(footer[0]!.text).toBe(SITE);
  expect(footer[1]!.text).toContain("not affiliated with Hevy");
  const footerY = Math.min(...footer.map((d) => d.y));
  for (const d of drawn) {
    expect(d.text, "drawn text").not.toMatch(/NaN|undefined|Infinity|\[object|null/);
    expect(d.text.trim().length, "empty text").toBeGreaterThan(0);
    expect(d.left, `left edge: ${d.text}`).toBeGreaterThanOrEqual(100 - 1);
    expect(d.right, `right edge: ${d.text}`).toBeLessThanOrEqual(CARD_WIDTH - 100 + 1);
    expect(d.y, `inside card: ${d.text}`).toBeLessThan(height - 40);
  }
  for (const d of drawn.slice(0, -2)) expect(d.y, `above footer: ${d.text}`).toBeLessThan(footerY - 80);
  return drawn;
}

describe("share card", () => {
  it("fits every random account shape inside the card, both periods and units", () => {
    for (let s = 1; s <= 300; s++) {
      for (const period of ["week", "month"] as const) {
        for (const unit of ["kg", "lb"] as const) {
          try {
            assertCard(reviewOf(s, period, unit));
          } catch (e) {
            throw new Error(`seed ${s} ${period} ${unit}: ${(e as Error).message}`);
          }
        }
      }
    }
  });

  it("shows the title, the verdict and the employee handle", () => {
    const r = reviewOf(7, "week", "kg");
    const text = assertCard(r).map((d) => d.text).join("\n");
    expect(text).toContain(r.title);
    expect(text).toContain("@jane_lifts");
    expect(text).toContain(r.overall.label.toUpperCase().split(" ")[0]);
  });

  it("redacts the username and photo when anonymous", () => {
    const r = reviewOf(7, "week", "kg");
    const text = assertCard(r, true).map((d) => d.text).join("\n");
    expect(text).not.toContain("jane_lifts");
    expect(text).toContain("[Redacted]");
  });

  it("handles an empty account and a very long username", () => {
    const empty = buildReview({ facts: computeFacts([], "week", NOW), unit: "kg", user: { id: "", username: "" } });
    expect(empty.status).toBe("onboarding");
    const text = assertCard(empty).map((d) => d.text).join("\n");
    expect(text).toContain("1.");
    assertCard(reviewOf(11, "month", "lb", { id: "x", username: "a_really_extremely_long_username_from_hevy_2026" }));
  });
});

describe("wrap", () => {
  const { ctx } = fakeCtx();
  ctx.font = "10px sans-serif"; // 6 px per character
  it("wraps on words and ellipsizes overflow", () => {
    expect(wrap(ctx, "one two three four", 60, 3)).toEqual(["one two", "three four"]);
    const lines = wrap(ctx, "aaaa bbbb cccc dddd eeee", 30, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith("…")).toBe(true);
    for (const l of lines) expect(l.length * 6).toBeLessThanOrEqual(30);
  });
  it("breaks a word longer than the line", () => {
    for (const l of wrap(ctx, "supercalifragilistic", 30, 10)) expect(l.length * 6).toBeLessThanOrEqual(30);
  });
});
