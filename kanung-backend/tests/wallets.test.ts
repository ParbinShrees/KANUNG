import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { esewaSignature } from "../src/lib/wallets.js";

it("signs eSewa's three fields in the documented order", () => {
  const expected = createHmac("sha256", "secret").update("total_amount=100,transaction_uuid=11-201-13,product_code=EPAYTEST").digest("base64");
  expect(esewaSignature("100", "11-201-13", "EPAYTEST", "secret")).toBe(expected);
});
