// Turns facts into the performance review document. Fixed templates, no AI.
// Every number shown comes from the user's own Hevy data.

import { EXPECTED_SHARE, PERIOD_DAYS, type DepartmentId, type Facts, type PeriodKind, type PeriodTotals } from "./facts";

export type Unit = "kg" | "lb";
export type RatingCode = "exceeds" | "meets" | "needs" | "pip" | "na";
export type Status = "onboarding" | "probation" | "no_show" | "active";

export interface Kpi {
  name: string;
  value: string;
  comparison: string;
  rating: string;
  code: RatingCode;
}
export interface DepartmentLine {
  name: string;
  detail: string;
  rating: string;
  code: RatingCode;
}
export interface Review {
  period: PeriodKind;
  title: string;
  dateRange: string;
  status: Status;
  employee: { handle: string; jobTitle: string; employeeId: string; tenure: string; department: string };
  overall: { label: string; code: RatingCode; summary: string };
  kpis: Kpi[];
  departments: DepartmentLine[];
  comments: string[];
  award: { title: string; text: string } | null;
  goals: string[];
  footnote: string;
}

export interface ReviewInput {
  facts: Facts;
  unit: Unit;
  user: { id: string; username: string };
}

const LB_PER_KG = 2.20462;
const DAY = 86_400_000;

export const DEPARTMENT_NAME: Record<DepartmentId, string> = {
  chest: "Chest (Sales)",
  back: "Back (Back Office)",
  shoulders: "Shoulders (Middle Management)",
  arms: "Arms (Marketing)",
  legs: "Legs (Facilities)",
  core: "Core (Compliance)",
  cardio: "Cardio (Wellness Committee)",
};
const DEPARTMENT_SHORT: Record<DepartmentId, string> = {
  chest: "Chest", back: "Back", shoulders: "Shoulders", arms: "Arms", legs: "Legs", core: "Core", cardio: "Cardio",
};

const RATING_LABEL: Record<RatingCode, string> = {
  exceeds: "Exceeds expectations",
  meets: "Meets expectations",
  needs: "Needs improvement",
  pip: "Performance Improvement Plan",
  na: "Not rated",
};

// ---------- formatting ----------

const int = (n: number) => Math.round(n).toLocaleString("en-US");
const one = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const pct = (n: number) => `${Math.round(n * 100)}%`;
const plural = (n: number, word: string, many = `${word}s`) => `${int(n)} ${Math.round(n) === 1 ? word : many}`;

export function weight(kg: number, unit: Unit, decimals = false): string {
  const v = unit === "lb" ? kg * LB_PER_KG : kg;
  return `${decimals ? one(v) : int(v)} ${unit}`;
}

function shortDate(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function longDate(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function tenure(first: number | null, now: number): string {
  if (first === null) return "Starts today";
  const months = Math.max(0, Math.floor((now - first) / (30.44 * DAY)));
  const since = new Date(first).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  if (months < 1) return `Since ${since} (new hire)`;
  const y = Math.floor(months / 12), m = months % 12;
  const parts = [y ? plural(y, "year") : "", m ? plural(m, "month") : ""].filter(Boolean).join(", ");
  return `Since ${since} (${parts})`;
}

// ---------- deterministic variety ----------
// Same user, same period, same week: same review. Next week: different lines.

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function picker(seed: string) {
  return <T>(key: string, options: readonly T[]): T => options[hash(`${seed}|${key}`) % options.length]!;
}

// ---------- ratings ----------

function ratio(current: number, base: number | undefined): number | null {
  if (base === undefined) return null;
  if (base <= 0) return current > 0 ? Infinity : null;
  return current / base;
}
function rateRatio(r: number | null): RatingCode {
  if (r === null) return "na";
  if (r >= 1.15) return "exceeds";
  if (r >= 0.85) return "meets";
  if (r >= 0.5) return "needs";
  return "pip";
}
function compare(current: number, base: number | undefined, label: string): string {
  const r = ratio(current, base);
  if (r === null) return "No prior record";
  if (r === Infinity) return `New initiative (0 ${label})`;
  const change = r - 1;
  if (Math.abs(change) < 0.05) return `Flat vs ${label}`;
  return `${change > 0 ? "+" : "−"}${pct(Math.abs(change))} vs ${label}`;
}

const JOB_LEVELS: [number, string][] = [
  [5, "Intern"], [25, "Junior Associate"], [100, "Associate"], [250, "Senior Associate"],
  [500, "Principal"], [1000, "Distinguished Fellow"], [Infinity, "Chief Iron Officer"],
];

// ---------- main ----------

export function buildReview({ facts: f, unit, user }: ReviewInput): Review {
  const periodKey = Math.floor(f.now / (PERIOD_DAYS[f.period] * DAY));
  const pick = picker(`${user.id}|${f.period}|${periodKey}`);
  const baseLabel = f.period === "week" ? "4-week avg" : "previous 30 days";
  const periodWord = f.period === "week" ? "week" : "month";
  const title = f.period === "week" ? "Weekly 1:1" : "Monthly Performance Review";
  const dateRange = `${shortDate(f.periodStart + DAY)} – ${longDate(f.now)}`;
  const c = f.current, b = f.baseline ?? undefined;

  const status: Status =
    f.totalWorkouts === 0 ? "onboarding" : f.totalWorkouts < 5 ? "probation" : c.sessions === 0 ? "no_show" : "active";

  const strength = f.departments.filter((d) => d.id !== "cardio");
  const topDept = [...strength].sort((a, b2) => b2.sets - a.sets)[0];
  const level = JOB_LEVELS.find(([max]) => f.totalWorkouts < max)![1];
  const department = topDept && topDept.sets > 0 ? DEPARTMENT_NAME[topDept.id] : "General Operations";
  const jobTitle = topDept && topDept.sets > 0 && level !== "Intern" ? `${level}, ${DEPARTMENT_SHORT[topDept.id]} Division` : level;

  const employee = {
    handle: user.username ? `@${user.username}` : "New employee",
    jobTitle,
    employeeId: (user.id.replace(/-/g, "").slice(0, 8) || "00000000").toUpperCase(),
    tenure: tenure(f.firstWorkout, f.now),
    department,
  };

  if (status === "onboarding") return onboarding(f, title, dateRange, employee);

  // KPIs
  const kpis: Kpi[] = [];
  const kpi = (name: string, value: string, cur: number, base: number | undefined, label: string, override?: RatingCode) => {
    const code = status === "probation" ? "na" : override ?? rateRatio(ratio(cur, base));
    kpis.push({ name, value, comparison: compare(cur, base, label), rating: status === "probation" ? "On probation" : RATING_LABEL[code], code });
  };
  kpi("Attendance", plural(c.sessions, "session"), c.sessions, b?.sessions, baseLabel);
  kpi("Output", `${weight(c.volumeKg, unit)} lifted`, c.volumeKg, b?.volumeKg, baseLabel);
  kpi("Workload", plural(c.workingSets, "working set"), c.workingSets, b?.workingSets, baseLabel);

  const prCount = f.prs.length;
  kpis.push({
    name: "Deliverables",
    value: plural(prCount, "personal record"),
    comparison: f.baseline ? "vs your entire history" : "No prior record",
    rating: status === "probation" ? "On probation" : prCount >= 3 ? RATING_LABEL.exceeds : prCount >= 1 ? RATING_LABEL.meets : "Nothing shipped",
    code: status === "probation" ? "na" : prCount >= 3 ? "exceeds" : prCount >= 1 ? "meets" : "needs",
  });

  if (f.minutesPerSet !== null) {
    const mps = f.minutesPerSet;
    const [rating, code]: [string, RatingCode] =
      mps > 4.5 ? ["Extended breaks", "needs"] : mps < 1.5 ? ["Suspiciously efficient", "meets"] : ["Meets expectations", "meets"];
    const prob = status === "probation";
    kpis.push({ name: "Time management", value: `${one(mps)} min per set`, comparison: `${plural(c.minutes, "minute")} in meetings`, rating: prob ? "On probation" : rating, code: prob ? "na" : code });
  }

  // Departments
  const departments: DepartmentLine[] = f.departments.map((d) => {
    const name = DEPARTMENT_NAME[d.id];
    if (d.id === "cardio") {
      if (d.sets === 0) return { name, detail: d.daysSince === null ? "No record of attendance, ever" : `Last seen ${plural(d.daysSince, "day")} ago`, rating: "Did not attend", code: "pip" };
      return { name, detail: `${plural(d.sets, "set")}, in ${pct(d.share)} of sessions`, rating: d.share >= 0.3 ? RATING_LABEL.meets : "Occasional appearance", code: d.share >= 0.3 ? "meets" : "needs" };
    }
    if (d.sets === 0) {
      return {
        name,
        detail: d.daysSince === null ? "Position never filled" : `No contact for ${plural(d.daysSince, "day")}`,
        rating: RATING_LABEL.pip,
        code: "pip",
      };
    }
    const r = d.share / EXPECTED_SHARE[d.id];
    const code: RatingCode = r > 1.8 ? "exceeds" : r >= 0.7 ? "meets" : r >= 0.35 ? "needs" : "pip";
    const rating = r > 1.8 ? "Exceeds (favoritism suspected)" : RATING_LABEL[code];
    return { name, detail: `${plural(d.sets, "set")}, ${pct(d.share)} of workload`, rating, code };
  });

  // Overall
  const attendance = ratio(c.sessions, b?.sessions);
  let overallCode: RatingCode;
  if (status === "probation") overallCode = "na";
  else if (status === "no_show") overallCode = "pip";
  else if (attendance === null) overallCode = prCount > 0 ? "exceeds" : "meets";
  else {
    overallCode = rateRatio(attendance);
    if (prCount >= 2 && overallCode !== "exceeds") overallCode = overallCode === "pip" ? "needs" : overallCode === "needs" ? "meets" : "exceeds";
  }
  const overall = {
    code: overallCode,
    label: status === "probation" ? "Probation review" : RATING_LABEL[overallCode],
    summary: overallSummary(status, overallCode, periodWord, pick),
  };

  const comments = managerComments(f, unit, pick, periodWord, status);
  const goals = buildGoals(f, pick, status);
  const award = buildAward(f, unit, periodWord);

  return {
    period: f.period,
    title,
    dateRange,
    status,
    employee,
    overall,
    kpis,
    departments,
    comments,
    award,
    goals,
    footnote:
      (status === "probation" ? `Probation: full ratings start at 5 workouts on file (you have ${f.totalWorkouts}). ` : "") +
      "Comparisons use your own Hevy history. Department targets are a simple balanced-program yardstick, not medical advice. Warm-up sets are excluded from workload.",
  };
}

function onboarding(f: Facts, title: string, dateRange: string, employee: Review["employee"]): Review {
  return {
    period: f.period,
    title,
    dateRange,
    status: "onboarding",
    employee: { ...employee, jobTitle: "New hire", department: "Unassigned" },
    overall: {
      code: "na",
      label: "Onboarding",
      summary: "Welcome aboard. Your employee file is empty, which HR finds both peaceful and suspicious. Log your first workout in Hevy and your first review will be ready here.",
    },
    kpis: [],
    departments: [],
    comments: [],
    award: null,
    goals: [
      "Log one workout in Hevy. Any workout. HR is not picky yet.",
      "Pick a gym name for your workouts. 'Morning Workout' is fine for now.",
      "Come back after your first session for your probation review.",
    ],
    footnote: "Gym HR only reads your Hevy data. Nothing is stored on our side.",
  };
}

type Pick = ReturnType<typeof picker>;

function overallSummary(status: Status, code: RatingCode, period: string, pick: Pick): string {
  if (status === "probation") {
    return pick("sum-prob", [
      "You are still on probation. HR has opened a file and is watching with cautious optimism.",
      "Too early for a full rating. Early signs suggest you know where the gym is.",
    ]);
  }
  if (status === "no_show") {
    return pick("sum-noshow", [
      `No sessions this ${period}. Your badge still works. We checked.`,
      `You did not attend a single meeting this ${period}. HR has printed your photo for the lobby, just in case.`,
    ]);
  }
  const lines: Record<RatingCode, string[]> = {
    exceeds: [
      `A strong ${period}. Leadership would like to take credit for it.`,
      `Outstanding ${period}. HR has been asked to keep this quiet so nobody else asks for a raise.`,
    ],
    meets: [
      `A solid ${period}. You did the job and nobody had to send a follow-up email.`,
      `You met expectations. In this economy, that is a compliment.`,
    ],
    needs: [
      `A quieter ${period} than usual. HR is not worried, but has started using the word "concerning" in meetings.`,
      `Below your usual standard. We are confident this was a scheduling issue and not a lifestyle.`,
    ],
    pip: [
      `Attendance dropped sharply this ${period}. A Performance Improvement Plan has been drafted, laminated and pinned to your fridge.`,
      `HR has noticed. HR is always noticing. Please see the goals section.`,
    ],
    na: ["Not rated."],
  };
  return pick(`sum-${code}`, lines[code]);
}

interface Candidate {
  score: number;
  text: string;
}

function managerComments(f: Facts, unit: Unit, pick: Pick, period: string, status: Status): string[] {
  const out: Candidate[] = [];
  const add = (score: number, key: string, options: string[]) => out.push({ score, text: pick(key, options) });
  const c = f.current, b = f.baseline;
  const dept = (id: DepartmentId) => f.departments.find((d) => d.id === id)!;
  const legs = dept("legs"), chest = dept("chest"), arms = dept("arms"), core = dept("core"), cardio = dept("cardio");
  const strengthSets = f.departments.filter((d) => d.id !== "cardio").reduce((a, d) => a + d.sets, 0);

  if (status === "no_show") {
    if (f.lastWorkout !== null) {
      const days = Math.floor((f.now - f.lastWorkout) / DAY);
      add(100, "noshow-last", [
        `Your last recorded meeting was ${plural(days, "day")} ago. Your locker has started a support group.`,
        `It has been ${plural(days, "day")} since your last session. The squat rack asked if you had left the company.`,
        `No sign of you for ${plural(days, "day")}. Your access badge has been quietly reassigned to an intern.`,
      ]);
    }
    if (f.weekStreak === 0 && f.totalWorkouts > 20) {
      add(60, "noshow-vet", [
        `With ${plural(f.totalWorkouts, "workout")} on file, you are too senior to ghost us like this.`,
        `${plural(f.totalWorkouts, "workout")} on record and none this ${period}. Even the coffee machine has asked about you.`,
      ]);
    }
  }

  // Department balance
  if (strengthSets >= 12) {
    if (legs.sets === 0) {
      add(95, "legs-zero", [
        legs.daysSince === null
          ? "Facilities (Legs) has never been invited to a meeting. HR has confirmed that you do, in fact, have legs."
          : `Facilities (Legs) has not been contacted in ${plural(legs.daysSince, "day")}. They are still holding the building up, unpaid.`,
        "Zero leg sets this period. Excluding an entire department from every meeting is a policy violation.",
        `Not one leg set this ${period}. Facilities keeps the whole building standing and would appreciate a thank-you.`,
      ]);
    } else if (legs.share < EXPECTED_SHARE.legs * 0.5) {
      add(70, "legs-low", [
        `Legs received ${pct(legs.share)} of your workload. The other ${pct(1 - legs.share)} was shared between departments that are visible in a T-shirt.`,
        `Facilities (Legs) got ${plural(legs.sets, "set")} this ${period}. They have asked HR whether this is personal.`,
        `Only ${pct(legs.share)} of sets went to Legs. Facilities filed a ticket, and you marked it low priority.`,
      ]);
    }
    if (chest.share > 0.3) {
      add(75, "chest-fav", [
        `Chest received ${pct(chest.share)} of all working sets. HR has opened an inquiry into favoritism.`,
        `${pct(chest.share)} of your effort went to Sales (Chest). Sales is thrilled. Everyone else is drafting an anonymous letter.`,
        `Sales (Chest) closed ${plural(chest.sets, "set")} this ${period}. Leadership worries the rest of the org chart is decorative.`,
      ]);
    }
    if (arms.share > 0.3) {
      add(72, "arms-fav", [
        `Marketing (Arms) took ${pct(arms.share)} of your workload. Great for the brand, less so for operations.`,
        `${pct(arms.share)} of all sets were arms. HR understands. HR has also seen the mirror selfies.`,
        `Arms got ${pct(arms.share)} of the budget. Strong branding, questionable infrastructure.`,
      ]);
    }
    if (core.sets === 0) {
      add(40, "core-zero", [
        "Compliance (Core) was not consulted once. Compliance is used to this, and is quietly documenting everything.",
        "Zero core sets. Nobody ever invites Compliance to anything, and Compliance remembers every time.",
      ]);
    }
  }

  // Attendance and output
  if (b && b.sessions > 0 && c.sessions > 0) {
    const r = c.sessions / b.sessions;
    if (r >= 1.3) {
      add(65, "att-up", [
        `Attendance is up ${pct(r - 1)} on your ${f.period === "week" ? "4-week average" : "previous 30 days"}. Please don't make it weird.`,
        `You showed up ${pct(r - 1)} more than usual. Your manager has noticed and is slightly scared.`,
        `${plural(c.sessions, "session")}, well above your usual ${one(b.sessions)}. HR is checking you have not been replaced by a more motivated twin.`,
      ]);
    } else if (r <= 0.6) {
      add(68, "att-down", [
        `Attendance is down ${pct(1 - r)}. HR has sent a calendar invite titled "Quick sync about the gym".`,
        `Down to ${plural(c.sessions, "session")} from about ${one(b.sessions)}. We hope everything is fine at home.`,
        `Attendance fell to ${plural(c.sessions, "session")}. Your gym bag has been handed in to lost and found.`,
      ]);
    }
  }
  if (b && b.volumeKg > 0 && c.volumeKg > 0) {
    const r = c.volumeKg / b.volumeKg;
    if (r >= 1.25) {
      add(55, "vol-up", [
        `Output is up ${pct(r - 1)}. You moved ${weight(c.volumeKg, unit)}, which is about ${int(c.volumeKg / 15)} office chairs at ${weight(15, unit)} each. Facilities wants them back.`,
        `Output is up ${pct(r - 1)}. Finance has asked where all this extra weight came from and whether it was in the budget.`,
      ]);
    }
  }
  if (c.volumeKg >= 10_000) {
    add(35, "vol-fun", [
      `Total output: ${weight(c.volumeKg, unit)}, roughly ${int(c.volumeKg / 19)} full water-cooler jugs (${weight(19, unit)} each). Hydration has never been this heavy.`,
      `You lifted ${weight(c.volumeKg, unit)} this ${period}, about ${int(c.volumeKg / 100)} office photocopiers at ${weight(100, unit)} each. None of them work either.`,
      `${weight(c.volumeKg, unit)} moved this ${period}: about ${int(c.volumeKg / 60)} full filing cabinets (${weight(60, unit)} each), most of them about you.`,
    ]);
  }

  // Deliverables
  const pr = f.prs[0];
  if (pr) {
    const val = pr.metric === "kg" ? weight(pr.value, unit, true) : plural(pr.value, "rep");
    const prev = pr.metric === "kg" ? weight(pr.previous, unit, true) : plural(pr.previous, "rep");
    add(80 + f.prs.length, "pr", [
      `New personal record on ${pr.exercise}: ${val}, up from ${prev}. Your manager has already described it as a team effort.`,
      `${pr.exercise} hit ${val}, beating your previous best of ${prev}. HR has added it to your file and to the company newsletter nobody reads.`,
      `${pr.exercise}: ${val}, a new best (previous: ${prev}). HR would like to schedule a celebration meeting that could have been an email.`,
    ]);
    if (f.prs.length >= 3) {
      add(60, "pr-many", [
        `${plural(f.prs.length, "personal record")} this ${period}. At this rate, HR will need a bigger filing cabinet.`,
        `${plural(f.prs.length, "personal record")} this ${period}. HR ran out of gold stars and is now using yellow sticky notes.`,
      ]);
    }
  } else if (b && c.sessions >= 2) {
    add(30, "pr-none", [
      "No new records this period, but you kept the lights on. Keeping the lights on is a valid career.",
      "Nothing shipped this period. Consistency without results is also known as middle management.",
      "No personal records this period. Your file says \"reliable\", which in HR language is a hug.",
    ]);
  }

  // Time management
  if (f.minutesPerSet !== null && f.minutesPerSet > 4.5) {
    add(66, "breaks", [
      `At ${one(f.minutesPerSet)} minutes per set, your breaks now outlast your meetings. Legal says that is technically lunch.`,
      `Average of ${one(f.minutesPerSet)} minutes per set. HR suspects at least part of that was spent on your phone, reviewing other people's performance.`,
      `${one(f.minutesPerSet)} minutes per set. Your rest periods have been reclassified as part-time employment.`,
    ]);
  }
  if (f.longestMinutes >= 120) {
    add(50, "long", [
      `Your longest meeting ran ${plural(f.longestMinutes, "minute")}. Nothing productive has ever happened after minute 90 of a meeting.`,
      `One session lasted ${plural(f.longestMinutes, "minute")}. HR asks that future sessions come with an agenda and a hard stop.`,
    ]);
  } else if (c.sessions >= 2 && c.minutes / c.sessions < 30 && c.minutes > 0) {
    add(45, "short", [
      `Average meeting length: ${plural(c.minutes / c.sessions, "minute")}. Either very efficient or you left before the agenda.`,
      `Sessions averaged ${plural(c.minutes / c.sessions, "minute")}. Short, focused and slightly suspicious.`,
    ]);
  }

  // Effort (RPE)
  if (f.avgRpe !== null && f.avgRpe >= 9) {
    add(57, "rpe-high", [
      `Average RPE of ${one(f.avgRpe)}. HR asks that you stop rating every meeting as a crisis.`,
      `You rated your own effort ${one(f.avgRpe)} out of 10 on average. HR has never seen a self-assessment this dramatic.`,
    ]);
  } else if (f.avgRpe !== null && f.avgRpe <= 6.5) {
    add(54, "rpe-low", [
      `Average RPE of ${one(f.avgRpe)}. Comfortable. HR loves comfortable. Your muscles have filed a complaint about it.`,
      `Self-rated effort: ${one(f.avgRpe)} out of 10. Refreshingly honest. Concerningly relaxed.`,
    ]);
  }
  if (f.rpeMaxSets >= 3) {
    add(53, "rpe-max", [
      `${plural(f.rpeMaxSets, "set")} logged at RPE 10. HR has quietly checked where the defibrillator is.`,
      `${plural(f.rpeMaxSets, "set")} at maximum effort. Leadership loves passion, and Legal has asked for a waiver.`,
    ]);
  }

  // Structure and variety
  if (f.supersetSessions >= 2) {
    add(47, "superset", [
      `Supersets in ${plural(f.supersetSessions, "session")}. Back-to-back meetings with no break: very startup of you.`,
      `You paired exercises in ${plural(f.supersetSessions, "session")}. HR runs a whole training on why multitasking does not work. You skipped it.`,
    ]);
  }
  if (f.topRoutine && c.sessions >= 3 && f.topRoutine.share >= 0.8) {
    add(59, "routine", [
      `The same routine in ${pct(f.topRoutine.share)} of sessions. Reliable, predictable and impossible to surprise.`,
      `You ran the same routine ${plural(f.topRoutine.sessions, "time")} this ${period}. HR has recommended you for a job in process automation.`,
    ]);
  }
  const manyExercises = f.period === "week" ? 15 : 30;
  if (f.distinctExercises >= manyExercises) {
    add(43, "variety-high", [
      `${int(f.distinctExercises)} different exercises this ${period}. HR cannot tell if this is curiosity or fear of commitment.`,
      `You tried ${int(f.distinctExercises)} different exercises. That is not a program, that is a job fair.`,
    ]);
  } else if (c.sessions >= 3 && f.distinctExercises > 0 && f.distinctExercises <= 3) {
    add(49, "variety-low", [
      `Only ${plural(f.distinctExercises, "exercise")} all ${period}. Specialization is a career path, technically.`,
      `${plural(f.distinctExercises, "exercise")}, on repeat. HR admires the focus and would like to introduce you to the rest of the gym.`,
    ]);
  }
  if (f.exercisesPerSession >= 8) {
    add(41, "agenda", [
      `An average of ${one(f.exercisesPerSession)} exercises per session. That is not an agenda, that is a conference.`,
      `${one(f.exercisesPerSession)} exercises per meeting on average. Nobody has ever read an agenda that long.`,
    ]);
  }

  // Habits
  if (c.sessions >= 2 && f.defaultTitleShare >= 0.6 && f.commonDefaultTitle) {
    add(58, "titles", [
      `${pct(f.defaultTitleShare)} of your meetings were called "${f.commonDefaultTitle}". Please use more descriptive calendar invites.`,
      `"${f.commonDefaultTitle}" again. HR has seen more creative names on printer error messages.`,
      `Workout naming: "${f.commonDefaultTitle}" for ${pct(f.defaultTitleShare)} of sessions. Marketing has offered to help, free of charge.`,
    ]);
  }
  if (f.lateSessions >= 1) {
    add(48, "late", [
      `${plural(f.lateSessions, "session")} started after 9 pm. HR does not pay overtime, and neither do your joints.`,
      `${plural(f.lateSessions, "session")} after 9 pm. The gym is not a nightclub, however good the lighting is.`,
    ]);
  }
  if (f.earlySessions >= 1) {
    add(46, "early", [
      `${plural(f.earlySessions, "session")} started before 7 am. The security guard has asked who you are.`,
      `${plural(f.earlySessions, "session")} before 7 am. You have now seen the cleaning crew more often than your colleagues.`,
    ]);
  }
  if (f.weekendSessions >= 2) {
    add(42, "weekend", [
      `${plural(f.weekendSessions, "weekend session")}. Working weekends is not required, but it has been noted in your file with a small gold star.`,
      `${plural(f.weekendSessions, "weekend session")}. HR legally cannot ask you to do this, which makes it more impressive.`,
    ]);
  }
  const mondays = f.period === "week" ? 1 : 3;
  if (f.mondaySessions >= mondays && c.sessions >= 2) {
    add(37, "monday", [
      f.period === "week"
        ? "You trained on Monday. HR assumes you also enjoy reply-all and the quarterly kickoff."
        : `${plural(f.mondaySessions, "Monday session")}. You treat the start of every week like a quarterly kickoff.`,
      f.period === "week"
        ? "A Monday session, on time. HR suspects you are the person who books 8 am meetings."
        : `${plural(f.mondaySessions, "Monday session")} this ${period}. HR suspects you are the person who books 8 am meetings.`,
    ]);
  }
  if (f.fridaySessions >= 1 && c.sessions >= 2) {
    add(34, "friday", [
      f.fridaySessions === 1
        ? "One session on a Friday, while everyone else left for drinks. HR respects it, quietly."
        : `${plural(f.fridaySessions, "Friday session")}, while everyone else left for drinks. HR respects it, quietly.`,
      "You trained on a Friday. HR has noted that your social calendar is fully available for team-building.",
    ]);
  }
  if (c.workingSets >= 15 && f.warmupSets === 0) {
    add(44, "warmup", [
      "No warm-up sets logged. Bold. HR is legally required to call it bold.",
      `${plural(c.workingSets, "working set")} and zero warm-ups. Straight into the meeting with no small talk. Efficient. Risky.`,
    ]);
  }
  if (f.failureSets >= 5) {
    add(40, "failure", [
      `${plural(f.failureSets, "set")} logged as failure. We appreciate this level of transparency about failure.`,
      `${plural(f.failureSets, "set")} taken to failure. In this company we call that "a learning opportunity".`,
    ]);
  }
  if (f.dropSets >= 5) {
    add(38, "drops", [
      `${plural(f.dropSets, "drop set")}. HR approves of dropping things, as long as it is weight and not standards.`,
      `${plural(f.dropSets, "drop set")}. Lowering expectations halfway through a meeting is a classic leadership move.`,
    ]);
  }
  if (cardio.sets === 0 && c.sessions >= 3) {
    add(36, "nocardio", [
      "The Wellness Committee notes zero cardio. The stairs are right there. They have always been right there.",
      "No cardio on file. The Wellness Committee has scheduled a walking meeting, and the location is a secret.",
    ]);
  }
  if (c.sessions >= 2 && f.cardioOnlySessions === c.sessions) {
    add(64, "cardioonly", [
      "Every meeting this period was cardio. The weights department is asking if it did something wrong.",
      "Only cardio this period. You have clearly been running from something. HR would like to know what.",
    ]);
  }
  if (f.topExercise && f.topExercise.sets >= 8) {
    add(52, "top", [
      `${f.topExercise.title} accounted for ${plural(f.topExercise.sets, "set")}. It has been promoted to your direct report.`,
      `Most-attended meeting: ${f.topExercise.title}, with ${plural(f.topExercise.sets, "set")}. Other exercises have started calling it "the favorite".`,
      `${f.topExercise.title}: ${plural(f.topExercise.sets, "set")}. If it were a colleague, people would say you play favorites.`,
    ]);
  }
  if (f.ghosted) {
    add(62, "ghost", [
      `Exit interview: ${f.ghosted.title} left after ${plural(f.ghosted.sessions, "session")} together and has not been seen in ${plural(f.ghosted.daysSince, "day")}. It cited "lack of recognition".`,
      `${f.ghosted.title} has not been scheduled in ${plural(f.ghosted.daysSince, "day")}, after ${plural(f.ghosted.sessions, "session")} of loyal service. HR is preparing the farewell card.`,
      `${f.ghosted.title}: last seen ${plural(f.ghosted.daysSince, "day")} ago, after ${plural(f.ghosted.sessions, "session")}. Its badge still works, but its parking spot is gone.`,
    ]);
  }
  if (f.weekStreak >= 4) {
    add(56, "streak", [
      `${plural(f.weekStreak, "week")} in a row with at least one session. This is starting to look like a career.`,
      `${plural(f.weekStreak, "straight week")} of attendance. HR has started calling you "a culture fit".`,
    ]);
  }
  if (f.gapBeforePeriodDays !== null && f.gapBeforePeriodDays >= 21) {
    add(85, "back", [
      `Welcome back after ${plural(f.gapBeforePeriodDays, "day")} away. Your desk was kept exactly as you left it, including the protein shaker.`,
      `${plural(f.gapBeforePeriodDays, "day")} away, and you came back. HR has filed this under sabbatical, not resignation.`,
    ]);
  }
  if (status === "probation") {
    add(90, "prob", [
      `${plural(f.totalWorkouts, "workout")} on file. HR is still learning your name, but early signs are good.`,
      `Only ${plural(f.totalWorkouts, "workout")} on file so far. HR is filling in your paperwork in pencil, for now.`,
    ]);
  }

  // Highest scores first, at most 4, no duplicate text.
  const seen = new Set<string>();
  return out
    .sort((a, b2) => b2.score - a.score)
    .filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true)))
    .slice(0, 4)
    .map((x) => x.text);
}

function buildGoals(f: Facts, pick: Pick, status: Status): string[] {
  const goals: string[] = [];
  const due = longDate(f.now + PERIOD_DAYS[f.period] * DAY);
  const strength = f.departments.filter((d) => d.id !== "cardio");
  // Most neglected department; on ties the bigger department wins (legs first, the classic).
  const exp = (id: DepartmentId) => EXPECTED_SHARE[id as keyof typeof EXPECTED_SHARE];
  const weakest = [...strength].sort((a, b) => a.share / exp(a.id) - b.share / exp(b.id) || exp(b.id) - exp(a.id))[0];

  if (status === "no_show") goals.push(`Attend one meeting before ${due}. Just one. HR will bring snacks.`);
  if (f.baseline && f.current.sessions < f.baseline.sessions * 0.85 && status !== "no_show") {
    goals.push(`Return attendance to about ${plural(Math.max(1, Math.round(f.baseline.sessions)), "session")} per ${f.period === "week" ? "week" : "30 days"}.`);
  }
  if (weakest && f.current.workingSets >= 12 && weakest.share < EXPECTED_SHARE[weakest.id as keyof typeof EXPECTED_SHARE] * 0.5) {
    goals.push(`Schedule at least two meetings with ${DEPARTMENT_NAME[weakest.id]} before ${due}.`);
  }
  if (f.minutesPerSet !== null && f.minutesPerSet > 4.5) goals.push("Bring breaks under 4 minutes per set. The phone is not part of the rest timer.");
  if (f.current.workingSets >= 15 && f.warmupSets === 0) goals.push("Introduce warm-up sets. Your joints have requested a meeting with HR.");
  if (f.ghosted) goals.push(`Reconnect with ${f.ghosted.title}, or formally close the account.`);
  if (f.prs.length === 0 && f.current.sessions > 0) goals.push("Ship one personal record. Any exercise. Small wins count.");
  if (f.defaultTitleShare >= 0.6 && f.current.sessions >= 2) goals.push("Rename at least one workout. A good meeting deserves a good title.");

  const fillers = [
    "Maintain current performance. Do not let it go to your head.",
    "Drink water. HR is required to say this every review.",
    "Log every session. If it is not in Hevy, HR assumes it was a nap.",
    "Keep showing up. Showing up is 80% of the job, the other 20% is also showing up.",
  ];
  for (let i = 0; goals.length < 3 && i < fillers.length; i++) {
    const g = pick(`goal-fill-${i}`, fillers);
    if (!goals.includes(g)) goals.push(g);
  }
  for (const g of fillers) if (goals.length < 3 && !goals.includes(g)) goals.push(g);
  return goals.slice(0, 3);
}

function buildAward(f: Facts, unit: Unit, period: string): Review["award"] {
  const title = `Employee of the ${period === "week" ? "Week" : "Month"}`;
  const pr = f.prs[0];
  if (pr) {
    const val = pr.metric === "kg" ? weight(pr.value, unit, true) : plural(pr.value, "rep");
    return { title, text: `${pr.exercise}, for a new best of ${val}.` };
  }
  if (f.topExercise && f.topExercise.sets > 0) {
    return { title, text: `${f.topExercise.title}, for showing up to ${plural(f.topExercise.sets, "set")}. Attendance is a skill.` };
  }
  return null;
}

export type { PeriodTotals };
