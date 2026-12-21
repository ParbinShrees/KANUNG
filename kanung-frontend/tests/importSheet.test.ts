import { readSheet as readExcel } from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { matchPhotos, possibleCodes, readCsv, readSheet } from "../src/lib/importSheet.ts";

const categories = [
  { id: "men", name: "Men", parentId: null },
  { id: "women", name: "Women", parentId: null },
  { id: "men-tees", name: "T-Shirts", parentId: "men" },
  { id: "women-tees", name: "T-Shirts", parentId: "women" },
  { id: "kurtas", name: "Kurtas", parentId: "women" },
];
const HEAD = ["Item code", "Name", "Category", "Brand", "Description", "Size", "Color", "Sale price", "Cost price", "Stock", "Low-stock level"];

describe("reading a product sheet", () => {
  it("turns rows with the same code into one item, in paisa, and ignores the example rows", () => {
    const sheet = readSheet(
      [
        HEAD,
        ["EXAMPLE-1", "x", "x", "", "", "", "", "", "", "", ""],
        ["tsh-001", "Plain Tee", "men > t-shirts", "Kanung", null, "M", "Black", 999.5, "Rs 500", 4, 2],
        [null, null, null],
        ["TSH-001", "", "", "", "", 32, "Black", "1,199", "", "", ""],
        ["KRT-1", "Kurta", "Kurtas", "", "", "Free size", "Red", 3499, 0, 1, 0],
      ],
      categories,
    );
    expect(sheet.problems).toEqual([]);
    expect(sheet.items).toEqual([
      {
        code: "TSH-001",
        name: "Plain Tee",
        categoryId: "men-tees",
        brand: "Kanung",
        description: undefined,
        price: 99_950,
        costPrice: 50_000,
        problems: 0,
        variants: [
          { size: "M", color: "Black", openingStock: 4, price: undefined, costPrice: 50_000, lowStockThreshold: 2 },
          { size: "32", color: "Black", openingStock: 0, price: 119_900, costPrice: 0, lowStockThreshold: 5 },
        ],
      },
      expect.objectContaining({ code: "KRT-1", categoryId: "kurtas", problems: 0 }),
    ]);
  });

  it("lists every mistake by its row number and marks only those items", () => {
    const row = (code: string, over: Record<number, unknown> = {}) => Object.assign([code, "Tee", "Kurtas", "", "", "M", "Black", 999, 500, 1, 5], over);
    const sheet = readSheet(
      [HEAD, row("OK-1"), row("A-1", { 7: "" }), row("A-2", { 2: "Sarees" }), row("A-3", { 2: "T-Shirts" }), row("A-4"), row("A-4", { 6: "BLACK" }), row("KAN-000001"), row("A-5", { 5: new Date(), 9: "1.5" }), row("")],
      categories,
    );
    expect(sheet.problems.map((p) => p.row)).toEqual([3, 4, 5, 7, 8, 9, 9, 10]);
    expect(sheet.unknownCategories).toEqual(["Sarees"]);
    expect(sheet.items.filter((i) => i.problems === 0).map((i) => i.code)).toEqual(["OK-1"]);
    expect(readSheet([["Name"], ["x"]], categories).missingColumns).toContain("Item code");
  });

  it("reads the template and a CSV file", async () => {
    const template = await readExcel("public/kanung-products-template.xlsx");
    expect(readSheet(template, categories)).toEqual({ items: [], problems: [], missingColumns: [], unknownCategories: [] });
    const rows = readCsv('\uFEFFItem code;Name\r\nA-1;"Tee; ""soft"",\nwarm"\r\n');
    expect(rows.slice(0, 2)).toEqual([["Item code", "Name"], ["A-1", 'Tee; "soft",\nwarm']]);
  });
});

it("matches photos to items by code, whatever the letter case", () => {
  const files = ["tsh-001.JPG", "TSH-001-2.jpg", "TSH-001.png", "TSH-001-4.jpg", "IMG_2041.jpg", "KRT-1.webp"].map((name) => ({ name }));
  // TSH-001-4 is an item of its own here, so its photo is that item's main one.
  const result = matchPhotos(files, new Set(["TSH-001", "TSH-001-4", "KRT-1"]));
  expect(result.photos.map((p) => `${p.file.name} ${p.code} ${p.position}`).sort()).toEqual([
    "KRT-1.webp KRT-1 0",
    "TSH-001-2.jpg TSH-001 1",
    "TSH-001-4.jpg TSH-001-4 0",
    "tsh-001.JPG TSH-001 0",
  ]);
  expect(result.withoutItem.map((f) => f.name)).toEqual(["IMG_2041.jpg"]);
  expect(result.repeated.map((f) => f.name)).toEqual(["TSH-001.png"]);
  expect(possibleCodes(["tsh-001-2.jpg"]).sort()).toEqual(["TSH-001", "TSH-001-2"]);
});
