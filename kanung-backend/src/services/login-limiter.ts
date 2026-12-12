// Counts failed logins per key (IP + email) in a rolling window. Uses Date.now(), so tests
// can move time with fake timers.
// shortcut: per-process memory; move to a DB/Redis store if the API ever runs more than one process.

const SWEEP_ABOVE_KEYS = 1000;

export type LoginLimiter = ReturnType<typeof createLoginLimiter>;

export function createLoginLimiter({ max = 5, windowMs = 60_000 } = {}) {
  const failures = new Map<string, number[]>();
  const recent = (key: string, now: number) => (failures.get(key) ?? []).filter((time) => time > now - windowMs);

  return {
    /** Seconds until this key may try again; 0 when it is not blocked. */
    check(key: string): number {
      const now = Date.now();
      const times = recent(key, now);
      if (times.length < max) return 0;
      return Math.ceil((times[times.length - max] + windowMs - now) / 1000);
    },
    fail(key: string): void {
      const now = Date.now();
      if (failures.size > SWEEP_ABOVE_KEYS) {
        for (const old of failures.keys()) if (recent(old, now).length === 0) failures.delete(old);
      }
      failures.set(key, [...recent(key, now), now]);
    },
    /** Takes back the most recent failure, for an attempt counted up front that turned out not to be one. */
    undo(key: string): void {
      const times = failures.get(key);
      if (!times) return;
      times.pop();
      if (times.length === 0) failures.delete(key);
    },
    reset(key: string): void {
      failures.delete(key);
    },
    size: () => failures.size,
  };
}
