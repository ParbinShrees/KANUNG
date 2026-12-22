import { describe, expect, it } from "vitest";
import { orderSteps } from "../src/lib/orders.ts";

describe("orderSteps", () => {
  it("shows an old shipped order, saved before step times existed, as placed to shipped without times", () => {
    const steps = orderSteps({ orderStatus: "SHIPPED", createdAt: "2026-11-01T10:00:00Z" })!;
    expect(steps.map((s) => s.done)).toEqual([true, true, true, true, false]);
    expect(steps.map((s) => s.at)).toEqual(["2026-11-01T10:00:00Z", null, null, null, null]);
  });

  it("marks packed from the packed time, and gives no line for a cancelled order", () => {
    const packed = orderSteps({ orderStatus: "CONFIRMED", createdAt: "a", confirmedAt: "b", packedAt: "c" })!;
    expect(packed.filter((s) => s.done).map((s) => s.at)).toEqual(["a", "b", "c"]);
    expect(orderSteps({ orderStatus: "CONFIRMED", createdAt: "a" })!.filter((s) => s.done)).toHaveLength(2);
    expect(orderSteps({ orderStatus: "CANCELLED", createdAt: "a" })).toBeNull();
  });
});
