import "server-only";

import { prisma } from "@/lib/prisma";
import { buildPremiumStatus, type PremiumStatus } from "@/lib/premium/rules";
import {
  deriveRevenueCatEntitlementStatus, revenueCatDateFromMs, revenueCatStringOrNull,
  shouldApplyRevenueCatEvent, type RevenueCatWebhookEvent,
} from "@/lib/premium/revenuecat-rules";
import type { getCurrentPremiumSnapshot } from "@/lib/premium/revenuecat-transfer-rules";

export type { MusumPlan, PremiumEntitlements, PremiumLimits, PremiumStatus } from "@/lib/premium/rules";
export { FREE_LIMITS, getRevenueCatAppUserId, isWithinLimit, PREMIUM_LIMITS } from "@/lib/premium/rules";

export async function getPremiumStatusForUser(userId: string): Promise<PremiumStatus> {
  const [user, premiumEntitlement, activeSongs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { plan: true },
    }),
    prisma.revenueCatEntitlement.findFirst({
      where: {
        userId,
        entitlementId: "premium",
        status: "active",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    }),
    prisma.song.count({ where: { userId, deletedAt: null } }),
  ]);

  const status = premiumEntitlement ? buildPremiumStatus("premium") : buildPremiumStatus(user?.plan);
  return { ...status, usage: { activeSongs } };
}

export async function findUserByRevenueCatAppUserId(appUserId: string) {
  return prisma.user.findUnique({
    where: { id: appUserId },
    select: { id: true },
  });
}

export async function isDeletedRevenueCatAppUserId(appUserId: string) {
  return Boolean(await prisma.accountDeletionRequest.findFirst({
    where: { OR: [{ userId: appUserId }, { revenueCatAppUserId: appUserId }] },
    select: { id: true },
  }));
}

export async function getRevenueCatEntitlementCheckpoint(userId: string, entitlementId: string) {
  return prisma.revenueCatEntitlement.findUnique({
    where: {
      userId_entitlementId: {
        userId,
        entitlementId,
      },
    },
    select: {
      lastEventId: true,
      lastEventAt: true,
    },
  });
}

export async function upsertRevenueCatEntitlement(input: {
  userId: string;
  appUserId: string;
  entitlementId: string;
  productId?: string | null;
  status: string;
  expiresAt?: Date | null;
  environment?: string | null;
  originalTransactionId?: string | null;
  lastEventId?: string | null;
  lastEventType?: string | null;
  lastEventAt?: Date | null;
}) {
  return prisma.revenueCatEntitlement.upsert({
    where: {
      userId_entitlementId: {
        userId: input.userId,
        entitlementId: input.entitlementId,
      },
    },
    create: input,
    update: {
      appUserId: input.appUserId,
      productId: input.productId,
      status: input.status,
      expiresAt: input.expiresAt,
      environment: input.environment,
      originalTransactionId: input.originalTransactionId,
      lastEventId: input.lastEventId,
      lastEventType: input.lastEventType,
      lastEventAt: input.lastEventAt,
    },
  });
}

type CurrentPremiumSnapshot = ReturnType<typeof getCurrentPremiumSnapshot>;

export async function applyRevenueCatSnapshots(
  snapshots: Array<{ userId: string; premium: CurrentPremiumSnapshot }>,
  eventId: string | null,
  eventType: string,
  observedAt: Date,
) {
  const missingUserIds: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const { userId } of [...snapshots].sort((a, b) => a.userId.localeCompare(b.userId))) {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      if (!rows.length) missingUserIds.push(userId);
    }
    for (const { userId, premium } of snapshots) {
      if (missingUserIds.includes(userId)) continue;
      const existing = await tx.revenueCatEntitlement.findUnique({
        where: { userId_entitlementId: { userId, entitlementId: "premium" } },
      });
      if (existing?.lastEventAt && existing.lastEventAt > observedAt) continue;
      if (!premium.active && !existing) continue;
      await tx.revenueCatEntitlement.upsert({
        where: { userId_entitlementId: { userId, entitlementId: "premium" } },
        create: {
          userId, appUserId: userId, entitlementId: "premium",
          status: premium.active ? "active" : "expired", expiresAt: premium.expiresAt,
          productId: premium.productId, environment: premium.environment,
          originalTransactionId: premium.originalTransactionId,
          lastEventId: eventId, lastEventType: eventType, lastEventAt: observedAt,
        },
        update: {
          status: premium.active ? "active" : "expired", expiresAt: premium.expiresAt,
          ...(premium.productId ? { productId: premium.productId } : {}),
          ...(premium.environment ? { environment: premium.environment } : {}),
          ...(premium.originalTransactionId ? { originalTransactionId: premium.originalTransactionId } : {}),
          lastEventId: eventId, lastEventType: eventType, lastEventAt: observedAt,
        },
      });
    }
  });
  return missingUserIds;
}

export async function applyRevenueCatWebhookEvent(userId: string, event: RevenueCatWebhookEvent) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (!rows.length) return { applied: false as const, reason: "missing-user" as const };
    const existing = await tx.revenueCatEntitlement.findUnique({
      where: { userId_entitlementId: { userId, entitlementId: "premium" } },
      select: { lastEventId: true, lastEventAt: true },
    });
    const application = shouldApplyRevenueCatEvent(existing, event);
    if (!application.apply) return { applied: false as const, reason: application.reason };
    const status = deriveRevenueCatEntitlementStatus(event);
    await tx.revenueCatEntitlement.upsert({
      where: { userId_entitlementId: { userId, entitlementId: "premium" } },
      create: {
        userId, appUserId: userId, entitlementId: "premium", status,
        productId: revenueCatStringOrNull(event.product_id),
        expiresAt: revenueCatDateFromMs(event.expiration_at_ms),
        environment: revenueCatStringOrNull(event.environment),
        originalTransactionId: revenueCatStringOrNull(event.original_transaction_id),
        lastEventId: revenueCatStringOrNull(event.id),
        lastEventType: revenueCatStringOrNull(event.type),
        lastEventAt: revenueCatDateFromMs(event.event_timestamp_ms),
      },
      update: {
        appUserId: userId, status,
        productId: revenueCatStringOrNull(event.product_id),
        expiresAt: revenueCatDateFromMs(event.expiration_at_ms),
        environment: revenueCatStringOrNull(event.environment),
        originalTransactionId: revenueCatStringOrNull(event.original_transaction_id),
        lastEventId: revenueCatStringOrNull(event.id),
        lastEventType: revenueCatStringOrNull(event.type),
        lastEventAt: revenueCatDateFromMs(event.event_timestamp_ms),
      },
    });
    return { applied: true as const, status };
  });
}

export async function getSongLimitForUser(userId: string) {
  return (await getPremiumStatusForUser(userId)).limits.maxSongs;
}

export async function getOcrDailyLimitForUser(userId: string) {
  return (await getPremiumStatusForUser(userId)).limits.ocrDailyLimit;
}

export async function getOcrTotalLimitForUser(userId: string) {
  return (await getPremiumStatusForUser(userId)).limits.ocrTotalLimit;
}
