import {
  applyRevenueCatWebhookEvent,
  findUserByRevenueCatAppUserId,
  isDeletedRevenueCatAppUserId,
} from "@/lib/premium/entitlements";
import {
  getRevenueCatCandidateAppUserIds,
  hasRevenueCatPremiumEntitlement,
  REVENUECAT_PREMIUM_ENTITLEMENT_ID,
  type RevenueCatWebhookPayload,
} from "@/lib/premium/revenuecat-rules";
import { requeueRevenueCatDeletionForAppUserIds } from "@/lib/account-deletion/revenuecat";
import { getTransferUserIds } from "./revenuecat-transfer-rules";
import { reconcileRevenueCatCustomers } from "./revenuecat-reconciliation";

export type { RevenueCatWebhookEvent, RevenueCatWebhookPayload } from "@/lib/premium/revenuecat-rules";

export type RevenueCatProcessResult =
  | { processed: true; userId: string; entitlementId: string; status: string }
  | { processed: true; type: "transfer"; reconciled: number }
  | {
      processed: false;
      reason:
        | "invalid-payload"
        | "missing-user"
        | "deleted-account"
        | "not-premium-entitlement"
        | "duplicate-event"
        | "stale-event";
    };

export async function processRevenueCatWebhookPayload(
  payload: RevenueCatWebhookPayload,
): Promise<RevenueCatProcessResult> {
  const event = payload.event;
  if (!event || typeof event !== "object") return { processed: false, reason: "invalid-payload" };
  if (event.type === "TRANSFER") {
    const transfer = getTransferUserIds(event);
    if (!transfer) return { processed: false, reason: "invalid-payload" };
    const result = await reconcileRevenueCatCustomers(
      [...transfer.from, ...transfer.to],
      typeof event.id === "string" ? event.id : null,
      "TRANSFER",
      fetch,
      new Map(),
      transfer.to,
    );
    return result.reconciled
      ? { processed: true, type: "transfer", reconciled: result.reconciled }
      : { processed: false, reason: "not-premium-entitlement" };
  }
  if (!hasRevenueCatPremiumEntitlement(event)) return { processed: false, reason: "not-premium-entitlement" };

  const appUserIds = getRevenueCatCandidateAppUserIds(event);
  const users = await Promise.all(appUserIds.map(findUserByRevenueCatAppUserId));
  const user = users.find(Boolean);
  if (!user) {
    const deleted = await Promise.all(appUserIds.map(isDeletedRevenueCatAppUserId));
    if (deleted.some(Boolean)) {
      await requeueRevenueCatDeletionForAppUserIds(appUserIds);
      return { processed: false, reason: "deleted-account" };
    }
    return { processed: false, reason: "missing-user" };
  }

  // Guardamos el identificador de la cuenta vigente. Un restore puede incluir
  // aliases de una cuenta eliminada, pero nunca debe volver a asociar ese ID
  // técnico antiguo al perfil nuevo.
  const appUserId = user.id;
  const application = await applyRevenueCatWebhookEvent(appUserId, event);
  if (!application.applied) {
    if (application.reason === "missing-user") {
      const deleted = await isDeletedRevenueCatAppUserId(user.id);
      if (deleted) await requeueRevenueCatDeletionForAppUserIds([user.id]);
      return { processed: false, reason: deleted ? "deleted-account" : "missing-user" };
    }
    return { processed: false, reason: application.reason };
  }

  return {
    processed: true,
    userId: user.id,
    entitlementId: REVENUECAT_PREMIUM_ENTITLEMENT_ID,
    status: application.status,
  };
}
