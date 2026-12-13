import { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";

/** A database handle: the shared client, or the client of a running transaction. */
export type Db = Prisma.TransactionClient;

export const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

const MAX_ATTEMPTS = 5;

const isWriteConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";

/**
 * Runs `work` in one transaction: everything in it is saved, or nothing is. When two
 * requests change the same rows at the same moment, the database aborts one of them
 * with a write conflict or deadlock; that one is retried, and then sees the other's change.
 */
export async function inTransaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work);
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isWriteConflict(error)) throw error;
      // Random back-off so the retries of competing requests do not collide again.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * attempt));
    }
  }
}
