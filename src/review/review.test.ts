import { describe, expect, it } from "vitest";
import { computeFacts, normalize, type ApiTemplate, type ApiWorkout } from "./facts";
import { buildReview, type Review, type Unit } from "./review";
import { DAY, NOW, TEMPLATES, randomHistory, workout, type Ex } from "./testdata";

const USER = { id: "5c3a9b8e-1f2d-4e6a-9b7c-0d1e2f3a4b5c", username: "jane_lifts" };

function review(ws: ApiWorkout[], period: "week" | "month" = "week", unit: Unit = "kg", now = NOW, templates = TEMPLATES): Review {
  return buildReview({ facts: computeFacts(normalize(ws, templates), period, now), unit, user: USER });
}

function text(r: Review): string {
  return JSON.stringify(r);
}

function assertClean(r: Review) {
  const t = text(r);
  expect(t).not.toMatch(/NaN|undefined|Infinity|null%|\[object/);
  expect(r.comments.length).toBeLessThanOrEqual(4);
  expect(r.goals).toHaveLength(3);
  expect(new Set(r.goals).size).toBe(3);
  // No 5-word phrase repeated between the summary and the comments, or between comments.
  const grams = (t: string) => {
    const w = t.toLowerCase().replace(/[^a-z0-9% ]+/g, " ").split(/\s+/).filter(Boolean);
    return new Set(w.slice(0, -4).map((_, i) => w.slice(i, i + 5).join(" ")));
  };
  const lines = [r.overall.summary, ...r.comments];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const gi = grams(lines[i]!);
      for (const g of grams(lines[j]!)) expect(gi.has(g), `"${g}" repeated in:\n${lines[i]}\n${lines[j]}`).toBe(false);
    }
  }
  for (const line of [...r.comments, ...r.goals, r.overall.summary]) {
    expect(line.length).toBeGreaterThan(10);
    expect(line).toMatch(/[.!?"']$/);
  }
}

// A steady lifter: 3 sessions a week for 10 weeks, balanced.
function steady(weeks = 10): ApiWorkout[] {
  const ws: ApiWorkout[] = [];
  for (let w = 0; w < weeks; w++) {
    ws.push(workout(w * 7 + 1, [["BENCH", 3, 80, 8, { warmup: 1 }], ["ROW", 3, 70, 10], ["PRESS", 3, 40, 8]]));
    ws.push(workout(w * 7 + 3, [["SQUAT", 4, 100, 6, { warmup: 1 }], ["PLANK", 3, 0, 0, { seconds: 60 }]]));
    ws.push(workout(w * 7 + 5, [["PULLUP", 3, 0, 10], ["CURL", 3, 15, 12], ["SQUAT", 3, 90, 8]]));
  }
  return ws;
}

describe("normalize", () => {
  it("sorts by date, maps muscles, and survives junk", () => {
    const ws = normalize(
      [
        workout(1, [["BENCH", 1, 80, 5]]),
        workout(5, [["MYSTERY", 1, 10, 10]]),
        { id: "bad", start_time: "not a date" },
        { id: "empty", start_time: new Date(NOW - 2 * DAY).toISOString(), exercises: [{ sets: [{ type: "weird", weight_kg: -5, reps: null }] }] },
      ],
      TEMPLATES,
    );
    expect(ws.map((w) => w.id)).toEqual([expect.any(String), "empty", expect.any(String)]);
    expect(ws[0]!.exercises[0]!.muscle).toBe("other");
    expect(ws[1]!.exercises[0]!.sets[0]).toEqual({ kind: "normal", kg: 0, reps: 0, seconds: 0, meters: 0, rpe: 0 });
    expect(ws[2]!.exercises[0]!.muscle).toBe("chest");
  });
});

describe("states judges will hit", () => {
  it("empty account: onboarding packet", () => {
    const r = review([]);
    expect(r.status).toBe("onboarding");
    expect(r.kpis).toEqual([]);
    expect(r.employee.handle).toBe("@jane_lifts");
    assertClean(r);
  });

  it("1 to 4 workouts: probation, nothing rated", () => {
    for (let n = 1; n <= 4; n++) {
      const r = review(Array.from({ length: n }, (_, i) => workout(i + 1, [["BENCH", 3, 60, 8]])));
      expect(r.status).toBe("probation");
      expect(r.overall.label).toBe("Probation review");
      expect(r.kpis.every((k) => k.rating === "On probation")).toBe(true);
      expect(r.employee.jobTitle).toBe("Intern");
      assertClean(r);
    }
  });

  it("history but nothing this week: no-show and a PIP", () => {
    const r = review(steady().map((w) => ({ ...w, start_time: new Date(Date.parse(w.start_time) - 20 * DAY).toISOString(), end_time: null })));
    expect(r.status).toBe("no_show");
    expect(r.overall.code).toBe("pip");
    expect(r.comments.join(" ")).toMatch(/days ago|since your last session/);
    assertClean(r);
  });

  it("steady lifter: meets expectations, all departments covered", () => {
    const r = review(steady());
    expect(r.status).toBe("active");
    expect(r.overall.code).toBe("meets");
    expect(r.kpis.find((k) => k.name === "Attendance")!.value).toBe("3 sessions");
    expect(r.departments.find((d) => d.name.startsWith("Legs"))!.code).toBe("meets");
    assertClean(r);
  });
});

describe("humor triggers come from real numbers", () => {
  it("chest-only lifter gets favoritism and a legs PIP", () => {
    const ws = Array.from({ length: 12 }, (_, i) => workout(i * 2 + 1, [["BENCH", 5, 80, 8], ["CURL", 3, 15, 10]]));
    const r = review(ws);
    const legs = r.departments.find((d) => d.name.startsWith("Legs"))!;
    expect(legs.code).toBe("pip");
    expect(legs.detail).toBe("Position never filled");
    expect(r.comments.join(" ")).toMatch(/Facilities \(Legs\)|leg sets/);
    expect(r.comments.join(" ")).toMatch(/favoritism|Sales/);
    assertClean(r);
  });

  it("detects a PR against history and ignores warm-ups and first-time exercises", () => {
    const ws = [
      ...steady(6).map((w) => ({ ...w, start_time: new Date(Date.parse(w.start_time) + 0).toISOString() })),
      workout(0.5, [["BENCH", 1, 92.5, 3], ["ROW", 1, 200, 1, { kind: "warmup" }]]),
      workout(0.4, [["CURL", 1, 15, 12]]),
    ];
    // New exercise this week: no PR because there is no history.
    ws.push({ ...workout(0.3, []), exercises: [{ title: "Hip Thrust", exercise_template_id: "NEW", sets: [{ type: "normal", weight_kg: 140, reps: 8 }] }] });
    const f = computeFacts(normalize(ws, TEMPLATES), "week", NOW);
    expect(f.prs.map((p) => p.exercise)).toEqual(["Bench Press (Barbell)"]);
    expect(f.prs[0]).toMatchObject({ value: 92.5, previous: 80 });
    const r = buildReview({ facts: f, unit: "kg", user: USER });
    expect(r.award?.text).toContain("92.5 kg");
    expect(r.comments.join(" ")).toContain("92.5 kg");
  });

  it("converts to lb for lb users", () => {
    const ws = [...steady(4), workout(0.5, [["BENCH", 1, 100, 1]])];
    const r = review(ws, "week", "lb");
    expect(r.award?.text).toContain("220.5 lb");
    expect(text(r)).not.toMatch(/\d kg/);
  });

  it("long breaks, late nights, default titles and a ghosted exercise", () => {
    const ws: ApiWorkout[] = [];
    for (let i = 0; i < 8; i++) ws.push(workout(80 + i * 3, [["ASSIST", 3, 20, 8]]));
    for (let d = 1; d <= 6; d += 1) ws.push(workout(d, [["BENCH", 3, 60, 8], ["SQUAT", 3, 80, 8]], { minutes: 150, title: "Evening Workout", hour: 22 }));
    for (let d = 8; d <= 34; d += 2) ws.push(workout(d, [["BENCH", 3, 60, 8], ["SQUAT", 3, 80, 8]]));
    const r = review(ws);
    const t = r.comments.join(" ");
    expect(r.kpis.find((k) => k.name === "Time management")!.rating).toBe("Extended breaks");
    expect(text(r)).toMatch(/Evening Workout|Pull Up \(Assisted\)|after 9 pm|minute 90/);
    expect(t.length).toBeGreaterThan(0);
    const f = computeFacts(normalize(ws, TEMPLATES), "week", NOW);
    expect(f.ghosted?.title).toBe("Pull Up (Assisted)");
    expect(f.lateSessions).toBe(6);
    expect(f.defaultTitleShare).toBe(1);
    assertClean(r);
  });

  it("cardio-only and duration-only accounts do not break any KPI", () => {
    const cardio = Array.from({ length: 10 }, (_, i) => workout(i * 2 + 1, [["RUN", 1, 0, 0, { seconds: 1800, meters: 5000 }]]));
    const r1 = review(cardio);
    expect(r1.kpis.find((k) => k.name === "Output")!.value).toBe("0 kg lifted");
    assertClean(r1);
    const planks = Array.from({ length: 10 }, (_, i) => workout(i * 2 + 1, [["PLANK", 4, 0, 0, { seconds: 60 }]]));
    assertClean(review(planks));
    assertClean(review(planks, "month", "lb"));
  });

  it("unknown templates (custom exercises not returned) still produce a review", () => {
    assertClean(review(steady(), "week", "kg", NOW, []));
  });
});

describe("variety and determinism", () => {
  it("same input gives the same review; a later week can differ", () => {
    const ws = steady();
    expect(text(review(ws))).toBe(text(review(ws)));
    const later = ws.map((w) => ({ ...w, start_time: new Date(Date.parse(w.start_time) + 7 * DAY).toISOString(), end_time: null }));
    expect(review(later, "week", "kg", NOW + 7 * DAY).status).toBe("active");
  });

  it("monthly review compares against the previous 30 days", () => {
    const r = review(steady(), "month");
    expect(r.title).toBe("Monthly Performance Review");
    expect(r.kpis[0]!.comparison).toMatch(/previous 30 days/);
    assertClean(r);
  });
});

describe("randomized sweep: no account shape breaks the review", () => {
  it("400 random histories x 2 periods x 2 units", () => {
    for (let s = 1; s <= 400; s++) {
      const ws = randomHistory(s);
      for (const period of ["week", "month"] as const) {
        for (const unit of ["kg", "lb"] as const) {
          try {
            assertClean(review(ws, period, unit));
          } catch (e) {
            throw new Error(`seed ${s} ${period} ${unit}: ${(e as Error).message}`);
          }
        }
      }
    }
  });
});

describe("effort, structure and variety comments", () => {
  // Hand-built API workouts with RPE, supersets and a routine id.
  function api(daysAgo: number, opts: { rpe?: number; superset?: boolean; routine?: string; exercises?: string[]; hour?: number } = {}): ApiWorkout {
    const start = new Date(NOW - daysAgo * DAY);
    start.setUTCHours(opts.hour ?? 10, 0, 0, 0);
    const ids = opts.exercises ?? ["BENCH", "ROW", "SQUAT", "PRESS"];
    return {
      id: `x${daysAgo}-${Math.random()}`,
      title: "Upper",
      routine_id: opts.routine ?? null,
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + 50 * 60_000).toISOString(),
      exercises: ids.map((id, i) => ({
        title: TEMPLATES.find((t) => t.id === id)?.title ?? id,
        exercise_template_id: id,
        superset_id: opts.superset && i < 2 ? 0 : null,
        sets: Array.from({ length: 4 }, () => ({ type: "normal", weight_kg: 50, reps: 8, rpe: opts.rpe ?? null })),
      })),
    };
  }
  const history = (f: (d: number) => ApiWorkout) => [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26].map(f);
  const all = (r: Review) => r.comments.join(" ");

  it("reads RPE, ignoring sets without it and junk values", () => {
    const facts = computeFacts(normalize(history((d) => api(d, { rpe: 9.5 })), TEMPLATES), "week", NOW);
    expect(facts.avgRpe).toBeCloseTo(9.5);
    const junk = computeFacts(normalize(history((d) => api(d, { rpe: 42 })), TEMPLATES), "week", NOW);
    expect(junk.avgRpe).toBeNull();
    const none = computeFacts(normalize(history((d) => api(d)), TEMPLATES), "week", NOW);
    expect(none.avgRpe).toBeNull();
    expect(none.rpeMaxSets).toBe(0);
  });

  it("counts supersets only when two exercises share a group", () => {
    const f = computeFacts(normalize(history((d) => api(d, { superset: true })), TEMPLATES), "month", NOW);
    expect(f.supersetSessions).toBe(f.current.sessions);
    const lone = api(1);
    lone.exercises![0]!.superset_id = 0;
    expect(computeFacts(normalize([lone], TEMPLATES), "week", NOW).supersetSessions).toBe(0);
  });

  it("notices the same routine every time and low variety", () => {
    const ws = history((d) => api(d, { routine: "r1", exercises: ["BENCH", "CURL"] }));
    const f = computeFacts(normalize(ws, TEMPLATES), "month", NOW);
    expect(f.topRoutine).toEqual({ share: 1, sessions: f.current.sessions });
    expect(f.distinctExercises).toBe(2);
    const r = review(ws, "month");
    assertClean(r);
  });

  it("all new rules produce clean text when they fire together", () => {
    for (const period of ["week", "month"] as const) {
      for (const unit of ["kg", "lb"] as const) {
        const ws = history((d) => api(d, { rpe: 10, superset: true, routine: "r1", exercises: ["BENCH", "ROW", "SQUAT", "PRESS", "CURL", "PLANK", "PULLUP", "RUN"] }));
        const r = review(ws, period, unit);
        assertClean(r);
        expect(all(r)).not.toBe("");
      }
    }
  });
});
