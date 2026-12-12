import { expect } from "vitest";

const MONEY_KEY = /^(price|cost.*|total|subtotal|discount|amount|value)$/i;
const DATE_LIKE = /^\d{4}-\d{2}-\d{2}T/;

/** R-11: money values are whole paisa (integers) and date strings are ISO 8601 UTC ending in "Z". */
export function expectApiConventions(body: unknown, path = "body"): void {
  if (Array.isArray(body)) return body.forEach((item, i) => expectApiConventions(item, `${path}[${i}]`));
  if (body === null || typeof body !== "object") return;
  for (const [key, value] of Object.entries(body)) {
    const at = `${path}.${key}`;
    if (MONEY_KEY.test(key) && value !== null) expect(Number.isInteger(value), `${at} must be integer paisa`).toBe(true);
    if (typeof value === "string" && DATE_LIKE.test(value)) {
      expect(value, `${at} must be UTC`).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    }
    expectApiConventions(value, at);
  }
}
