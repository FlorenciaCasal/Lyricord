import "server-only";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  createMobileAccessToken,
  createMobileRefreshToken,
  getMobileRefreshTokenExpiresAt,
  hashMobileRefreshToken,
  MOBILE_ACCESS_TOKEN_TTL_SECONDS,
} from "@/lib/mobile-api/tokens";

export async function authenticateMobileCredentials(emailInput: string, password: string) {
  const email = emailInput.trim().toLowerCase();
  if (!email || !password) return null;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, passwordHash: true },
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return null;
  return { id: user.id, email: user.email };
}

export async function createMobileSession(userId: string) {
  const refreshToken = createMobileRefreshToken();
  const refreshTokenExpiresAt = getMobileRefreshTokenExpiresAt();
  await prisma.mobileSession.create({
    data: {
      userId,
      tokenHash: hashMobileRefreshToken(refreshToken),
      expiresAt: refreshTokenExpiresAt,
    },
  });
  return {
    accessToken: createMobileAccessToken(userId),
    accessTokenExpiresIn: MOBILE_ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
    refreshTokenExpiresAt: refreshTokenExpiresAt.toISOString(),
  };
}

export async function rotateMobileSession(refreshToken: string) {
  const tokenHash = hashMobileRefreshToken(refreshToken);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (transaction) => {
        const session = await transaction.mobileSession.findUnique({
          where: { tokenHash },
          select: { id: true, userId: true, expiresAt: true, revokedAt: true },
        });
        if (!session) {
          const deleted = await transaction.deletedMobileSession.findUnique({
            where: { tokenHash },
            select: { accountDeletionRequest: { select: { userId: true } } },
          });
          return deleted
            ? { status: "account-deleted" as const, ownerUserId: deleted.accountDeletionRequest.userId }
            : { status: "invalid" as const };
        }
        if (session.revokedAt || session.expiresAt <= new Date()) return { status: "invalid" as const };

        const nextRefreshToken = createMobileRefreshToken();
        const nextTokenHash = hashMobileRefreshToken(nextRefreshToken);
        const nextExpiresAt = getMobileRefreshTokenExpiresAt();
        const rotated = await transaction.mobileSession.updateMany({
          where: { id: session.id, tokenHash, revokedAt: null },
          data: { tokenHash: nextTokenHash, expiresAt: nextExpiresAt },
        });
        if (rotated.count !== 1) return { status: "invalid" as const };

        return {
          status: "rotated" as const,
          tokens: {
            accessToken: createMobileAccessToken(session.userId),
            accessTokenExpiresIn: MOBILE_ACCESS_TOKEN_TTL_SECONDS,
            refreshToken: nextRefreshToken,
            refreshTokenExpiresAt: nextExpiresAt.toISOString(),
          },
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
      if (retryable && attempt < 2) continue;
      throw error;
    }
  }
  return { status: "invalid" as const };
}

export async function revokeMobileSession(refreshToken: string) {
  await prisma.mobileSession.updateMany({
    where: { tokenHash: hashMobileRefreshToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
