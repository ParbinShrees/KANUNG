import { describe, expect, it } from "vitest";
import { findItem, mainColor } from "../src/lib/cutoutMask.ts";

describe("mainColor", () => {
  it("picks the most common colour of the item and ignores see-through pixels", () => {
    // 4 pixels: two dark reds and one near-red on the item, one bright blue in the cleared background.
    const rgba = Uint8Array.from([110, 7, 16, 255, 112, 9, 18, 255, 100, 10, 20, 255, 20, 40, 250, 255]);
    expect(mainColor(rgba, Uint8Array.from([255, 255, 200, 0]))).toBe("#6B0912");
  });

  it("gives null when nothing is solid", () => {
    expect(mainColor(Uint8Array.from([1, 2, 3, 255]), Uint8Array.from([10]))).toBeNull();
  });
});

describe("findItem", () => {
  it("finds the box round the solid part", () => {
    const pred = new Float32Array(16).fill(-3); // 4 × 4
    pred[1 * 4 + 1] = 5;
    pred[2 * 4 + 2] = 4;
    expect(findItem(pred, 4)).toMatchObject({ left: 1, top: 1, right: 2, bottom: 2 });
  });

  it("gives null for a flat answer", () => {
    expect(findItem(new Float32Array(16).fill(0.3), 4)).toBeNull();
  });
});
