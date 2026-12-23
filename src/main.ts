import { HevyClient, SignedOutError, getSession, logout, type UserInfo, type WorkoutCount } from "./hevy";

const app = document.getElementById("app")!;

const ERRORS: Record<string, string> = {
  access_denied: "You declined the connection. HR has noted your reluctance. No data was read.",
  bad_state: "That sign-in link expired or was opened in another tab. Please try again.",
  token_exchange: "Hevy didn't hand over the keys this time. Please try again in a minute.",
  authorize_failed: "Hevy couldn't complete the sign-in. Please try again.",
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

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
  const { username, profile_pic } = client.user;
  const avatar = profile_pic ? el("img", { className: "avatar", src: profile_pic, alt: "", width: 64, height: 64 }) : el("div", { className: "avatar" });
  const status = el("p", { className: "muted" }, "Pulling your employee file…");
  const signOut = el("button", { className: "link", type: "button" }, "Sign out");
  signOut.addEventListener("click", async () => {
    await logout();
    renderSignedOut("You are signed out. Your file has been shredded (we never kept one).");
  });

  app.replaceChildren(
    el("p", { className: "eyebrow" }, "Employee file"),
    el("div", { className: "employee" }, avatar, el("div", {}, el("h1", {}, username ? `@${username}` : "New employee"), status)),
    signOut,
  );

  try {
    const [count, info] = await Promise.all([
      client.get<WorkoutCount>("/v1/workouts/count"),
      client.get<UserInfo>("/v1/user/info"),
    ]);
    const n = count.workout_count;
    const unit = info.data.weight_unit === "lbs" ? "lb" : "kg";
    status.textContent =
      n === 0
        ? `No workouts on record yet. Your probation period starts with your first logged session. Units: ${unit}.`
        : `${n} workout${n === 1 ? "" : "s"} on record. Units: ${unit}. Your first performance review is being drafted.`;
  } catch (err) {
    if (err instanceof SignedOutError) return renderSignedOut("Your session ended. Please connect again.");
    status.textContent = "HR could not reach Hevy right now. Please reload in a minute.";
    console.error(err);
  }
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
