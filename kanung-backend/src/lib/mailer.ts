import nodemailer, { type Transporter } from "nodemailer";

export interface Mail {
  to: string[];
  subject: string;
  text: string;
  /** Optional designed version; `text` stays as the fallback for plain-text email apps. */
  html?: string;
}

let transport: Transporter | null | undefined;

// The Gmail login (address and app password) comes only from .env, never from code or the database.
function gmail(): Transporter | null {
  if (transport === undefined) {
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    // Tests never send real email, even when the owner's .env has a Gmail login.
    const allowed = process.env.NODE_ENV !== "test";
    transport = allowed && user && pass ? nodemailer.createTransport({ service: "gmail", auth: { user, pass } }) : null;
  }
  return transport;
}

// Free hosts that block Gmail's SMTP ports (DEPLOY-FREE.md) send through a Google Apps Script in the shop's Gmail
// instead, over HTTPS. Its web address and shared secret come only from the environment.
function relay(): { url: string; secret: string } | null {
  const url = process.env.MAIL_RELAY_URL?.trim();
  const secret = process.env.MAIL_RELAY_SECRET?.trim();
  return process.env.NODE_ENV !== "test" && url && secret ? { url, secret } : null;
}

/** Whether the shop can really send email (a relay or a Gmail login is set up); never the login itself. */
export const mailConfigured = () => Boolean(relay() ?? gmail());

export async function sendThroughRelay({ url, secret }: { url: string; secret: string }, mail: Mail) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html ?? "" }),
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
  if (!res.ok || !body?.ok) throw new Error(`Email relay failed: ${body?.error ?? res.status}`);
}

/**
 * Sends an email (plain text, plus HTML when given) from the shop's Gmail account: through the Apps Script relay when
 * it is set up, otherwise through Gmail's SMTP with the app password. Without either, or without a receiving address,
 * the email is printed in the server console instead, so local runs still work.
 */
export async function sendMail(mail: Mail): Promise<"sent" | "printed"> {
  const viaRelay = relay();
  const smtp = viaRelay ? null : gmail();
  if (viaRelay && mail.to.length > 0) {
    await sendThroughRelay(viaRelay, mail);
    return "sent";
  }
  if (!smtp || mail.to.length === 0) {
    if (process.env.NODE_ENV !== "test") {
      const why = !viaRelay && !smtp ? "no MAIL_RELAY_URL or SMTP_USER / SMTP_PASS in .env" : "no receiving address on the Email settings page";
      console.log(`[email printed, not sent: ${why}]\nTo: ${mail.to.join(", ") || "-"}\nSubject: ${mail.subject}\n${mail.text}\n`);
    }
    return "printed";
  }
  await smtp.sendMail({ from: `KANUNG <${process.env.SMTP_USER}>`, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  return "sent";
}
