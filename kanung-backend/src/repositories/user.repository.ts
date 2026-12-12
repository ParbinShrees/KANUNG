import { Prisma, type Role } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { Db } from "./transaction.js";

// All database access for staff users. Only findUserForLogin ever reads passwordHash.

/** The fields of a user that may leave the server. Never includes passwordHash. */
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** The one query that selects passwordHash, for checking a password at login. */
export function findUserForLogin(email: string) {
  return prisma.user.findUnique({ where: { email }, select: { ...publicUserSelect, passwordHash: true } });
}

export async function findUserById(db: Db, id: string): Promise<PublicUser | null> {
  try {
    return await db.user.findUnique({ where: { id }, select: publicUserSelect });
  } catch (error) {
    // shortcut: Mongo id format (P2023 = malformed ObjectId) read as not found; drop after Task 13.
    if (hasCode(error, "P2023")) return null;
    throw error;
  }
}

/** The user behind a session, read on every protected request. */
export const findSessionUser = (id: string) => findUserById(prisma, id);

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

export function updateUser(db: Db, id: string, data: { role?: Role; active?: boolean }) {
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
