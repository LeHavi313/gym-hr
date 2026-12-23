// Draws the review as a shareable PNG on a canvas (no library, no DOM screenshot).
// Layout works on any 2D context, so tests can run it against a fake one.

import type { RatingCode, Review } from "./review/review";

export const CARD_WIDTH = 1080;
const MIN_HEIGHT = 1350; // 4:5, the tallest ratio most feeds show uncropped
const MAX_HEIGHT = 1920; // 9:16 story
export const SITE = "gym-hr.lehavi313.workers.dev";

const SANS = '-apple-system, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

const C = {
  paper: "#f6f4ee",
  ink: "#1d1d1b",
  muted: "#6b6a64",
  line: "#d9d5c9",
  white: "#ffffff",
  gold: "#c9a227",
  goldBg: "#fdf6e3",
};
const STAMP: Record<RatingCode, string> = { exceeds: "#1b6e3a", meets: "#1f4e8c", needs: "#a05a00", pip: "#b3261e", na: "#6b6a64" };
const PILL: Record<RatingCode, [bg: string, fg: string]> = {
  exceeds: ["#e3f3e8", "#1b6e3a"],
  meets: ["#e6eef8", "#1f4e8c"],
  needs: ["#fbefdc", "#8a4d00"],
  pip: ["#fbe4e2", "#b3261e"],
  na: ["#eeece6", "#6b6a64"],
};

export interface CardOptions {
  /** Same-origin image, or null for initials. */
  avatar: CanvasImageSource | null;
  /** Hide username and photo. */
  anonymous: boolean;
  /** Label the card as a sample (fictional employee). */
  sample?: boolean;
}

// Geometry
const PAGE = 40; // paper margin around the document
const PAD = 60; // padding inside the document
const X0 = PAGE + PAD;
const X1 = CARD_WIDTH - PAGE - PAD;
const W = X1 - X0;

type Ctx = CanvasRenderingContext2D;

const font = (ctx: Ctx, size: number, opts: { weight?: number; family?: string; italic?: boolean } = {}) => {
  ctx.font = `${opts.italic ? "italic " : ""}${opts.weight ?? 400} ${size}px ${opts.family ?? SANS}`;
};

/** Greedy word wrap. Overlong words are broken by character; overflow ends in an ellipsis. */
export function wrap(ctx: Ctx, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const push = (s: string) => lines.push(s);
  for (let word of words) {
    while (ctx.measureText(word).width > maxWidth && word.length > 1) {
      // Break a word that cannot fit on any line.
      let cut = word.length - 1;
      while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > maxWidth) cut--;
      if (line) push(line), (line = "");
      push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) line = next;
    else {
      push(line);
      line = word;
    }
  }
  if (line) push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = ellipsize(ctx, `${kept[maxLines - 1]} ${lines[maxLines]}`, maxWidth);
  return kept;
}

export function ellipsize(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 0 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Shrinks the font until the text fits on one line, then ellipsizes at the minimum size. */
function fit(ctx: Ctx, text: string, maxWidth: number, size: number, min: number, opts: Parameters<typeof font>[2] = {}): string {
  for (let s = size; s >= min; s -= 1) {
    font(ctx, s, opts);
    if (ctx.measureText(text).width <= maxWidth) return text;
  }
  return ellipsize(ctx, text, maxWidth);
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function rule(ctx: Ctx, y: number, width = 2, color = C.line): void {
  ctx.fillStyle = color;
  ctx.fillRect(X0, y, W, width);
}

function sectionTitle(ctx: Ctx, y: number, title: string): number {
  rule(ctx, y);
  font(ctx, 22, { weight: 700 });
  ctx.fillStyle = C.muted;
  ctx.textAlign = "left";
  ctx.fillText(title.toUpperCase(), X0, y + 46);
  return y + 66;
}

function initials(handle: string): string {
  const letters = handle.replace(/^@/, "").replace(/[^\p{L}\p{N}]/gu, "");
  return (letters.slice(0, 2) || "HR").toUpperCase();
}

/** Draws the whole card and returns the height it used. */
export function drawCard(ctx: Ctx, r: Review, opts: CardOptions, height = MAX_HEIGHT): number {
  const handle = opts.anonymous ? "[Redacted]" : r.employee.handle;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Paper and document
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, CARD_WIDTH, height);
  ctx.fillStyle = C.white;
  ctx.fillRect(PAGE, PAGE, CARD_WIDTH - 2 * PAGE, height - 2 * PAGE);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(PAGE, PAGE, CARD_WIDTH - 2 * PAGE, height - 2 * PAGE);

  let y = PAGE + PAD + 10;

  // Brand row
  font(ctx, 24, { weight: 800 });
  ctx.fillStyle = C.ink;
  ctx.fillText("GYM HR", X0, y);
  font(ctx, 22, { weight: 600 });
  ctx.fillStyle = C.muted;
  ctx.textAlign = "right";
  ctx.fillText("HUMAN RESOURCES · IRON DIVISION", X1, y);
  ctx.textAlign = "left";
  y += 20;
  rule(ctx, y, 4, C.ink);

  // Title
  y += 82;
  ctx.fillStyle = C.ink;
  ctx.fillText(fit(ctx, r.title, W, 66, 44, { weight: 700, family: SERIF }), X0, y);
  y += 46;
  font(ctx, 28);
  ctx.fillStyle = C.muted;
  ctx.fillText(opts.sample ? `${r.dateRange} · SAMPLE (fictional employee)` : r.dateRange, X0, y);
  y += 30;

  // Employee file
  rule(ctx, y);
  const fileTop = y + 30;
  const size = 150;
  drawAvatar(ctx, X0, fileTop, size, opts.anonymous ? null : opts.avatar, opts.anonymous ? "?" : initials(r.employee.handle));
  const fx = X0 + size + 36;
  const fields: [string, string][] = [
    ["Employee", handle],
    ["Title", r.employee.jobTitle],
    ["Department", r.employee.department],
    ["Tenure", r.employee.tenure],
  ];
  let fy = fileTop + 26;
  for (const [label, value] of fields) {
    font(ctx, 22);
    ctx.fillStyle = C.muted;
    ctx.fillText(label, fx, fy);
    ctx.fillStyle = C.ink;
    ctx.fillText(fit(ctx, value, X1 - fx - 190, 28, 20, { weight: 700 }), fx + 190, fy);
    fy += 40;
  }
  y = Math.max(fileTop + size, fy - 20) + 30;

  // Overall rating: stamp plus summary
  rule(ctx, y);
  y += 34;
  const stampW = 270;
  font(ctx, 28, { weight: 800 });
  const stampLines = wrap(ctx, r.overall.label.toUpperCase(), stampW - 36, 3);
  const stampH = 36 + stampLines.length * 34;
  font(ctx, 30, { family: SERIF });
  const summary = wrap(ctx, r.overall.summary, W - stampW - 40, 5);
  const blockH = Math.max(stampH + 16, summary.length * 40);
  drawStamp(ctx, X0 + stampW / 2, y + blockH / 2, stampW, stampH, stampLines, STAMP[r.overall.code]);
  font(ctx, 30, { family: SERIF });
  ctx.fillStyle = C.ink;
  let sy = y + (blockH - summary.length * 40) / 2 + 30;
  for (const line of summary) {
    ctx.fillText(line, X0 + stampW + 40, sy);
    sy += 40;
  }
  y += blockH + 30;

  // Space left for the rest, so the card never runs past MAX_HEIGHT.
  const bottomLimit = MAX_HEIGHT - PAGE - PAD - 100;

  // KPIs, or goals when there is nothing to measure yet
  if (r.kpis.length > 0) {
    y = sectionTitle(ctx, y, "Key performance indicators");
    for (const k of r.kpis) {
      y = drawKpi(ctx, y, k.name, k.value, k.comparison, k.rating, k.code);
    }
    y += 10;
  } else {
    y = sectionTitle(ctx, y, "Goals for next period") + 30;
    font(ctx, 28);
    for (const [i, g] of r.goals.entries()) {
      const lines = wrap(ctx, g, W - 44, 2);
      ctx.fillStyle = C.ink;
      ctx.fillText(`${i + 1}.`, X0, y + 6);
      for (const line of lines) {
        ctx.fillText(line, X0 + 44, y + 6);
        y += 38;
      }
      y += 10;
    }
  }

  // Manager comments, as many as fit (at most 2)
  const comments = r.comments.slice(0, 2);
  if (comments.length > 0 && y + 190 < bottomLimit) {
    y = sectionTitle(ctx, y, "Manager comments") + 30;
    font(ctx, 30, { family: SERIF, italic: true });
    for (const c of comments) {
      const lines = wrap(ctx, `“${c}”`, W - 10, 4);
      if (y + lines.length * 40 > bottomLimit) break;
      ctx.fillStyle = C.ink;
      for (const line of lines) {
        ctx.fillText(line, X0, y + 6);
        y += 40;
      }
      y += 16;
    }
  }

  // Award
  if (r.award && y + 150 < bottomLimit) {
    y += 6;
    font(ctx, 26);
    const lines = wrap(ctx, r.award.text, W - 56, 3);
    const h = 74 + lines.length * 36;
    ctx.fillStyle = C.goldBg;
    roundRect(ctx, X0, y, W, h, 12);
    ctx.fill();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.ink;
    ctx.fillText(fit(ctx, `★ ${r.award.title}`, W - 56, 28, 20, { weight: 800 }), X0 + 28, y + 46);
    font(ctx, 26);
    let ay = y + 84;
    for (const line of lines) {
      ctx.fillText(line, X0 + 28, ay);
      ay += 36;
    }
    y += h + 20;
  }

  // Footer, pinned to the bottom of the card
  const end = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, y + 100 + PAD + PAGE));
  const fy2 = end - PAGE - PAD + 10;
  rule(ctx, fy2 - 70);
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  ctx.fillText(fit(ctx, SITE, W, 26, 18, { weight: 700 }), CARD_WIDTH / 2, fy2 - 30);
  ctx.fillStyle = C.muted;
  const credit = opts.sample ? "Sample review with fictional data" : "Generated from my Hevy data";
  ctx.fillText(fit(ctx, `${credit} · Independent app, not affiliated with Hevy`, W, 22, 16), CARD_WIDTH / 2, fy2);
  ctx.textAlign = "left";
  return end;
}

function drawKpi(ctx: Ctx, y: number, name: string, value: string, comparison: string, rating: string, code: RatingCode): number {
  const nameW = 230;
  const pillMax = 330;
  // Pill on the right, sized to its text
  const label = fit(ctx, rating, pillMax - 32, 22, 17, { weight: 700 });
  const pillW = Math.min(pillMax, ctx.measureText(label).width + 32);
  const pillFont = ctx.font;
  const [bg, fg] = PILL[code];
  ctx.fillStyle = bg;
  roundRect(ctx, X1 - pillW, y, pillW, 42, 21);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = pillFont;
  ctx.textAlign = "center";
  ctx.fillText(label, X1 - pillW / 2, y + 29);
  ctx.textAlign = "left";

  ctx.fillStyle = C.ink;
  ctx.fillText(fit(ctx, name, nameW - 16, 26, 18, { weight: 700 }), X0, y + 30);
  const vx = X0 + nameW;
  const vw = X1 - pillW - 20 - vx;
  ctx.fillText(fit(ctx, value, vw, 28, 18, { weight: 600 }), vx, y + 30);
  ctx.fillStyle = C.muted;
  ctx.fillText(fit(ctx, comparison, vw, 22, 16), vx, y + 62);

  const bottom = y + 84;
  ctx.fillStyle = C.line;
  ctx.fillRect(X0, bottom - 4, W, 1);
  return bottom + 10;
}

function drawAvatar(ctx: Ctx, x: number, y: number, size: number, img: CanvasImageSource | null, letters: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = C.line;
  ctx.fillRect(x, y, size, size);
  if (img) {
    // Cover-crop to a square.
    const w = "naturalWidth" in img ? (img as HTMLImageElement).naturalWidth : (img as ImageBitmap).width;
    const h = "naturalHeight" in img ? (img as HTMLImageElement).naturalHeight : (img as ImageBitmap).height;
    const s = Math.min(w, h) || 1;
    ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, x, y, size, size);
  } else {
    font(ctx, 56, { weight: 800 });
    ctx.fillStyle = C.muted;
    ctx.textAlign = "center";
    ctx.fillText(letters, x + size / 2, y + size / 2 + 20);
    ctx.textAlign = "left";
  }
  ctx.restore();
}

function drawStamp(ctx: Ctx, cx: number, cy: number, w: number, h: number, lines: string[], color: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-5 * Math.PI) / 180);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 6);
  ctx.stroke();
  font(ctx, 28, { weight: 800 });
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  let ly = -h / 2 + 18 + 28;
  for (const line of lines) {
    ctx.fillText(line, 0, ly);
    ly += 34;
  }
  ctx.restore();
}

// ---------- browser side ----------

let avatarPromise: Promise<HTMLImageElement | null> | null = null;

/** The Worker serves the signed-in user's own Hevy photo from the same origin, so the canvas stays untainted. */
export function loadAvatar(hasPhoto: boolean): Promise<HTMLImageElement | null> {
  if (!hasPhoto) return Promise.resolve(null);
  avatarPromise ??= new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = "/api/avatar";
  });
  return avatarPromise;
}

export async function renderCardPng(r: Review, opts: CardOptions): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = MAX_HEIGHT;
  // Measure on a scratch canvas, then draw at the final height.
  const height = drawCard(canvas.getContext("2d")!, r, opts);
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  drawCard(ctx, r, opts, height);
  try {
    return await toBlob(canvas);
  } catch (err) {
    // A tainted canvas throws SecurityError: redraw with initials instead of the photo.
    if (!opts.avatar) throw err;
    drawCard(ctx, r, { ...opts, avatar: null }, height);
    return toBlob(canvas);
  }
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob returned null"))), "image/png");
    } catch (err) {
      reject(err);
    }
  });
}

export function cardFileName(r: Review): string {
  const slug = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `gym-hr-${slug}.png`;
}

/** Native share sheet with the file when the browser supports it, else a download. */
export async function shareOrDownload(blob: Blob, r: Review): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], cardFileName(r), { type: "image/png" });
  const data: ShareData = { files: [file], title: `My ${r.title} from Gym HR`, text: `HR has reviewed my training. Verdict: ${r.overall.label}. https://${SITE}` };
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (err) {
      if ((err as Error).name === "AbortError") return "cancelled";
      // NotAllowedError (lost user activation) and others: fall through to download.
    }
  }
  download(blob, file.name);
  return "downloaded";
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
