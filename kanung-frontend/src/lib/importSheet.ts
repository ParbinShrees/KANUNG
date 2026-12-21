// Reads the rows of a product sheet and matches photo names to item codes. No browser or network code, so it is easy to test.

export interface SheetCategory {
  id: string;
  name: string;
  parentId: string | null;
}

/** A mistake in the sheet: the row as Excel numbers it, and a text for t() with its values. */
export interface Problem {
  row: number;
  text: string;
  vars?: Record<string, string | number>;
}

export interface SheetItem {
  code: string;
  name: string;
  categoryId: string;
  brand?: string;
  description?: string;
  price: number; // paisa, as everywhere
  costPrice: number;
  variants: { size: string; color: string; openingStock: number; price?: number; costPrice: number; lowStockThreshold: number }[];
  problems: number;
}

export interface Sheet {
  items: SheetItem[];
  problems: Problem[];
  /** Required columns the sheet does not have; nothing else is read then. */
  missingColumns: string[];
  /** Category names as typed in the sheet that the shop does not have yet. */
  unknownCategories: string[];
}

const COLUMNS = {
  code: "Item code",
  name: "Name",
  category: "Category",
  brand: "Brand",
  description: "Description",
  size: "Size",
  color: "Colour",
  price: "Sale price",
  cost: "Cost price",
  stock: "Stock",
  low: "Low-stock level",
} as const;
type Column = keyof typeof COLUMNS;
const REQUIRED: Column[] = ["code", "name", "category", "size", "color", "price"];

const plain = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z]/g, "").replace("color", "colour");
const text = (value: unknown) => (value instanceof Date ? "" : String(value ?? "").trim().replace(/\s+/g, " "));

/** "Rs 1,299.50" or 1299.5 -> 129950 paisa; null when it is not an amount. */
function paisa(value: unknown): number | null {
  const cleaned = String(value).replace(/^\s*(rs\.?|npr|रु\.?)/i, "").replace(/[,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const amount = Math.round(Number(cleaned) * 100);
  return amount <= 100_000_000 ? amount : null;
}

/** An empty cell gives the fallback; null when it is not a whole number from 0 to 100,000. */
function count(value: unknown, fallback: number): number | null {
  const cleaned = text(value).replace(/,/g, "");
  if (!cleaned) return fallback;
  return /^\d{1,6}(\.0+)?$/.test(cleaned) && Number(cleaned) <= 100_000 ? Number(cleaned) : null;
}

const pathKey = (name: string) =>
  name
    .split(/[>›/]/)
    .map((part) => part.trim().toLowerCase())
    .join(">");

/** Finds a category by "Women > Kurtas", or by its own name when only one has it. */
function categoryFinder(categories: SheetCategory[]) {
  const byKey = new Map<string, string[]>();
  const add = (key: string, id: string) => byKey.set(key, [...new Set([...(byKey.get(key) ?? []), id])]);
  for (const c of categories) {
    const parent = categories.find((p) => p.id === c.parentId);
    add(pathKey(c.name), c.id);
    if (parent) add(`${pathKey(parent.name)}>${pathKey(c.name)}`, c.id);
  }
  return (typed: string) => byKey.get(pathKey(typed)) ?? [];
}

/** Turns the rows (first one the column names) into items, one row per size and colour, and lists every mistake. */
export function readSheet(rows: unknown[][], categories: SheetCategory[]): Sheet {
  const header = (rows[0] ?? []).map(plain);
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, title]) => [key, header.indexOf(plain(title))])) as Record<Column, number>;
  const missingColumns = REQUIRED.filter((key) => at[key] < 0).map((key) => COLUMNS[key]);
  if (missingColumns.length > 0) return { items: [], problems: [], missingColumns, unknownCategories: [] };

  const findCategory = categoryFinder(categories);
  const items = new Map<string, SheetItem>();
  const firsts = new Map<string, { row: number; category: string; seen: Map<string, number> }>(); // each item's first row, and the row of each size and colour
  const problems: Problem[] = [];
  const unknown = new Map<string, string>();
  let last: SheetItem | undefined;

  rows.forEach((cells, index) => {
    const row = index + 1;
    const cell = (key: Column) => (at[key] < 0 ? "" : cells[at[key]]);
    if (index === 0 || !cells.some((c) => text(c) || c instanceof Date)) return;
    const code = text(cell("code")).toUpperCase();
    if (code.startsWith("EXAMPLE")) return; // the template's own rows

    const found: Problem[] = [];
    const wrong = (text: string, vars?: Problem["vars"]) => found.push({ row, text, vars });
    if (!code) {
      wrong("Item code is missing");
      problems.push(...found);
      // Most likely one more size of the item above, so that item waits too: once added, it could not get this size from the sheet.
      if (last) last.problems += 1;
      return;
    }
    if (code.startsWith("KAN-")) wrong("Codes starting with KAN- are made by the system. Use your own code.");
    else if (!/^[A-Z0-9][A-Z0-9._-]{0,29}$/.test(code)) wrong("Item code {code} can only have letters, numbers, - . or _, up to 30", { code });

    // What describes the item is read from its first row; later rows may repeat it or leave it empty.
    let item = items.get(code);
    const earlier = firsts.get(code);
    const name = text(cell("name"));
    const categoryText = text(cell("category"));
    if (!item) {
      if (!name) wrong("Name is missing");
      if (name.length > 150) wrong("{column} is too long", { column: COLUMNS.name });
      const matches = categoryText ? findCategory(categoryText) : [];
      if (!categoryText) wrong("Category is missing");
      else if (matches.length === 0) {
        wrong("Category {category} is not in the shop yet", { category: categoryText });
        if (!unknown.has(pathKey(categoryText))) unknown.set(pathKey(categoryText), categoryText);
      } else if (matches.length > 1) wrong("More than one group has {category}. Write the group too, such as Women > Kurtas.", { category: categoryText });
      const brand = text(cell("brand"));
      const description = String(cell("description") ?? "").trim();
      if (brand.length > 100) wrong("{column} is too long", { column: COLUMNS.brand });
      if (description.length > 5000) wrong("{column} is too long", { column: COLUMNS.description });
      item = { code, name, categoryId: matches[0] ?? "", brand: brand || undefined, description: description || undefined, price: 0, costPrice: 0, variants: [], problems: 0 };
      items.set(code, item);
      firsts.set(code, { row, category: categoryText, seen: new Map() });
    } else if (earlier) {
      if (name && name !== item.name) wrong("The name is not the same as in row {first}, which has the same item code", { first: earlier.row });
      if (categoryText && pathKey(categoryText) !== pathKey(earlier.category)) wrong("The category is not the same as in row {first}, which has the same item code", { first: earlier.row });
    }

    last = item;

    const size = text(cell("size"));
    const color = text(cell("color"));
    if (cell("size") instanceof Date) wrong("Excel turned this size into a date. Format the Size column as Text and type it again.");
    else if (!size) wrong("Size is missing (write Free size if it has none)");
    if (size.length > 20) wrong("{column} is too long", { column: COLUMNS.size });
    if (!color) wrong("Colour is missing");
    if (color.length > 30) wrong("{column} is too long", { column: COLUMNS.color });
    const key = `${size}|${color}`.toLowerCase();
    const { seen } = firsts.get(code)!;
    if (size && color && seen.has(key)) wrong("{size} / {color} is already in row {first}", { size, color, first: seen.get(key)! });
    else seen.set(key, row);

    const price = paisa(cell("price"));
    if (!text(cell("price"))) wrong("Sale price is missing");
    else if (!price) wrong("Sale price is not a number above 0");
    const cost = text(cell("cost")) ? paisa(cell("cost")) : 0;
    if (cost === null) wrong("Cost price is not a number");
    const stock = count(cell("stock"), 0);
    if (stock === null) wrong("Stock is not a whole number");
    const low = count(cell("low"), 5);
    if (low === null) wrong("Low-stock level is not a whole number");

    if (item.variants.length === 0) Object.assign(item, { price: price ?? 0, costPrice: cost ?? 0 });
    item.variants.push({ size, color, openingStock: stock ?? 0, price: price && price !== item.price ? price : undefined, costPrice: cost ?? 0, lowStockThreshold: low ?? 5 });
    if (item.variants.length === 201) wrong("One item can have up to 200 sizes and colours");
    item.problems += found.length;
    problems.push(...found);
  });

  return {
    items: [...items.values()],
    problems,
    missingColumns: [],
    unknownCategories: [...unknown.values()],
  };
}

/** Reads a CSV file: commas or semicolons, quoted cells, and line breaks inside quotes. */
export function readCsv(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, "");
  const firstLine = input.split(/\r?\n/, 1)[0];
  const separator = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i + 1] === '"') cell += input[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === separator || c === "\n") {
      rows[rows.length - 1].push(cell);
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows;
}

const MAX_PHOTOS = 12; // per product

/** "tsh-001-2.jpg" -> the codes it may belong to, each with the place of the photo (0 is the main one). */
function readings(fileName: string): { code: string; position: number }[] {
  const stem = fileName.replace(/\.[^.]*$/, "").trim().toUpperCase();
  const numbered = /^(.+?)[-_ ]+\(?(\d{1,2})\)?$/.exec(stem);
  const place = numbered ? Number(numbered[2]) - 1 : -1;
  // The whole name first: TSH-001-2 may itself be an item code.
  return [{ code: stem, position: 0 }, ...(numbered && place >= 0 && place < MAX_PHOTOS ? [{ code: numbered[1], position: place }] : [])];
}

/** Every item code these photo names may mean, to ask the shop which ones it has. */
export const possibleCodes = (names: string[]) => [...new Set(names.flatMap((name) => readings(name).map((r) => r.code)))];

export interface PhotoMatch<F> {
  photos: { file: F; code: string; position: number }[];
  withoutItem: F[];
  /** A second file for the same place, such as TSH-001.jpg next to TSH-001.png. */
  repeated: F[];
}

export function matchPhotos<F extends { name: string }>(files: F[], codes: Set<string>): PhotoMatch<F> {
  const result: PhotoMatch<F> = { photos: [], withoutItem: [], repeated: [] };
  const taken = new Set<string>();
  for (const file of files) {
    const match = readings(file.name).find((r) => codes.has(r.code));
    if (!match) result.withoutItem.push(file);
    else if (taken.has(`${match.code}|${match.position}`)) result.repeated.push(file);
    else {
      taken.add(`${match.code}|${match.position}`);
      result.photos.push({ file, ...match });
    }
  }
  // Item by item, main photo first.
  result.photos.sort((a, b) => a.code.localeCompare(b.code) || a.position - b.position);
  return result;
}
