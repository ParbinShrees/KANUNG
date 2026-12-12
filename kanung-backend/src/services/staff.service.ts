import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { inTransaction } from "../repositories/transaction.js";
import {
  createUser,
  findUserById,
  findUserForLogin,
  listUsers,
  lockActiveAdmins,
  setPassword,
  updateUser,
  type PublicUser,
} from "../repositories/user.repository.js";

const emailTaken = () => new AppError(409, "EMAIL_TAKEN", "A staff member with this email already exists.");

export const listStaff = listUsers;

/** `email` must already be normalised (trimmed, lower case). */
export async function createStaff(data: { name: string; email: string; password: string; role: Role }): Promise<PublicUser> {
  if (await findUserForLogin(data.email)) throw emailTaken();
  const user = await createUser({
    name: data.name,
    email: data.email,
    passwordHash: await bcrypt.hash(data.password, 12),
    role: data.role,
    mustChangePassword: true, // the admin knows this password, so the member must replace it (L-6)
  });
  // The unique index catches a request that added the same email in the meantime.
  if (!user) throw emailTaken();
  return user;
}

/**
 * Sets another member's password (L-4): ends their sessions and makes them choose their own.
 * Your own account needs the current password, so it goes through change-password instead.
 */
export async function setStaffPassword(actorId: string, id: string, password: string): Promise<PublicUser> {
  if (id === actorId) throw new AppError(403, "FORBIDDEN", "Use Change my password for your own account.");
  if (!(await findUserById(prisma, id))) throw new AppError(404, "NOT_FOUND", "Staff member not found.");
  const { user } = await setPassword(id, await bcrypt.hash(password, 12), { mustChangePassword: true });
  return user;
}

/**
 * Changes role and/or active. Removing the rights of the last active ADMIN is refused: the
 * check writes every active admin's row (lockActiveAdmins), so concurrent demotions conflict
 * instead of both passing.
 */
export function updateStaff(id: string, change: { role?: Role; active?: boolean }): Promise<PublicUser> {
  return inTransaction(async (db) => {
    const target = await findUserById(db, id);
    if (!target) throw new AppError(404, "NOT_FOUND", "Staff member not found.");

    const role = change.role ?? target.role;
    const active = change.active ?? target.active;
    if (role === target.role && active === target.active) return target;

    const removesAdmin = target.role === "ADMIN" && target.active && (role !== "ADMIN" || !active);
    if (removesAdmin && (await lockActiveAdmins(db)) <= 1) {
      throw new AppError(409, "LAST_ADMIN", "At least one active administrator is required.");
    }
    // Only the sent fields, so a concurrent edit of the other field is not undone (m-2).
    // A real change ends the member's sessions (L-3).
    return updateUser(db, id, { ...change, sessionVersion: { increment: 1 } });
  });
}
