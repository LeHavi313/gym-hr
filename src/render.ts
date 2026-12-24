// Renders a Review as an HR document. Text only goes in via textContent (no innerHTML).

import type { RatingCode, Review } from "./review/review";

type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...(children.filter(Boolean) as (Node | string)[]));
  return node;
}

const badge = (label: string, code: RatingCode) => el("span", { className: `rating rating--${code}` }, label);

export function renderReview(r: Review, avatarUrl: string, sample = false): HTMLElement {
  const avatar = avatarUrl
    ? el("img", { className: "avatar", src: avatarUrl, alt: "", width: 64, height: 64 })
    : el("div", { className: "avatar" });

  const header = el(
    "header",
    { className: "doc__header" },
    el("div", { className: "doc__brand" }, el("span", {}, "Gym HR"), el("span", {}, "Human Resources · Iron Division")),
    el("h2", { className: "doc__title" }, r.title),
    el("p", { className: "doc__range" }, r.dateRange),
  );

  const file = el(
    "section",
    { className: "doc__file" },
    avatar,
    el(
      "dl",
      { className: "file" },
      ...field("Employee", r.employee.handle),
      ...field("Title", r.employee.jobTitle),
      ...field("Department", r.employee.department),
      ...field("Tenure", r.employee.tenure),
      ...field("Employee ID", r.employee.employeeId),
    ),
  );

  const overall = el(
    "section",
    { className: "doc__overall" },
    el("div", { className: `stamp stamp--${r.overall.code}` }, r.overall.label),
    el("p", {}, r.overall.summary),
  );

  const kpis =
    r.kpis.length > 0 &&
    section(
      "Key performance indicators",
      el(
        "table",
        { className: "kpis" },
        el("thead", {}, el("tr", {}, el("th", {}, "KPI"), el("th", {}, "Result"), el("th", {}, "Rating"))),
        el(
          "tbody",
          {},
          ...r.kpis.map((k) =>
            el(
              "tr",
              {},
              el("th", { scope: "row" }, k.name),
              el("td", {}, el("div", {}, k.value), el("div", { className: "muted small" }, k.comparison)),
              el("td", {}, badge(k.rating, k.code)),
            ),
          ),
        ),
      ),
    );

  const departments =
    r.departments.length > 0 &&
    section(
      "Department ratings",
      el(
        "ul",
        { className: "depts" },
        ...r.departments.map((d) =>
          el("li", {}, el("div", {}, el("strong", {}, d.name), el("div", { className: "muted small" }, d.detail)), badge(d.rating, d.code)),
        ),
      ),
    );

  const comments =
    r.comments.length > 0 && section("Manager comments", el("ul", { className: "comments" }, ...r.comments.map((c) => el("li", {}, c))));

  const award =
    r.award &&
    el("section", { className: "doc__award" }, el("div", { className: "award__title" }, `🏆 ${r.award.title}`), el("p", {}, r.award.text));

  const goals = section("Goals for next period", el("ol", { className: "goals" }, ...r.goals.map((g) => el("li", {}, g))));

  const sign = el(
    "footer",
    { className: "doc__sign" },
    el("div", {}, el("div", { className: "sig" }, "Your Manager"), el("div", { className: "muted small" }, "Reviewer (also you)")),
    el("div", {}, el("div", { className: "sig" }, r.employee.handle), el("div", { className: "muted small" }, "Employee acknowledgment")),
  );

  return el(
    "article",
    { className: sample ? "doc doc--sample" : "doc" },
    sample && el("p", { className: "doc__sample", role: "note" }, "Sample review · Pat is a fictional employee with made-up workouts"),
    header,
    file,
    overall,
    kpis,
    departments,
    comments,
    award,
    goals,
    sign,
    el("p", { className: "doc__note muted small" }, r.footnote),
  );
}

function field(label: string, value: string): Node[] {
  return [el("dt", {}, label), el("dd", {}, value)];
}

function section(title: string, body: Node): HTMLElement {
  return el("section", { className: "doc__section" }, el("h3", {}, title), body);
}
