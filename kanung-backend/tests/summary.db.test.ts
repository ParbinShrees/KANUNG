import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/config/database.js";
import { resetDatabase } from "./helpers/db.js";

const sendMail = vi.hoisted(() => vi.fn(async (_mail: { to: string[]; subject: string; text: string }) => "sent" as const));
vi.mock("../src/lib/mailer.js", () => ({ sendMail }));
const { nepalClock, sendDailySummaryIfDue } = await import("../src/services/summary.service.js");

// 14:15 UTC is 20:00 in Nepal (UTC+5:45).
const at = (utc: string) => new Date(`2026-12-19T${utc}:00Z`);

beforeEach(async () => {
  sendMail.mockClear();
  await resetDatabase(prisma);
  await prisma.siteSettings.upsert({
    where: { key: "default" },
    update: { alertEmails: "owner@example.com", dailySummaryOn: true, dailySummaryTime: "20:00", dailySummarySent: null },
    create: { key: "default", storeName: "KANUNG", alertEmails: "owner@example.com" },
  });
});
afterAll(() => prisma.$disconnect());

describe("daily summary", () => {
  it("reads Nepal time", () => {
    expect(nepalClock(at("14:15"))).toEqual({ date: "2026-12-19", time: "20:00" });
    expect(nepalClock(at("18:20"))).toEqual({ date: "2026-12-20", time: "00:05" });
  });

  it("sends once a day after the set time, to the saved addresses", async () => {
    expect(await sendDailySummaryIfDue(at("14:14"))).toBe(false);
    expect(await sendDailySummaryIfDue(at("14:15"))).toBe(true);
    expect(sendMail).toHaveBeenCalledOnce();
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toEqual(["owner@example.com"]);
    expect(mail.subject).toBe("KANUNG daily summary 2026-12-19: Rs 0");
    expect(mail.text).toContain("Profit: Rs 0");
    expect(mail.text).toContain("Bank transfers waiting to be checked: 0");

    // Later checks the same day, even two at once, send nothing more.
    expect(await Promise.all([sendDailySummaryIfDue(at("15:00")), sendDailySummaryIfDue(at("15:00"))])).toEqual([false, false]);
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it("sends nothing when switched off", async () => {
    await prisma.siteSettings.update({ where: { key: "default" }, data: { dailySummaryOn: false } });
    expect(await sendDailySummaryIfDue(at("16:00"))).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });
});
