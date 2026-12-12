import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/config/database.js";
import { inTransaction } from "../src/repositories/transaction.js";
import {
  createUser,
  endSessions,
  findSessionUser,
  findUserById,
  findUserForLogin,
  listUsers,
  lockActiveAdmins,
  publicUserSelect,
  setPassword,
  updateUser,
} from "../src/repositories/user.repository.js";
import { ensureIndexes } from "../prisma/indexes.js";
import { resetDatabase } from "./helpers/db.js";

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

let counter = 0;

function newUser(data: { role?: "ADMIN" | "MANAGER" | "CASHIER" | "STAFF"; active?: boolean; email?: string } = {}) {
  counter++;
  return createUser({
    name: `User ${counter}`,
    email: data.email ?? `user${counter}@kanung.test`,
    passwordHash: "hash-secret",
    role: data.role ?? "STAFF",
    ...(data.active !== undefined && { active: data.active }),
  });
}

describe("active backfill", () => {
  it("a user stored before `active` existed reads as active after ensureIndexes", async () => {
    const now = { $date: new Date().toISOString() };
    await prisma.$runCommandRaw({
      insert: "users",
      documents: [{ name: "Old", email: "old@kanung.test", passwordHash: "x", role: "ADMIN", createdAt: now, updatedAt: now }],
    });

    await ensureIndexes(prisma);

    const user = await findUserForLogin("old@kanung.test");
    expect(user?.active).toBe(true);
    expect(await lockActiveAdmins(prisma)).toBe(1);
  });

  it("a user stored before sessionVersion and mustChangePassword existed reads as 0 and false", async () => {
    const now = { $date: new Date().toISOString() };
    await prisma.$runCommandRaw({
      insert: "users",
      documents: [
        { name: "Old", email: "old@kanung.test", passwordHash: "x", role: "ADMIN", active: true, createdAt: now, updatedAt: now },
      ],
    });

    await ensureIndexes(prisma);

    const login = await findUserForLogin("old@kanung.test");
    expect(login?.mustChangePassword).toBe(false);
    expect((await findSessionUser(login!.id))?.sessionVersion).toBe(0);
  });
});

describe("session version and password", () => {
  it("publicUserSelect has mustChangePassword and never sessionVersion or passwordHash", async () => {
    expect(Object.keys(publicUserSelect)).toContain("mustChangePassword");
    expect(Object.keys(publicUserSelect)).not.toContain("sessionVersion");
    expect(Object.keys(publicUserSelect)).not.toContain("passwordHash");

    const created = await newUser();
    expect(created?.mustChangePassword).toBe(false);
    expect(created).not.toHaveProperty("sessionVersion");
    expect(await findUserById(prisma, created!.id)).not.toHaveProperty("sessionVersion");
    expect((await listUsers())[0]).not.toHaveProperty("sessionVersion");
  });

  it("findSessionUser adds sessionVersion, without passwordHash", async () => {
    const created = await newUser();
    const session = await findSessionUser(created!.id);
    expect(session).toEqual({ ...created, sessionVersion: 0 });
    expect(session).not.toHaveProperty("passwordHash");
    expect(await findSessionUser("not-an-id")).toBeNull();
  });

  it("endSessions increments only when the version still matches", async () => {
    const created = await newUser();

    await endSessions(created!.id, 0);
    expect((await findSessionUser(created!.id))?.sessionVersion).toBe(1);

    // A stale copy (version 0) cannot end the newer session.
    await endSessions(created!.id, 0);
    expect((await findSessionUser(created!.id))?.sessionVersion).toBe(1);
  });

  it("setPassword stores the hash, sets the flag, increments sessionVersion and returns both", async () => {
    const created = await newUser();

    const result = await setPassword(created!.id, "new-hash", { mustChangePassword: true });
    expect(result).toEqual({ user: { ...created, mustChangePassword: true }, sessionVersion: 1 });
    expect(result.user).not.toHaveProperty("passwordHash");
    expect(result.user).not.toHaveProperty("sessionVersion");
    expect((await findUserForLogin(created!.email))?.passwordHash).toBe("new-hash");

    const again = await setPassword(created!.id, "newer-hash", { mustChangePassword: false });
    expect(again).toEqual({ user: { ...created, mustChangePassword: false }, sessionVersion: 2 });
  });

  it("setPassword with an expected sessionVersion writes only while it still matches (m-2)", async () => {
    const created = await newUser();
    await setPassword(created!.id, "admin-hash", { mustChangePassword: true }); // version 1

    // A stale expected version (0) changes nothing.
    expect(await setPassword(created!.id, "member-hash", { mustChangePassword: false, expectedSessionVersion: 0 })).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: created!.id } })).toMatchObject({
      passwordHash: "admin-hash",
      mustChangePassword: true,
      sessionVersion: 1,
    });

    // The current version writes and increments.
    const result = await setPassword(created!.id, "member-hash", { mustChangePassword: false, expectedSessionVersion: 1 });
    expect(result).toEqual({ user: { ...created, mustChangePassword: false }, sessionVersion: 2 });
    expect((await findUserForLogin(created!.email))?.passwordHash).toBe("member-hash");
  });
});

describe("user repository", () => {
  it("public reads never return passwordHash; only the login lookup does", async () => {
    const created = await newUser();
    expect(created).not.toBeNull();
    expect(created).not.toHaveProperty("passwordHash");
    expect(Object.keys(publicUserSelect)).not.toContain("passwordHash");

    const found = await findUserById(prisma, created!.id);
    expect(found).toEqual({ ...created });
    expect(found).not.toHaveProperty("passwordHash");

    const [listed] = await listUsers();
    expect(listed).not.toHaveProperty("passwordHash");

    const updated = await updateUser(prisma, created!.id, { role: "MANAGER" });
    expect(updated).toMatchObject({ id: created!.id, role: "MANAGER" });
    expect(updated).not.toHaveProperty("passwordHash");

    expect((await findUserForLogin(created!.email))?.passwordHash).toBe("hash-secret");
  });

  it("new users are active", async () => {
    expect((await newUser())?.active).toBe(true);
  });

  it("createUser with a duplicate email returns null", async () => {
    await newUser({ email: "same@kanung.test" });
    expect(await newUser({ email: "same@kanung.test" })).toBeNull();
  });

  it("listUsers is ordered by createdAt ascending", async () => {
    const first = await newUser();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await newUser();
    expect((await listUsers()).map((user) => user.id)).toEqual([first!.id, second!.id]);
  });

  it("findUserById returns null for an unknown or malformed id", async () => {
    expect(await findUserById(prisma, "000000000000000000000000")).toBeNull();
    expect(await findUserById(prisma, "not-an-id")).toBeNull();
  });

  it("lockActiveAdmins counts only active admins and works inside a transaction", async () => {
    await newUser({ role: "ADMIN" });
    await newUser({ role: "ADMIN" });
    await newUser({ role: "ADMIN", active: false });
    await newUser({ role: "MANAGER" });

    expect(await inTransaction((db) => lockActiveAdmins(db))).toBe(2);
  });
});
