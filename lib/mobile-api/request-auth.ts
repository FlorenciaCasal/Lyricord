import "server-only";

import { verifyMobileAccessToken } from "@/lib/mobile-api/tokens";
import { prisma } from "@/lib/prisma";
import { mobileAccountDeleted, mobileApiError } from "@/lib/mobile-api/errors";

export function getMobileUserId(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? verifyMobileAccessToken(match[1])?.userId ?? null : null;
}

export type MobileIdentity =
  | { status: "authenticated"; userId: string }
  | { status: "account-deleted"; userId: string }
  | { status: "unauthorized" };

export async function getMobileIdentity(request: Request): Promise<MobileIdentity> {
  const userId = getMobileUserId(request);
  if (!userId) return { status: "unauthorized" };
  const [user, deletion] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
    prisma.accountDeletionRequest.findUnique({ where: { userId }, select: { id: true } }),
  ]);
  if (user) return { status: "authenticated", userId };
  if (deletion) return { status: "account-deleted", userId };
  return { status: "unauthorized" };
}

export async function authorizeMobileRequest(request: Request) {
  const identity = await getMobileIdentity(request);
  if (identity.status === "account-deleted") return { response: mobileAccountDeleted(identity.userId) } as const;
  if (identity.status === "unauthorized") {
    return { response: mobileApiError(401, "UNAUTHORIZED", "Sesión inválida o vencida.") } as const;
  }
  return { userId: identity.userId } as const;
}
