// A fictional employee, so people with an empty Hevy account (and visitors who have
// not connected yet) can still see what a review looks like. Built from synthetic
// workouts through the same engine as real reviews; always labeled as a sample.

import { computeFacts, normalize, type ApiTemplate, type ApiWorkout, type PeriodKind } from "./review/facts";
import { buildReview, type Review } from "./review/review";

const DAY = 86_400_000;

const TEMPLATES: ApiTemplate[] = [
  { id: "bench", title: "Bench Press (Barbell)", type: "weight_reps", primary_muscle_group: "chest" },
  { id: "incline", title: "Incline Dumbbell Press", type: "weight_reps", primary_muscle_group: "chest" },
  { id: "fly", title: "Cable Fly", type: "weight_reps", primary_muscle_group: "chest" },
  { id: "curl", title: "Bicep Curl (Dumbbell)", type: "weight_reps", primary_muscle_group: "biceps" },
  { id: "pushdown", title: "Triceps Pushdown", type: "weight_reps", primary_muscle_group: "triceps" },
  { id: "lateral", title: "Lateral Raise (Dumbbell)", type: "weight_reps", primary_muscle_group: "shoulders" },
  { id: "pulldown", title: "Lat Pulldown (Cable)", type: "weight_reps", primary_muscle_group: "lats" },
  { id: "squat", title: "Squat (Barbell)", type: "weight_reps", primary_muscle_group: "quadriceps" },
  { id: "plank", title: "Plank", type: "duration", primary_muscle_group: "abdominals" },
];

type Plan = [id: string, sets: number, kg: number, reps: number];

// Monday/Wednesday/Friday chest-and-arms, squats abandoned ten weeks ago, long breaks,
// default workout titles, and a bench PR this week.
function history(now: number): ApiWorkout[] {
  const out: ApiWorkout[] = [];
  const weeks = 16;
  for (let w = weeks; w >= 0; w--) {
    for (const [dow, hour] of [[0, 7], [2, 19], [4, 22]] as const) {
      const daysAgo = w * 7 + (6 - dow * 1.5);
      if (daysAgo < 0.5) continue;
      // Attendance dropped this week: only two sessions.
      if (w === 0 && dow === 4) continue;
      const start = new Date(now - daysAgo * DAY);
      start.setHours(hour, 10, 0, 0);
      const progress = (weeks - w) / weeks;
      const bench = Math.round((60 + progress * 10) / 2.5) * 2.5 + (w === 0 && dow === 0 ? 5 : 0);
      const plan: Plan[] = [
        ["bench", 4, bench, 6],
        ["incline", 3, 26, 10],
        ["fly", 3, 18, 12],
        ["curl", 4, 14, 10],
        ["pushdown", 3, 30, 12],
        ["lateral", 3, 8, 15],
      ];
      if (dow === 2) plan.push(["pulldown", 3, 50, 10]);
      if (w >= 10 && dow === 4) plan.push(["squat", 3, 70, 8]);
      if (w % 3 === 0 && dow === 0) plan.push(["plank", 2, 0, 0]);
      const sets = plan.reduce((n, p) => n + p[1], 0);
      const minutes = Math.round(sets * 4.8);
      out.push({
        id: `sample-${w}-${dow}`,
        title: dow === 0 ? "Morning Workout" : dow === 2 ? "Evening Workout" : "Chest (again)",
        start_time: start.toISOString(),
        end_time: new Date(start.getTime() + minutes * 60_000).toISOString(),
        exercises: plan.map(([id, n, kg, reps]) => ({
          title: TEMPLATES.find((t) => t.id === id)!.title,
          exercise_template_id: id,
          sets: [
            ...(id === "bench" ? [{ type: "warmup", weight_kg: 40, reps: 10 }] : []),
            ...Array.from({ length: n }, () =>
              id === "plank" ? { type: "normal", duration_seconds: 45 } : { type: "normal", weight_kg: kg, reps },
            ),
          ],
        })),
      });
    }
  }
  return out;
}

export const SAMPLE_HANDLE = "Pat Sample (fictional)";

export function sampleReviews(now = Date.now()): Record<PeriodKind, Review> {
  const all = normalize(history(now), TEMPLATES);
  const user = { id: "sample-employee-0001", username: "pat_sample" };
  const make = (period: PeriodKind) => {
    const r = buildReview({ facts: computeFacts(all, period, now), unit: "kg", user });
    return { ...r, employee: { ...r.employee, handle: SAMPLE_HANDLE } };
  };
  return { week: make("week"), month: make("month") };
}
