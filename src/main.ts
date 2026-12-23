import { loadHistory } from "./data";
import { HevyClient, SignedOutError, getSession, logout, type UserInfo, type WorkoutCount } from "./hevy";
import { el, renderReview } from "./render";
import { computeFacts, normalize, type PeriodKind } from "./review/facts";
import { buildReview, type Review, type Unit } from "./review/review";

const app = document.getElementById("app")!;

const ERRORS: Record<string, string> = {
  access_denied: "You declined the connection. HR has noted your reluctance. No data was read.",
  bad_state: "That sign-in link expired or was opened in another tab. Please try again.",
  token_exchange: "Hevy didn't hand over the keys this time. Please try again in a minute.",
  authorize_failed: "Hevy couldn't complete the sign-in. Please try again.",
};

function takeUrlError(): string | null {
  const params = new URLSearchParams(location.search);
  const code = params.get("error");
  if (code) history.replaceState(null, "", location.pathname);
  return code ? (ERRORS[code] ?? ERRORS.authorize_failed!) : null;
}

function renderSignedOut(message: string | null): void {
  app.replaceChildren(
    el("p", { className: "eyebrow" }, "Human Resources · Iron Division"),
    el("h1", {}, "Gym HR"),
    el("p", { className: "lede" }, "Your body's HR department. We review your real Hevy training like a quarterly performance review: KPIs, department ratings and some very direct manager feedback."),
    ...(message ? [el("p", { className: "notice", role: "alert" }, message)] : []),
    el("a", { className: "button", href: "/login" }, "Connect with Hevy"),
    el("p", { className: "muted small" }, "Read-only. Gym HR reads your workouts, exercise list and unit setting. It never writes to your Hevy account."),
  );
}

async function renderSignedIn(client: HevyClient): Promise<void> {
  const { username, profile_pic, id } = client.user;
  const status = el("p", { className: "muted" }, "Pulling your employee file…");
  const bar = el("progress", { className: "progress", max: 1, value: 0 });
  const signOut = el("button", { className: "link", type: "button" }, "Sign out");
  signOut.addEventListener("click", async () => {
    await logout();
    renderSignedOut("You are signed out. Your file has been shredded (we never kept one).");
  });
  const toolbar = el("div", { className: "toolbar" }, el("span", { className: "muted small" }, username ? `Signed in as @${username}` : "Signed in"), signOut);
  const body = el("div", {}, status, bar);
  app.replaceChildren(toolbar, body);

  try {
    const [count, info] = await Promise.all([
      client.get<WorkoutCount>("/v1/workouts/count"),
      client.get<UserInfo>("/v1/user/info"),
    ]);
    const unit: Unit = info.data.weight_unit === "lbs" ? "lb" : "kg";
    const { workouts, templates } = await loadHistory(client, count.workout_count, ({ loaded, total }) => {
      status.textContent = `Pulling your employee file… ${loaded.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} workouts`;
      bar.max = total;
      bar.value = loaded;
    });
    const all = normalize(workouts, templates);
    const now = Date.now();
    const user = { id: id || info.data.id || "", username: username || info.data.username || "" };
    const reviews: Record<PeriodKind, Review> = {
      week: buildReview({ facts: computeFacts(all, "week", now), unit, user }),
      month: buildReview({ facts: computeFacts(all, "month", now), unit, user }),
    };
    showReviews(body, reviews, profile_pic);
  } catch (err) {
    if (err instanceof SignedOutError) return renderSignedOut("Your session ended. Please connect again.");
    status.textContent = "HR could not reach Hevy right now. Please reload in a minute.";
    bar.remove();
    console.error(err);
  }
}

function showReviews(container: HTMLElement, reviews: Record<PeriodKind, Review>, avatar: string): void {
  let current: PeriodKind = "week";
  const tabs = el("div", { className: "tabs", role: "tablist" });
  const view = el("div", {});
  const buttons = (Object.keys(reviews) as PeriodKind[]).map((k) => {
    const b = el("button", { type: "button", className: "tab", role: "tab" }, k === "week" ? "Weekly 1:1" : "Monthly Review");
    b.addEventListener("click", () => {
      current = k;
      draw();
    });
    return [k, b] as const;
  });
  tabs.append(...buttons.map(([, b]) => b));
  const draw = () => {
    for (const [k, b] of buttons) b.setAttribute("aria-selected", String(k === current));
    view.replaceChildren(renderReview(reviews[current], avatar));
  };
  container.replaceChildren(tabs, view);
  draw();
}

async function start(): Promise<void> {
  const message = takeUrlError();
  try {
    const session = await getSession();
    await renderSignedIn(new HevyClient(session));
  } catch (err) {
    if (!(err instanceof SignedOutError)) console.error(err);
    renderSignedOut(message);
  }
}

void start();
