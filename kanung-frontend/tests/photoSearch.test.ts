import { describe, expect, it } from "vitest";
import { closestProducts, packPrint, unpackPrint } from "../src/lib/photoSearch.ts";

const vec = (seed: number) => Float32Array.from({ length: 768 }, (_, i) => Math.sin(i * seed + seed));

describe("photo search", () => {
  it("packs a fingerprint into 1,024 base64 characters and back, nearly unchanged", () => {
    const v = vec(1.3);
    const text = packPrint(v);
    expect(text).toMatch(/^[A-Za-z0-9+/]{1024}$/);
    const back = unpackPrint(text);
    const cos = back.reduce((s, x, i) => s + x * v[i], 0) / Math.hypot(...v);
    expect(cos).toBeGreaterThan(0.999);
  });

  it("ranks each product by its closest photo, once, and keeps five", () => {
    const products = Array.from({ length: 8 }, (_, k) => ({ id: k, photos: [{ vector: unpackPrint(packPrint(vec(k + 1))) }] }));
    products[6].photos.push({ vector: unpackPrint(packPrint(vec(9.5))) }); // a second photo of product 6 that matches the picture
    const found = closestProducts(vec(9.5), products);
    expect(found).toHaveLength(5);
    expect(found[0].id).toBe(6);
    expect(new Set(found.map((p) => p.id)).size).toBe(5);
  });
});
