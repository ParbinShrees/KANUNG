// Building blocks for the HTML emails (sale receipt, daily summary). Email apps ignore most CSS,
// so everything is tables with inline styles. Every value that came from a person goes through esc().

const INK = "#1c1917";
const MUTED = "#78716c";
const LINE = "#e7e5e4";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (value: string | number) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const rupees = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Date and time in Nepal, e.g. "20 Dec 2026, 8:05 PM". */
export const nepalTime = (date: Date) =>
  date.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

/** A small pill: dark for good news (paid), amber for waiting, red for rejected. */
export function badge(text: string, tone: "good" | "wait" | "bad") {
  const [bg, fg] = { good: ["#dcfce7", "#166534"], wait: ["#fef3c7", "#92400e"], bad: ["#fee2e2", "#991b1b"] }[tone];
  return `<span style="display:inline-block;white-space:nowrap;padding:3px 10px;border-radius:999px;background:${bg};color:${fg};font-size:12px;font-weight:600">${esc(text)}</span>`;
}

export function button(label: string, href: string) {
  return `<a href="${esc(href)}" style="display:inline-block;padding:11px 20px;border-radius:8px;background:${INK};color:#ffffff;text-decoration:none;font-size:14px;font-weight:600">${esc(label)}</a>`;
}

/** Label / value rows, e.g. customer and payment details. Values are escaped. */
export function details(rows: [string, string | null | undefined][]) {
  const cells = rows
    .filter(([, value]) => value)
    .map(([label, value]) => `<tr><td style="padding:4px 0;color:${MUTED};font-size:13px;width:120px;vertical-align:top">${esc(label)}</td><td style="padding:4px 0;font-size:14px">${esc(value!)}</td></tr>`)
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table>`;
}

/** A table with a header row; the last column is right-aligned (amounts). Cells are escaped. */
export function table(head: string[], rows: (string | number)[][], foot: [string, string][] = []) {
  const th = head
    .map((h, i) => `<th align="${i === head.length - 1 || i === head.length - 2 ? "right" : "left"}" style="padding:8px 0;border-bottom:1px solid ${LINE};color:${MUTED};font-size:12px;font-weight:600">${esc(h)}</th>`)
    .join("");
  const tr = rows
    .map(
      (row) =>
        `<tr>${row.map((cell, i) => `<td align="${i === row.length - 1 || i === row.length - 2 ? "right" : "left"}" style="padding:10px 0;border-bottom:1px solid ${LINE};font-size:14px;vertical-align:top${i > 0 ? ";padding-left:12px;white-space:nowrap" : ""}">${cell}</td>`).join("")}</tr>`,
    )
    .join("");
  const tf = foot
    .map(
      ([label, value], i) =>
        `<tr><td colspan="${head.length - 1}" align="right" style="padding:${i === 0 ? 12 : 4}px 0 0;font-size:${i === foot.length - 1 ? 16 : 14}px;${i === foot.length - 1 ? "font-weight:700" : `color:${MUTED}`}">${esc(label)}</td><td align="right" style="padding:${i === 0 ? 12 : 4}px 0 0 12px;white-space:nowrap;font-size:${i === foot.length - 1 ? 16 : 14}px;${i === foot.length - 1 ? "font-weight:700" : ""}">${esc(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody>${tf}</table>`;
}

/** Figures side by side, two per row, e.g. online / in-store. Labels and values are escaped. */
export function stats(items: [string, string][]) {
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(
      `<tr>${items
        .slice(i, i + 2)
        .map(([label, value]) => `<td width="48%" style="padding:12px;border:1px solid ${LINE};border-radius:8px;vertical-align:top"><div style="color:${MUTED};font-size:12px">${esc(label)}</div><div style="margin-top:4px;font-size:18px;font-weight:600">${esc(value)}</div></td>`)
        .join('<td width="4%" style="font-size:0">&nbsp;</td>')}</tr><tr><td colspan="3" height="8" style="font-size:0">&nbsp;</td></tr>`,
    );
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>`;
}

export const section = (title: string, body: string) =>
  `<tr><td style="padding:20px 28px 0"><div style="margin:0 0 8px;font-size:13px;font-weight:600;color:${MUTED}">${esc(title)}</div>${body}</td></tr>`;

/**
 * The whole email: store name on top, a heading block, the sections, then a footer with the
 * store's contact line. `preheader` is the grey preview line inbox lists show.
 */
export function layout(o: { preheader: string; store: { name: string; phone?: string | null; address?: string | null }; heading: string; sub: string; aside?: string; sections: string[]; action?: string }) {
  const contact = [o.store.address, o.store.phone].filter(Boolean).join(" · ");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f4;font-family:${FONT};color:${INK}">
<div style="display:none;max-height:0;overflow:hidden">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:12px">
<tr><td style="padding:24px 28px 0;font-size:15px;font-weight:700;letter-spacing:0.02em">${esc(o.store.name)}</td></tr>
<tr><td style="padding:16px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:top"><div style="font-size:22px;font-weight:700;line-height:1.3">${esc(o.heading)}</div><div style="margin-top:4px;color:${MUTED};font-size:14px">${esc(o.sub)}</div></td>
${o.aside ? `<td align="right" style="vertical-align:top;padding-left:12px">${o.aside}</td>` : ""}
</tr></table></td></tr>
${o.sections.join("\n")}
${o.action ? `<tr><td style="padding:24px 28px 0">${o.action}</td></tr>` : ""}
<tr><td style="padding:24px 28px;color:${MUTED};font-size:12px;line-height:1.5">${contact ? `${esc(contact)}<br>` : ""}Sent by the ${esc(o.store.name)} back office.</td></tr>
</table></td></tr></table></body></html>`;
}
