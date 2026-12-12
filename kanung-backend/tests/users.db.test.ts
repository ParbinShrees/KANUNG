import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/config/database.js";
import { inTransaction } from "../src/repositories/transaction.js";
import {
  createUser,
  findUserById,
  findUserForLogin,
  listUsers,
  lockActiveAdmins,
  publicUserSelect,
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
