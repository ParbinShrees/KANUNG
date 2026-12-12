import { describe, expect, it } from "vitest";
import { isLowStock, isOutOfStock } from "../src/services/stock.service.js";

describe("stock level helpers", () => {
  const level = (availableQuantity: number, lowStockThreshold = 5) => ({ availableQuantity, lowStockThreshold });

  it("calls stock low when some is left but no more than the threshold", () => {
    expect(isLowStock(level(5))).toBe(true);
    expect(isLowStock(level(1))).toBe(true);
    expect(isLowStock(level(6))).toBe(false);
  });

  it("does not call empty stock low, it is out of stock instead", () => {
    expect(isLowStock(level(0))).toBe(false);
    expect(isOutOfStock(level(0))).toBe(true);
  });

  it("calls stock out only when nothing is available", () => {
    expect(isOutOfStock(level(1))).toBe(false);
    expect(isOutOfStock(level(-1))).toBe(true);
  });

  it("respects a threshold of zero (low-stock warnings turned off)", () => {
    expect(isLowStock(level(1, 0))).toBe(false);
  });
});
