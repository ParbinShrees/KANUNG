// Prices are stored in paisa (Rs 999 = 99900). The UI shows and takes rupees.

export const formatRupees = (paisa: number) =>
  `Rs ${(paisa / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "999.50" -> 99950; empty or invalid -> null. */
export function toPaisa(rupees: string): number | null {
  const value = Number(rupees.replace(/,/g, "").trim());
  return rupees.trim() !== "" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

export const toRupeesInput = (paisa: number) => String(paisa / 100);
