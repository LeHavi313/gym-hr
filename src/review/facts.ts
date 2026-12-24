// Turns raw Hevy workouts into plain numbers ("facts") for one review period.
// Pure functions only: no fetch, no DOM, no Date.now(). Everything is tested.

export type MuscleGroup =
  | "abdominals" | "shoulders" | "biceps" | "triceps" | "forearms" | "quadriceps" | "hamstrings"
  | "calves" | "glutes" | "abductors" | "adductors" | "lats" | "upper_back" | "traps" | "lower_back"
  | "chest" | "cardio" | "neck" | "full_body" | "other";

export interface ApiSet {
  type?: string | null;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  rpe?: number | null;
}
export interface ApiExercise {
  title?: string;
  exercise_template_id?: string;
  superset_id?: number | null;
  sets?: ApiSet[];
}
export interface ApiWorkout {
  id: string;
  title?: string | null;
  start_time: string;
  end_time?: string | null;
  routine_id?: string | null;
  exercises?: ApiExercise[];
}
export interface ApiTemplate {
  id: string;
  title?: string;
  type?: string;
  primary_muscle_group?: string;
  secondary_muscle_groups?: string[];
}

export interface WorkSet {
  kind: "normal" | "warmup" | "dropset" | "failure";
  kg: number;
  reps: number;
  seconds: number;
  meters: number;
  rpe: number; // 0 = not logged
}
export interface Exercise {
  id: string;
  title: string;
  muscle: MuscleGroup;
  type: string;
  superset: number | null;
  sets: WorkSet[];
}
export interface Workout {
  id: string;
  title: string;
  start: number; // epoch ms
  minutes: number;
  routineId: string | null;
  exercises: Exercise[];
}

export type DepartmentId = "chest" | "back" | "shoulders" | "arms" | "legs" | "core" | "cardio";

export const DEPARTMENT_OF: Partial<Record<MuscleGroup, DepartmentId>> = {
  chest: "chest",
  lats: "back", upper_back: "back", traps: "back", lower_back: "back",
  shoulders: "shoulders", neck: "shoulders",
  biceps: "arms", triceps: "arms", forearms: "arms",
  quadriceps: "legs", hamstrings: "legs", glutes: "legs", calves: "legs", abductors: "legs", adductors: "legs",
  abdominals: "core",
  cardio: "cardio",
};

// What a reasonably balanced strength program spends per department (share of working sets).
// A deliberately simple yardstick, stated in the UI as such.
export const EXPECTED_SHARE: Record<Exclude<DepartmentId, "cardio">, number> = {
  chest: 0.15, back: 0.2, shoulders: 0.12, arms: 0.15, legs: 0.28, core: 0.1,
};

const DAY = 86_400_000;
const MUSCLES = new Set<string>([
  "abdominals", "shoulders", "biceps", "triceps", "forearms", "quadriceps", "hamstrings", "calves", "glutes",
  "abductors", "adductors", "lats", "upper_back", "traps", "lower_back", "chest", "cardio", "neck", "full_body", "other",
]);
const SET_KINDS = new Set(["normal", "warmup", "dropset", "failure"]);
// Hevy's automatic names. Users who never rename workouts get a comment about it.
const DEFAULT_TITLE = /^(morning|afternoon|evening|night|midday|lunch)\s+workout\b/i;

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

export function normalize(workouts: ApiWorkout[], templates: ApiTemplate[]): Workout[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const out: Workout[] = [];
  for (const w of workouts) {
    const start = Date.parse(w.start_time);
    if (!Number.isFinite(start)) continue;
    const end = w.end_time ? Date.parse(w.end_time) : NaN;
    const minutes = Number.isFinite(end) && end > start ? Math.min((end - start) / 60_000, 24 * 60) : 0;
    const exercises: Exercise[] = (w.exercises ?? []).map((e) => {
      const t = e.exercise_template_id ? byId.get(e.exercise_template_id) : undefined;
      const muscle = t?.primary_muscle_group && MUSCLES.has(t.primary_muscle_group) ? (t.primary_muscle_group as MuscleGroup) : "other";
      return {
        id: e.exercise_template_id ?? e.title ?? "unknown",
        title: e.title ?? t?.title ?? "Unknown exercise",
        muscle,
        type: t?.type ?? "weight_reps",
        superset: typeof e.superset_id === "number" && Number.isFinite(e.superset_id) ? e.superset_id : null,
        sets: (e.sets ?? []).map((s) => ({
          kind: (SET_KINDS.has(s.type ?? "") ? s.type : "normal") as WorkSet["kind"],
          kg: num(s.weight_kg),
          reps: num(s.reps),
          seconds: num(s.duration_seconds),
          meters: num(s.distance_meters),
          rpe: num(s.rpe) <= 10 ? num(s.rpe) : 0,
        })),
      };
    });
    out.push({ id: w.id, title: (w.title ?? "").trim(), start, minutes, routineId: w.routine_id || null, exercises });
  }
  // Never trust API order.
  return out.sort((a, b) => a.start - b.start);
}

export type PeriodKind = "week" | "month";
export const PERIOD_DAYS: Record<PeriodKind, number> = { week: 7, month: 30 };

export interface PR {
  exercise: string;
  metric: "kg" | "reps";
  value: number;
  previous: number;
}

export interface DepartmentStat {
  id: DepartmentId;
  sets: number;
  share: number; // of strength working sets (cardio: sessions share)
  daysSince: number | null; // null = never trained
}

export interface PeriodTotals {
  sessions: number;
  workingSets: number;
  volumeKg: number;
  minutes: number;
}

export interface Facts {
  period: PeriodKind;
  now: number;
  periodStart: number;
  // all-time
  totalWorkouts: number;
  firstWorkout: number | null;
  lastWorkout: number | null;
  // this period vs baseline (baseline scaled to one period length; null when there is no history before)
  current: PeriodTotals;
  baseline: PeriodTotals | null;
  // detail for this period
  minutesPerSet: number | null;
  longestMinutes: number;
  departments: DepartmentStat[];
  topExercise: { title: string; sets: number } | null;
  prs: PR[];
  warmupSets: number;
  failureSets: number;
  dropSets: number;
  weekendSessions: number;
  lateSessions: number; // started at 21:00 or later
  earlySessions: number; // started before 07:00
  defaultTitleShare: number; // 0..1 of this period's sessions
  commonDefaultTitle: string | null;
  cardioOnlySessions: number;
  avgRpe: number | null; // null when fewer than 5 working sets have an RPE
  rpeMaxSets: number; // working sets logged at RPE 10
  supersetSessions: number; // sessions with 2+ exercises sharing a superset group
  topRoutine: { share: number; sessions: number } | null; // most-used routine this period
  mondaySessions: number;
  fridaySessions: number;
  distinctExercises: number;
  exercisesPerSession: number;
  // all-time patterns
  weekStreak: number; // consecutive 7-day blocks with a workout, ending now
  gapBeforePeriodDays: number | null; // days between the last workout before the period and the first in it
  ghosted: { title: string; sessions: number; daysSince: number } | null;
}

const isWorking = (s: WorkSet) => s.kind !== "warmup";

function totals(ws: Workout[]): PeriodTotals {
  let workingSets = 0, volumeKg = 0, minutes = 0;
  for (const w of ws) {
    minutes += w.minutes;
    for (const e of w.exercises) {
      for (const s of e.sets) {
        if (!isWorking(s)) continue;
        workingSets++;
        // Assisted exercises log assistance, not load.
        if (e.type !== "bodyweight_assisted_reps") volumeKg += s.kg * s.reps;
      }
    }
  }
  return { sessions: ws.length, workingSets, volumeKg, minutes };
}

function scale(t: PeriodTotals, factor: number): PeriodTotals {
  return { sessions: t.sessions * factor, workingSets: t.workingSets * factor, volumeKg: t.volumeKg * factor, minutes: t.minutes * factor };
}

export function computeFacts(all: Workout[], period: PeriodKind, now: number): Facts {
  const days = PERIOD_DAYS[period];
  const periodStart = now - days * DAY;
  const past = all.filter((w) => w.start <= now);
  const inPeriod = past.filter((w) => w.start > periodStart);
  const before = past.filter((w) => w.start <= periodStart);

  // Baseline: week = previous 28 days averaged per week; month = previous 30 days.
  const baselineDays = period === "week" ? 28 : 30;
  const baselineWs = before.filter((w) => w.start > periodStart - baselineDays * DAY);
  const baseline = before.length > 0 ? scale(totals(baselineWs), days / baselineDays) : null;

  const current = totals(inPeriod);

  // Departments
  const deptSets = new Map<DepartmentId, number>();
  const lastByDept = new Map<DepartmentId, number>();
  for (const w of past) {
    for (const e of w.exercises) {
      const d = DEPARTMENT_OF[e.muscle];
      if (!d) continue;
      if (e.sets.some(isWorking)) lastByDept.set(d, Math.max(lastByDept.get(d) ?? 0, w.start));
    }
  }
  for (const w of inPeriod) {
    for (const e of w.exercises) {
      const d = DEPARTMENT_OF[e.muscle];
      if (!d) continue;
      deptSets.set(d, (deptSets.get(d) ?? 0) + e.sets.filter(isWorking).length);
    }
  }
  const strengthSets = [...deptSets].filter(([d]) => d !== "cardio").reduce((a, [, n]) => a + n, 0);
  const cardioSessions = inPeriod.filter((w) => w.exercises.some((e) => e.muscle === "cardio")).length;
  const departments: DepartmentStat[] = (["chest", "back", "shoulders", "arms", "legs", "core", "cardio"] as DepartmentId[]).map((id) => {
    const sets = deptSets.get(id) ?? 0;
    const last = lastByDept.get(id);
    return {
      id,
      sets,
      share: id === "cardio" ? (inPeriod.length ? cardioSessions / inPeriod.length : 0) : strengthSets ? sets / strengthSets : 0,
      daysSince: last === undefined ? null : Math.floor((now - last) / DAY),
    };
  });

  // Top exercise this period
  const setsByExercise = new Map<string, number>();
  for (const w of inPeriod) for (const e of w.exercises) setsByExercise.set(e.title, (setsByExercise.get(e.title) ?? 0) + e.sets.filter(isWorking).length);
  const top = [...setsByExercise].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  // PRs: heaviest working set (weighted types) or most reps in a set (rep-only types), vs all history before the period.
  const prs: PR[] = [];
  const best = (ws: Workout[], id: string, metric: "kg" | "reps") => {
    let m = 0;
    for (const w of ws) for (const e of w.exercises) if (e.id === id) for (const s of e.sets) if (isWorking(s) && s.reps > 0) m = Math.max(m, metric === "kg" ? s.kg : s.reps);
    return m;
  };
  const seen = new Map<string, Exercise>();
  for (const w of inPeriod) for (const e of w.exercises) if (!seen.has(e.id)) seen.set(e.id, e);
  for (const [id, e] of seen) {
    if (e.type === "bodyweight_assisted_reps" || e.muscle === "cardio") continue;
    const metric: "kg" | "reps" = e.type === "reps_only" || e.type === "bodyweight_reps" ? "reps" : "kg";
    const value = best(inPeriod, id, metric);
    const previous = best(before, id, metric);
    if (value > 0 && previous > 0 && value > previous) prs.push({ exercise: e.title, metric, value, previous });
  }
  prs.sort((a, b) => b.value / b.previous - a.value / a.previous);

  // Set kinds, timing
  let warmupSets = 0, failureSets = 0, dropSets = 0;
  for (const w of inPeriod) for (const e of w.exercises) for (const s of e.sets) {
    if (s.kind === "warmup") warmupSets++;
    else if (s.kind === "failure") failureSets++;
    else if (s.kind === "dropset") dropSets++;
  }
  const local = (t: number) => new Date(t);
  const weekendSessions = inPeriod.filter((w) => [0, 6].includes(local(w.start).getDay())).length;
  const lateSessions = inPeriod.filter((w) => local(w.start).getHours() >= 21).length;
  const earlySessions = inPeriod.filter((w) => local(w.start).getHours() < 7).length;

  const defaults = inPeriod.filter((w) => DEFAULT_TITLE.test(w.title));
  const titleCount = new Map<string, number>();
  for (const w of defaults) titleCount.set(w.title, (titleCount.get(w.title) ?? 0) + 1);
  const commonDefaultTitle = [...titleCount].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const cardioOnlySessions = inPeriod.filter((w) => w.exercises.length > 0 && w.exercises.every((e) => e.muscle === "cardio")).length;

  const timed = inPeriod.filter((w) => w.minutes > 0);
  const timedSets = timed.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.length, 0), 0);
  const minutesPerSet = timedSets >= 5 ? timed.reduce((a, w) => a + w.minutes, 0) / timedSets : null;

  // Effort, structure, variety
  const rpes = inPeriod.flatMap((w) => w.exercises.flatMap((e) => e.sets.filter((s) => isWorking(s) && s.rpe > 0).map((s) => s.rpe)));
  const avgRpe = rpes.length >= 5 ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
  const rpeMaxSets = rpes.filter((r) => r >= 10).length;
  const supersetSessions = inPeriod.filter((w) => {
    const groups = new Map<number, number>();
    for (const e of w.exercises) if (e.superset !== null) groups.set(e.superset, (groups.get(e.superset) ?? 0) + 1);
    return [...groups.values()].some((n) => n >= 2);
  }).length;
  const routineCount = new Map<string, number>();
  for (const w of inPeriod) if (w.routineId) routineCount.set(w.routineId, (routineCount.get(w.routineId) ?? 0) + 1);
  const topRoutineN = Math.max(0, ...routineCount.values());
  const distinctExercises = new Set(inPeriod.flatMap((w) => w.exercises.map((e) => e.id))).size;
  const exercisesPerSession = inPeriod.length ? inPeriod.reduce((a, w) => a + w.exercises.length, 0) / inPeriod.length : 0;

  // Streak of 7-day blocks ending now
  let weekStreak = 0;
  for (let k = 0; ; k++) {
    const hi = now - k * 7 * DAY, lo = hi - 7 * DAY;
    if (past.some((w) => w.start > lo && w.start <= hi)) weekStreak++;
    else break;
  }

  const lastBefore = before.at(-1);
  const firstIn = inPeriod[0];
  const gapBeforePeriodDays = lastBefore && firstIn ? Math.floor((firstIn.start - lastBefore.start) / DAY) : null;

  // Ghosted: an exercise done in 5+ sessions that has not been seen for 60+ days. Pick the most loyal one.
  const history = new Map<string, { title: string; sessions: number; last: number }>();
  for (const w of past) {
    for (const e of new Map(w.exercises.map((x) => [x.id, x])).values()) {
      const h = history.get(e.id) ?? { title: e.title, sessions: 0, last: 0 };
      h.sessions++;
      h.last = Math.max(h.last, w.start);
      h.title = e.title;
      history.set(e.id, h);
    }
  }
  const ghost = [...history.values()]
    .filter((h) => h.sessions >= 5 && now - h.last >= 60 * DAY)
    .sort((a, b) => b.sessions - a.sessions || a.last - b.last)[0];

  return {
    period,
    now,
    periodStart,
    totalWorkouts: past.length,
    firstWorkout: past[0]?.start ?? null,
    lastWorkout: past.at(-1)?.start ?? null,
    current,
    baseline,
    minutesPerSet,
    longestMinutes: Math.max(0, ...inPeriod.map((w) => w.minutes)),
    departments,
    topExercise: top ? { title: top[0], sets: top[1] } : null,
    prs,
    warmupSets,
    failureSets,
    dropSets,
    weekendSessions,
    lateSessions,
    earlySessions,
    defaultTitleShare: inPeriod.length ? defaults.length / inPeriod.length : 0,
    commonDefaultTitle,
    cardioOnlySessions,
    avgRpe,
    rpeMaxSets,
    supersetSessions,
    topRoutine: topRoutineN > 0 ? { share: topRoutineN / inPeriod.length, sessions: topRoutineN } : null,
    mondaySessions: inPeriod.filter((w) => local(w.start).getDay() === 1).length,
    fridaySessions: inPeriod.filter((w) => local(w.start).getDay() === 5).length,
    distinctExercises,
    exercisesPerSession,
    weekStreak,
    gapBeforePeriodDays,
    ghosted: ghost ? { title: ghost.title, sessions: ghost.sessions, daysSince: Math.floor((now - ghost.last) / DAY) } : null,
  };
}
