/** One size and colour of a product, as its labels show it. */
export interface LabelRow {
  id: string;
  productName: string;
  size: string;
  color: string;
  sku: string;
  price: number; // paisa
  stock: number;
}

// A4 sticker sheet: 3 × 8 labels of 70 × 37 mm. Label printer: one 50 × 25 mm label per page.
export const LABEL_FORMATS = {
  a4: { perPage: 24, page: "A4", width: 70, height: 37 },
  roll: { perPage: 1, page: "50mm 25mm", width: 50, height: 25 },
} as const;
export type LabelFormat = keyof typeof LABEL_FORMATS;

export const MAX_COPIES = 1000;

/** Labels for one row: what was typed (a whole number, 0 to 1000), or its current stock before anything is typed. */
export function copiesOf(row: LabelRow, typed?: string): number {
  if (typed === undefined) return Math.min(MAX_COPIES, Math.max(0, row.stock));
  const n = Number(typed);
  return typed.trim() !== "" && Number.isInteger(n) && n >= 0 ? Math.min(n, MAX_COPIES) : 0;
}

/** Every label to print, in row order, cut into pages. */
export function labelPages(rows: LabelRow[], typed: Record<string, string>, format: LabelFormat): LabelRow[][] {
  const labels = rows.flatMap((row) => Array.from({ length: copiesOf(row, typed[row.id]) }, () => row));
  const { perPage } = LABEL_FORMATS[format];
  return Array.from({ length: Math.ceil(labels.length / perPage) }, (_, i) => labels.slice(i * perPage, (i + 1) * perPage));
}
