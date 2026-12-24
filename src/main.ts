import { loadHistory } from "./data";
import { HevyClient, HevyError, SignedOutError, getSession, logout, type UserInfo, type WorkoutCount } from "./hevy";
import { el, renderReview } from "./render";
import { computeFacts, normalize, type PeriodKind } from "./review/facts";
import { buildReview, type Review, type Unit } from "./review/review";
import { sampleReviews } from "./sample";
import { cardFileName, download, loadAvatar, renderCardPng, shareOrDownload } from "./share";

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
    sampleLink("See a sample review first"),
  );
  if (new URLSearchParams(location.search).has("sample")) showSample(app, true);
}

// The sample is reachable signed out (landing page, /?sample) and signed in with an empty account.
function sampleLink(label: string): HTMLElement {
  const b = el("button", { type: "button", className: "link" }, label);
  b.addEventListener("click", () => {
    history.replaceState(null, "", "/?sample");
    showSample(app, !document.querySelector(".toolbar"));
  });
  return el("p", {}, b);
}

function showSample(parent: HTMLElement, signedOut: boolean): void {
  document.getElementById("sample")?.remove();
  const box = el(
    "section",
    { id: "sample", className: "sample" },
    el("h2", { className: "sample__title" }, "Sample review"),
    el("p", { className: "muted small" }, "This is what HR sends a fictional employee. Your own review uses your real Hevy workouts."),
  );
  const reviews = el("div", {});
  box.append(reviews);
  if (signedOut) box.append(el("a", { className: "button", href: "/login" }, "Get my own review"));
  parent.append(box);
  showReviews(reviews, sampleReviews(), "", true);
  box.scrollIntoView({ behavior: "smooth", block: "start" });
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
    if (reviews.week.status === "onboarding") {
      body.append(sampleLink("Your file is empty. See a sample review of a fictional employee"));
      if (new URLSearchParams(location.search).has("sample")) showSample(body, false);
    }
  } catch (err) {
    if (err instanceof SignedOutError) return renderSignedOut("Your session ended. Please connect again.");
    console.error(err);
    body.replaceChildren(errorNotice(err, () => void renderSignedIn(client)));
  }
}

function errorMessage(err: unknown): string {
  const kind = err instanceof HevyError ? err.kind : !navigator.onLine || err instanceof TypeError ? "offline" : "server";
  switch (kind) {
    case "offline":
      return "You appear to be offline. HR's fax machine needs the internet. We will retry as soon as you are back.";
    case "rate_limited":
      return "Hevy asked us to slow down for a moment (too many requests). HR is taking a mandatory coffee break. Try again in a minute.";
    default:
      return "HR could not reach Hevy right now. Nothing was lost; please try again in a minute.";
  }
}

// One notice for every load failure, with a retry that also fires when the connection comes back.
function errorNotice(err: unknown, retry: () => void): HTMLElement {
  const button = el("button", { type: "button", className: "button" }, "Try again");
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    window.removeEventListener("online", once);
    retry();
  };
  button.addEventListener("click", once);
  window.addEventListener("online", once);
  return el("div", {}, el("p", { className: "notice", role: "alert" }, errorMessage(err)), button);
}

function showReviews(container: HTMLElement, reviews: Record<PeriodKind, Review>, avatar: string, sample = false): void {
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
  const share = sample ? null : sharePanel(() => reviews[current], Boolean(avatar));
  const draw = () => {
    for (const [k, b] of buttons) b.setAttribute("aria-selected", String(k === current));
    view.replaceChildren(renderReview(reviews[current], avatar, sample));
    share?.refresh();
  };
  container.replaceChildren(tabs, view, ...(share ? [share.node] : []));
  draw();
}

// Share as PNG. The image is rendered ahead of the tap, because iOS only opens the
// share sheet when navigator.share() runs right inside the user's tap.
function sharePanel(currentReview: () => Review, hasPhoto: boolean) {
  const cache = new Map<string, Promise<Blob>>();
  const anon = el("input", { type: "checkbox", id: "share-anon" });
  const shareBtn = el("button", { type: "button", className: "button" }, "Share as image");
  const saveBtn = el("button", { type: "button", className: "link" }, "Download PNG");
  const status = el("p", { className: "muted small", role: "status" });
  const preview = el("img", { className: "share__preview", alt: "Preview of the shareable review image" });
  let ready: Blob | null = null;
  let previewUrl = "";

  const key = () => `${currentReview().period}|${anon.checked}`;
  const blobFor = (): Promise<Blob> => {
    const k = key();
    let p = cache.get(k);
    if (!p) {
      const r = currentReview();
      p = loadAvatar(hasPhoto).then((img) => renderCardPng(r, { avatar: img, anonymous: anon.checked }));
      p.catch(() => cache.delete(k));
      cache.set(k, p);
    }
    return p;
  };

  const refresh = () => {
    ready = null;
    const k = key();
    blobFor().then(
      (b) => {
        if (k !== key()) return;
        ready = b;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(b);
        preview.src = previewUrl;
      },
      (err) => {
        console.error(err);
        status.textContent = "HR's printer jammed. The image could not be created on this device.";
      },
    );
  };

  shareBtn.addEventListener("click", async () => {
    status.textContent = "";
    const r = currentReview();
    const blob = ready ?? (await blobFor());
    const result = await shareOrDownload(blob, r);
    if (result === "downloaded") status.textContent = `Saved ${cardFileName(r)}. HR recommends posting it somewhere your manager will see it.`;
  });
  saveBtn.addEventListener("click", async () => {
    const r = currentReview();
    download(ready ?? (await blobFor()), cardFileName(r));
  });
  anon.addEventListener("change", refresh);

  const node = el(
    "section",
    { className: "share" },
    el("h3", {}, "Share your review"),
    el("p", { className: "muted small" }, "A PNG of this review for your story, group chat or actual manager. Made on your device; nothing is uploaded."),
    el("label", { className: "share__anon", htmlFor: "share-anon" }, anon, " Hide my name and photo"),
    el("div", { className: "share__actions" }, shareBtn, saveBtn),
    status,
    el("details", { className: "share__details" }, el("summary", {}, "Preview image"), preview),
  );
  return { node, refresh };
}

async function start(): Promise<void> {
  const message = takeUrlError();
  try {
    const session = await getSession();
    await renderSignedIn(new HevyClient(session));
  } catch (err) {
    if (err instanceof SignedOutError) return renderSignedOut(message);
    console.error(err);
    // Could not even ask our Worker for a session: offline, or a hiccup. Don't pretend the user is signed out.
    app.replaceChildren(errorNotice(err, () => void start()));
  }
}

void start();
