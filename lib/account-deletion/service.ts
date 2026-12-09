import "server-only";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export type DeleteAccountResult =
  | { status: "deleted"; requestId: string }
  | { status: "already-deleted"; requestId: string }
  | { status: "invalid-password" }
  | { status: "not-found" };

const SERIALIZABLE_RETRIES = 3;

function isPrismaError(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

export async function deleteAccountPermanently(userId: string, password: string): Promise<DeleteAccountResult> {
  const existingDeletion = await prisma.accountDeletionRequest.findUnique({ where: { userId }, select: { id: true } });
  if (existingDeletion) return { status: "already-deleted", requestId: existingDeletion.id };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, passwordHash: true } });
  if (!user) return { status: "not-found" };
  if (!(await bcrypt.compare(password, user.passwordHash))) return { status: "invalid-password" };

  for (let attempt = 0; attempt < SERIALIZABLE_RETRIES; attempt += 1) {
    try {
      return await prisma.$transaction(async (transaction) => {
        const current = await transaction.user.findUnique({
          where: { id: userId },
          select: { passwordHash: true, mobileSessions: { select: { tokenHash: true } } },
        });
        if (!current) {
          const deletion = await transaction.accountDeletionRequest.findUnique({ where: { userId }, select: { id: true } });
          return deletion ? { status: "already-deleted", requestId: deletion.id } : { status: "not-found" };
        }
        if (current.passwordHash !== user.passwordHash) return { status: "invalid-password" };
        const deletion = await transaction.accountDeletionRequest.create({
          data: {
            userId,
            revenueCatAppUserId: userId,
            deletedMobileSessions: { create: current.mobileSessions.map(({ tokenHash }) => ({ tokenHash })) },
          },
          select: { id: true },
        });
        await transaction.user.delete({ where: { id: userId } });
        return { status: "deleted", requestId: deletion.id };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isPrismaError(error, "P2002")) {
        const deletion = await prisma.accountDeletionRequest.findUniqueOrThrow({ where: { userId }, select: { id: true } });
        return { status: "already-deleted", requestId: deletion.id };
      }
      if (isPrismaError(error, "P2034") && attempt + 1 < SERIALIZABLE_RETRIES) continue;
      throw error;
    }
  }
  throw new Error("ACCOUNT_DELETION_SERIALIZATION_RETRIES_EXHAUSTED");
}
