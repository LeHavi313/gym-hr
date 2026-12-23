// Dev-only: renders the share card from synthetic data at 1:1, for visual checks.
// npx vite, then open /dev/card.html?seed=7&period=week&unit=kg&anon=0&user=jane_lifts
import { computeFacts, normalize } from "../src/review/facts";
import { buildReview } from "../src/review/review";
import { NOW, TEMPLATES, randomHistory } from "../src/review/testdata";
import { renderCardPng } from "../src/share";

const q = new URLSearchParams(location.search);
const seed = Number(q.get("seed") ?? 7);
const period = q.get("period") === "month" ? "month" : "week";
const history = seed === 0 ? [] : randomHistory(seed);
const review = buildReview({
  facts: computeFacts(normalize(history, TEMPLATES), period, NOW),
  unit: q.get("unit") === "lb" ? "lb" : "kg",
  user: { id: "5c3a9b8e-1f2d-4e6a", username: q.get("user") ?? "jane_lifts" },
});
const blob = await renderCardPng(review, { avatar: null, anonymous: q.get("anon") === "1" });
const img = new Image();
img.src = URL.createObjectURL(blob);
img.onload = () => (document.title = `ready ${img.naturalWidth}x${img.naturalHeight}`);
document.body.append(img);
