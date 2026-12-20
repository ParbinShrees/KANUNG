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

/**
 * Sends an email (plain text, plus HTML when given) through the shop's Gmail account. Without a Gmail login in .env or a
 * receiving address, the email is printed in the server console instead, so local runs still work.
 */
export async function sendMail(mail: Mail): Promise<"sent" | "printed"> {
  const smtp = gmail();
  if (!smtp || mail.to.length === 0) {
    if (process.env.NODE_ENV !== "test") {
      const why = !smtp ? "no SMTP_USER / SMTP_PASS in .env" : "no receiving address on the Email settings page";
      console.log(`[email printed, not sent: ${why}]\nTo: ${mail.to.join(", ") || "-"}\nSubject: ${mail.subject}\n${mail.text}\n`);
    }
    return "printed";
  }
  await smtp.sendMail({ from: `KANUNG <${process.env.SMTP_USER}>`, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  return "sent";
}
