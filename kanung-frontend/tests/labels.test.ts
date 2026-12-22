import { describe, expect, it } from "vitest";
import { copiesOf, labelPages, type LabelRow } from "../src/lib/labels.ts";

const row = (id: string, stock: number): LabelRow => ({ id, productName: "Kurta", size: "M", color: "Red", sku: `KAN-1-${id}`, price: 99_900, stock });

describe("labels", () => {
  it("starts at the stock, takes what is typed, and never goes below zero", () => {
    expect(copiesOf(row("a", 7))).toBe(7);
    expect(copiesOf(row("a", -2))).toBe(0);
    expect(copiesOf(row("a", 7), "3")).toBe(3);
    expect(copiesOf(row("a", 7), "")).toBe(0);
    expect(copiesOf(row("a", 7), "1.5")).toBe(0);
    expect(copiesOf(row("a", 7), "5000")).toBe(1000);
  });

  it("cuts A4 sheets at 24 labels and gives one label per page on the label printer", () => {
    const rows = [row("a", 20), row("b", 5)];
    expect(labelPages(rows, {}, "a4").map((p) => p.length)).toEqual([24, 1]);
    expect(labelPages(rows, { b: "0" }, "a4").map((p) => p.length)).toEqual([20]);
    expect(labelPages(rows, { a: "1", b: "1" }, "roll").map((p) => p.map((l) => l.id))).toEqual([["a"], ["b"]]);
  });
});
