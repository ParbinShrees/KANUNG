import { Prisma, type Role } from "@prisma/client";
import { prisma } from "../config/database.js";
import { hasCode, type Db } from "./transaction.js";

// All database access for staff users. Only findUserForLogin ever reads passwordHash.

/** The fields of a user that may leave the server. Never includes passwordHash. */
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  mustChangePassword: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

/** publicUserSelect plus sessionVersion, which stays on the server. */
const sessionUserSelect = { ...publicUserSelect, sessionVersion: true } satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

/** The one query that selects passwordHash, for checking a password at login or a reset link. */
export function findUserForLogin(email: string, by: "email" | "id" = "email") {
  return prisma.user.findUnique({ where: by === "id" ? { id: email } : { email }, select: { ...sessionUserSelect, passwordHash: true } });
}


export function findUserById(db: Db, id: string): Promise<PublicUser | null> {
  return db.user.findUnique({ where: { id }, select: publicUserSelect });
}

/** The user behind a session, read on every protected request. Adds sessionVersion. */
export function findSessionUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: sessionUserSelect });
}

/**
 * Ends every session of the user, but only if `sessionVersion` is still the one given,
 * so a stale cookie cannot end a newer session.
 */
export async function endSessions(id: string, sessionVersion: number): Promise<void> {
  await prisma.user.updateMany({ where: { id, sessionVersion }, data: { sessionVersion: { increment: 1 } } });
}

/**
 * Stores a new password hash and ends every session of the user. With `expectedSessionVersion`
 * it writes only while the version still matches, and returns null otherwise (m-2: an admin
 * reset that landed in between wins).
 */
export function setPassword(
  id: string,
  passwordHash: string,
  options: { mustChangePassword: boolean },
): Promise<{ user: PublicUser; sessionVersion: number }>;
export function setPassword(
  id: string,
  passwordHash: string,
  options: { mustChangePassword: boolean; expectedSessionVersion: number },
): Promise<{ user: PublicUser; sessionVersion: number } | null>;
export async function setPassword(
  id: string,
  passwordHash: string,
  { mustChangePassword, expectedSessionVersion }: { mustChangePassword: boolean; expectedSessionVersion?: number },
): Promise<{ user: PublicUser; sessionVersion: number } | null> {
  if (expectedSessionVersion !== undefined) {
    const { count } = await prisma.user.updateMany({
      where: { id, sessionVersion: expectedSessionVersion },
      data: { passwordHash, mustChangePassword, sessionVersion: { increment: 1 } },
    });
    const user = count === 1 ? await findUserById(prisma, id) : null;
    return user && { user, sessionVersion: expectedSessionVersion + 1 };
  }
  const { sessionVersion, ...user } = await prisma.user.update({
    where: { id },
    data: { passwordHash, mustChangePassword, sessionVersion: { increment: 1 } },
    select: sessionUserSelect,
  });
  return { user, sessionVersion };
}

export function listUsers(): Promise<PublicUser[]> {
  return prisma.user.findMany({ select: publicUserSelect, orderBy: { createdAt: "asc" } });
}

/** Returns null when the email is already taken (unique index). */
export async function createUser(data: Prisma.UserCreateInput): Promise<PublicUser | null> {
  try {
    return await prisma.user.create({ data, select: publicUserSelect });
  } catch (error) {
    if (hasCode(error, "P2002")) return null;
    throw error;
  }
}

export function updateUser(
  db: Db,
  id: string,
  data: { role?: Role; active?: boolean; sessionVersion?: { increment: 1 } },
) {
  return db.user.update({ where: { id }, data, select: publicUserSelect });
}

/**
 * Writes every active ADMIN's row and returns how many there are. Run inside a transaction
 * before removing admin rights: the write makes two concurrent demotions conflict (Mongo
 * P2034, retried by inTransaction) or wait on a row lock (MySQL), so the count is current.
 */
// shortcut: relies on the affected-rows count (MySQL can leave out rows whose value did not change, giving a spurious LAST_ADMIN), on the MySQL move (Task 13) use SELECT ... FOR UPDATE or an always-changing column.
export async function lockActiveAdmins(db: Db): Promise<number> {
  const { count } = await db.user.updateMany({ where: { role: "ADMIN", active: true }, data: { updatedAt: new Date() } });
  return count;
}
