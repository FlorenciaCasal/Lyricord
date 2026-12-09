import "server-only";

import { prisma } from "@/lib/prisma";
import { deleteRevenueCatCustomer } from "@/lib/account-deletion/revenuecat-client";

const LEASE_MS = 5 * 60 * 1000;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000];

export async function processAccountDeletionRequest(id: string, fetchImpl: typeof fetch = fetch) {
  const leaseUntil = new Date(Date.now() + LEASE_MS);
  const claimed = await prisma.accountDeletionRequest.updateMany({
    where: { id, revenueCatStatus: { in: ["pending", "processing"] }, revenueCatNextAttemptAt: { lte: new Date() } },
    data: { revenueCatStatus: "processing", revenueCatNextAttemptAt: leaseUntil },
  });
  if (claimed.count !== 1) return false;
  const request = await prisma.accountDeletionRequest.findUniqueOrThrow({ where: { id } });
  try {
    await deleteRevenueCatCustomer(request.revenueCatAppUserId, fetchImpl);
    await prisma.accountDeletionRequest.update({
      where: { id },
      data: { revenueCatStatus: "completed", revenueCatCompletedAt: new Date(), revenueCatLastError: null },
    });
    return true;
  } catch (error) {
    const attempts = request.revenueCatAttempts + 1;
    const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
    await prisma.accountDeletionRequest.update({
      where: { id },
      data: {
        revenueCatStatus: "pending",
        revenueCatAttempts: attempts,
        revenueCatNextAttemptAt: new Date(Date.now() + delay),
        revenueCatLastError: error instanceof Error ? error.message.slice(0, 160) : "UNKNOWN",
      },
    });
    return false;
  }
}

export async function requeueRevenueCatDeletionForAppUserIds(appUserIds: string[]) {
  if (appUserIds.length === 0) return;
  await prisma.accountDeletionRequest.updateMany({
    where: {
      OR: [
        { userId: { in: appUserIds } },
        { revenueCatAppUserId: { in: appUserIds } },
      ],
    },
    data: {
      revenueCatStatus: "pending",
      revenueCatNextAttemptAt: new Date(),
      revenueCatCompletedAt: null,
    },
  });
}

export async function processPendingAccountDeletions(limit = 10) {
  const requests = await prisma.accountDeletionRequest.findMany({
    where: { revenueCatStatus: { in: ["pending", "processing"] }, revenueCatNextAttemptAt: { lte: new Date() } },
    select: { id: true }, orderBy: { createdAt: "asc" }, take: limit,
  });
  let completed = 0;
  for (const request of requests) if (await processAccountDeletionRequest(request.id)) completed += 1;
  return { attempted: requests.length, completed };
}
