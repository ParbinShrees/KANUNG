import { describe, expect, it } from "vitest";
import { rupees, seedCategories, seedProducts, variantSku } from "../prisma/seed-data.js";
import { parseSeedEnv } from "../prisma/seed-env.js";

const allVariants = seedProducts.flatMap((product) => product.variants.map((variant) => ({ product, variant })));

describe("seed data", () => {
  it("gives every product a unique code and slug", () => {
    const codes = seedProducts.map((product) => product.productCode);
    const slugs = seedProducts.map((product) => product.slug);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("gives every variant a unique SKU, and a unique barcode when it has one", () => {
    const skus = allVariants.map(({ variant }) => variant.sku);
    const barcodes = allVariants.flatMap(({ variant }) => (variant.barcode ? [variant.barcode] : []));
    expect(new Set(skus).size).toBe(skus.length);
    expect(new Set(barcodes).size).toBe(barcodes.length);
  });

  it("never repeats a size and color within one product", () => {
    for (const product of seedProducts) {
      const keys = product.variants.map((variant) => `${variant.size}/${variant.color}`);
      expect(new Set(keys).size, product.productCode).toBe(keys.length);
    }
  });

  it("keeps same-name products apart by code and slug", () => {
    const blackTees = seedProducts.filter((product) => product.name === "Black T-Shirt");
    expect(blackTees).toHaveLength(2);
    expect(blackTees[0].productCode).not.toBe(blackTees[1].productCode);
    expect(blackTees[0].slug).not.toBe(blackTees[1].slug);
  });

  it("stores prices as whole paisa, with cost below the selling price", () => {
    for (const { product, variant } of allVariants) {
      const price = variant.price ?? product.basePrice;
      expect(Number.isInteger(price) && Number.isInteger(variant.costPrice), variant.sku).toBe(true);
      expect(variant.costPrice, variant.sku).toBeGreaterThan(0);
      expect(variant.costPrice, variant.sku).toBeLessThan(price);
      expect(Number.isInteger(variant.stock) && variant.stock >= 0, variant.sku).toBe(true);
    }
  });

  it("only uses categories that exist, with parents listed first", () => {
    const seen = new Set<string>();
    for (const category of seedCategories) {
      if (category.parentSlug) expect(seen.has(category.parentSlug), category.slug).toBe(true);
      seen.add(category.slug);
    }
    for (const product of seedProducts) expect(seen.has(product.categorySlug), product.productCode).toBe(true);
  });

  it("builds SKUs and paisa amounts the expected way", () => {
    expect(variantSku("KAN-000123", "M", "Black")).toBe("KAN-000123-M-BLK");
    expect(() => variantSku("KAN-000123", "M", "Purple")).toThrow(/No color code/);
    expect(rupees(999)).toBe(99900);
    expect(rupees(12.5)).toBe(1250);
  });
});

describe("seed settings", () => {
  const valid = { SEED_ADMIN_EMAIL: "admin@example.com", SEED_ADMIN_PASSWORD: "a-long-password" };

  it("accepts valid settings and treats empty bank fields as not set", () => {
    const env = parseSeedEnv({ ...valid, BANK_NAME: "" });
    expect(env.SEED_ADMIN_NAME).toBe("Store Admin");
    expect(env.BANK_NAME).toBeUndefined();
  });

  it("rejects the placeholder password and short passwords", () => {
    expect(() => parseSeedEnv({ ...valid, SEED_ADMIN_PASSWORD: "change-me" })).toThrow();
    expect(() => parseSeedEnv({ ...valid, SEED_ADMIN_PASSWORD: "short" })).toThrow();
  });

  it("refuses to run in production", () => {
    expect(() => parseSeedEnv({ ...valid, NODE_ENV: "production" })).toThrow(/production/);
  });
});
