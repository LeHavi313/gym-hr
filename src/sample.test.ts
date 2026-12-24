import { describe, expect, it } from "vitest";
import { SAMPLE_HANDLE, sampleReviews } from "./sample";

describe("sample review", () => {
  // Several "now" values so the sample works on any day of the year.
  const days = Array.from({ length: 14 }, (_, i) => Date.parse("2027-01-01T09:00:00Z") + i * 86_400_000 * 2.3);
  it("is a full, clean, labeled review on any date", () => {
    for (const now of days) {
      for (const r of Object.values(sampleReviews(now))) {
        const t = JSON.stringify(r);
        expect(t).not.toMatch(/NaN|undefined|Infinity|\[object/);
        expect(r.status).toBe("active");
        expect(r.employee.handle).toBe(SAMPLE_HANDLE);
        expect(r.kpis.length).toBeGreaterThanOrEqual(4);
        expect(r.comments.length).toBeGreaterThanOrEqual(3);
        expect(r.award).not.toBeNull();
      }
    }
  });
});
