import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLoginLimiter } from "../src/services/login-limiter.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const failTimes = (limiter: ReturnType<typeof createLoginLimiter>, key: string, times: number) => {
  for (let i = 0; i < times; i++) limiter.fail(key);
};

describe("login limiter", () => {
  it("allows 4 failures and blocks after the 5th", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    failTimes(limiter, "ip|a", 4);
    expect(limiter.check("ip|a")).toBe(0);

    limiter.fail("ip|a");
    expect(limiter.check("ip|a")).toBe(60);
  });

  it("counts each key on its own", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    failTimes(limiter, "ip|a", 5);

    expect(limiter.check("ip|a")).toBeGreaterThan(0);
    expect(limiter.check("ip|b")).toBe(0);
    expect(limiter.check("other-ip|a")).toBe(0);
  });

  it("reports the seconds until the oldest failure leaves the window, and unblocks after 60 s", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    limiter.fail("k");
    vi.advanceTimersByTime(10_000);
    failTimes(limiter, "k", 4);
    expect(limiter.check("k")).toBe(50);

    vi.advanceTimersByTime(49_500);
    expect(limiter.check("k")).toBe(1);

    vi.advanceTimersByTime(500);
    expect(limiter.check("k")).toBe(0);
  });

  it("forgets failures after a success (reset)", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    failTimes(limiter, "k", 4);
    limiter.reset("k");
    failTimes(limiter, "k", 4);

    expect(limiter.check("k")).toBe(0);
  });

  it("undo removes only the most recent failure", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    failTimes(limiter, "k", 5);
    limiter.undo("k");
    expect(limiter.check("k")).toBe(0);

    limiter.fail("k");
    expect(limiter.check("k")).toBe(60);
  });

  it("undo on an unknown key does nothing", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });

    limiter.undo("k");

    expect(limiter.check("k")).toBe(0);
    expect(limiter.size()).toBe(0);
  });

  it("sweeps expired keys so memory stays bounded", () => {
    const limiter = createLoginLimiter({ max: 5, windowMs: 60_000 });
    for (let i = 0; i <= 1000; i++) limiter.fail(`old-${i}`);
    vi.advanceTimersByTime(60_000);

    limiter.fail("new");

    expect(limiter.size()).toBe(1);
  });
});
