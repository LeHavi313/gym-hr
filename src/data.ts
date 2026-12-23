// Loads the user's full workout history and exercise templates from Hevy.
// Runs in the browser; nothing is sent to our server.

import type { HevyClient } from "./hevy";
import type { ApiTemplate, ApiWorkout } from "./review/facts";

interface WorkoutsPage {
  page: number;
  page_count: number;
  workouts: ApiWorkout[];
}
interface TemplatesPage {
  page: number;
  page_count: number;
  exercise_templates: ApiTemplate[];
}

// 10 workouts per page is the API maximum. 300 pages = 3,000 workouts, far above
// what the review needs, and well within 1,000 requests / 5 min per IP.
const MAX_WORKOUT_PAGES = 300;
const MAX_TEMPLATE_PAGES = 30;
const CONCURRENCY = 6;

export interface Progress {
  loaded: number;
  total: number;
}

async function pool<T>(items: number[], worker: (n: number) => Promise<T>): Promise<T[]> {
  const results: T[] = new Array(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, run));
  return results;
}

async function allPages<P, T>(
  fetchPage: (page: number) => Promise<P>,
  items: (p: P) => T[],
  pageCount: (p: P) => number,
  maxPages: number,
  onPage?: (done: number, total: number) => void,
): Promise<T[]> {
  const first = await fetchPage(1);
  const total = Math.min(Math.max(1, pageCount(first) || 1), maxPages);
  let done = 1;
  onPage?.(done, total);
  const rest = await pool(
    Array.from({ length: total - 1 }, (_, i) => i + 2),
    async (n) => {
      const p = await fetchPage(n);
      onPage?.(++done, total);
      return p;
    },
  );
  return [first, ...rest].flatMap(items);
}

export async function loadHistory(
  client: HevyClient,
  workoutCount: number,
  onProgress: (p: Progress) => void,
): Promise<{ workouts: ApiWorkout[]; templates: ApiTemplate[] }> {
  if (workoutCount === 0) return { workouts: [], templates: [] };
  const total = Math.min(workoutCount, MAX_WORKOUT_PAGES * 10);
  const [workouts, templates] = await Promise.all([
    allPages<WorkoutsPage, ApiWorkout>(
      (n) => client.get(`/v1/workouts?page=${n}&pageSize=10`),
      (p) => p.workouts ?? [],
      (p) => p.page_count,
      MAX_WORKOUT_PAGES,
      (done) => onProgress({ loaded: Math.min(done * 10, total), total }),
    ),
    allPages<TemplatesPage, ApiTemplate>(
      (n) => client.get(`/v1/exercise_templates?page=${n}&pageSize=100`),
      (p) => p.exercise_templates ?? [],
      (p) => p.page_count,
      MAX_TEMPLATE_PAGES,
    ),
  ]);
  return { workouts, templates };
}
