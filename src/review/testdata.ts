// Shared synthetic Hevy data for tests.
import type { ApiTemplate, ApiWorkout } from "./facts";

export const DAY = 86_400_000;
export const NOW = Date.parse("2026-12-24T12:00:00Z");

export const TEMPLATES: ApiTemplate[] = [
  { id: "BENCH", title: "Bench Press (Barbell)", type: "weight_reps", primary_muscle_group: "chest" },
  { id: "SQUAT", title: "Squat (Barbell)", type: "weight_reps", primary_muscle_group: "quadriceps" },
  { id: "ROW", title: "Bent Over Row (Barbell)", type: "weight_reps", primary_muscle_group: "upper_back" },
  { id: "CURL", title: "Bicep Curl (Dumbbell)", type: "weight_reps", primary_muscle_group: "biceps" },
  { id: "PRESS", title: "Overhead Press (Barbell)", type: "weight_reps", primary_muscle_group: "shoulders" },
  { id: "PLANK", title: "Plank", type: "duration", primary_muscle_group: "abdominals" },
  { id: "PULLUP", title: "Pull Up", type: "bodyweight_reps", primary_muscle_group: "lats" },
  { id: "ASSIST", title: "Pull Up (Assisted)", type: "bodyweight_assisted_reps", primary_muscle_group: "lats" },
  { id: "RUN", title: "Running", type: "distance_duration", primary_muscle_group: "cardio" },
];

export type Ex = [id: string, sets: number, kg: number, reps: number, extra?: { warmup?: number; seconds?: number; meters?: number; kind?: string }];

let seq = 0;
export function workout(daysAgo: number, exercises: Ex[], opts: { minutes?: number; title?: string; hour?: number } = {}): ApiWorkout {
  const startDate = new Date(NOW - daysAgo * DAY);
  if (opts.hour !== undefined) startDate.setUTCHours(opts.hour, 0, 0, 0);
  const start = startDate.getTime();
  return {
    id: `w${++seq}`,
    title: opts.title ?? "Push Day",
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + (opts.minutes ?? 60) * 60_000).toISOString(),
    exercises: exercises.map(([id, n, kg, reps, extra]) => ({
      title: TEMPLATES.find((t) => t.id === id)?.title ?? id,
      exercise_template_id: id,
      sets: [
        ...Array.from({ length: extra?.warmup ?? 0 }, () => ({ type: "warmup", weight_kg: kg / 2, reps })),
        ...Array.from({ length: n }, () => ({
          type: extra?.kind ?? "normal",
          weight_kg: kg || null,
          reps: reps || null,
          duration_seconds: extra?.seconds ?? null,
          distance_meters: extra?.meters ?? null,
        })),
      ],
    })),
  };
}


// Small deterministic PRNG so failures are reproducible.
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random but plausible-to-weird history, including empty ones. */
export function randomHistory(seed: number): ApiWorkout[] {
  const r = rng(seed);
  const ids = TEMPLATES.map((t) => t.id).concat(["CUSTOM1"]);
  const n = Math.floor(r() ** 2 * 120);
  const span = 1 + Math.floor(r() * 400);
  return Array.from({ length: n }, () =>
    workout(
      r() * span,
      Array.from({ length: 1 + Math.floor(r() * 5) }, () => [
        ids[Math.floor(r() * ids.length)]!,
        Math.floor(r() * 6),
        r() < 0.2 ? 0 : Math.round(r() * 200),
        r() < 0.1 ? 0 : Math.floor(r() * 20),
        { warmup: Math.floor(r() * 2), seconds: r() < 0.3 ? Math.floor(r() * 600) : undefined, kind: ["normal", "failure", "dropset", "normal"][Math.floor(r() * 4)] },
      ] as Ex),
      { minutes: r() < 0.1 ? 0 : Math.floor(r() * 200), title: r() < 0.5 ? "Morning Workout" : "Legs", hour: Math.floor(r() * 24) },
    ),
  );
}
