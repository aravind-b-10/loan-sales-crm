import { describe, expect, it } from "vitest";
import { planDistribution } from "@/server/workflow/distribution";
import { AppError } from "@/server/errors";

const leads = (n: number) => Array.from({ length: n }, (_, i) => `lead-${i}`);
const sizes = (plan: Map<string, string[]>) => Object.fromEntries([...plan].map(([k, v]) => [k, v.length]));

describe("planDistribution", () => {
  it("splits evenly when divisible", () => {
    const plan = planDistribution(leads(100), [{ id: "a", load: 0 }, { id: "b", load: 0 }, { id: "c", load: 0 }, { id: "d", load: 0 }]);
    expect(sizes(plan)).toEqual({ a: 25, b: 25, c: 25, d: 25 });
  });

  it("never differs by more than one lead per person", () => {
    const staff = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, load: (i * 7) % 13 }));
    for (const n of [1, 19, 20, 21, 333, 2000, 2579]) {
      const counts = [...planDistribution(leads(n), staff).values()].map((v) => v.length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
    }
  });

  it("gives the remainder to the least-loaded staff first", () => {
    const plan = planDistribution(leads(5), [{ id: "busy", load: 50 }, { id: "free", load: 2 }, { id: "mid", load: 10 }]);
    expect(sizes(plan)).toEqual({ free: 2, mid: 2, busy: 1 });
  });

  it("assigns every lead exactly once", () => {
    const ids = leads(57);
    const plan = planDistribution(ids, [{ id: "a", load: 1 }, { id: "b", load: 0 }]);
    const assigned = [...plan.values()].flat().sort();
    expect(assigned).toEqual([...ids].sort());
  });

  it("returns empty buckets when there are no leads", () => {
    expect(sizes(planDistribution([], [{ id: "a", load: 0 }]))).toEqual({ a: 0 });
  });

  it("throws when there are no active staff", () => {
    expect(() => planDistribution(leads(3), [])).toThrow(AppError);
  });
});
