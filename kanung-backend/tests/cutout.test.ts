import { describe, expect, it } from "vitest";
import { mainColor } from "../src/lib/cutout.js";

describe("mainColor", () => {
  it("picks the most common colour of the item and ignores see-through pixels", () => {
    // 4 pixels: two dark reds and one near-red on the item, one bright blue in the cleared background.
    const rgb = Uint8Array.from([110, 7, 16, 112, 9, 18, 100, 10, 20, 20, 40, 250]);
    const alpha = Uint8Array.from([255, 255, 200, 0]);
    expect(mainColor(rgb, alpha)).toBe("#6B0912");
  });

  it("gives null when nothing is solid", () => {
    expect(mainColor(Uint8Array.from([1, 2, 3]), Uint8Array.from([10]))).toBeNull();
  });
});
