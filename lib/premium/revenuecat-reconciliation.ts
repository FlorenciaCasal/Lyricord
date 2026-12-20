import "server-only";

import { requeueRevenueCatDeletionForAppUserIds } from "@/lib/account-deletion/revenuecat";
import { applyRevenueCatSnapshots } from "./entitlements";
import { getRevenueCatCustomerResources } from "./revenuecat-customer";
import {
  getDeletedCustomersNeedingCleanup, getOriginalCustomerIds, prepareRevenueCatReconciliation,
  type RevenueCatCustomerResources,
} from "./revenuecat-transfer-rules";

export async function reconcileRevenueCatCustomers(
  appUserIds: string[],
  eventId: string | null,
  eventType: string,
  fetchImpl: typeof fetch = fetch,
  prefetched: Map<string, RevenueCatCustomerResources> = new Map(),
  requiredCustomerIds: string[] = [],
) {
  const ids = [...new Set(appUserIds)].filter(Boolean);
  if (!ids.length) return { reconciled: 0 };
  const fetched = new Map<string, RevenueCatCustomerResources>(prefetched);
  const observedAt = new Date();
  const snapshots = await prepareRevenueCatReconciliation(
    ids, async (id) => {
      const resources = fetched.get(id) ?? await getRevenueCatCustomerResources(id, fetchImpl);
      fetched.set(id, resources);
      return resources;
    }, observedAt,
  );
  if (requiredCustomerIds.some((id) => fetched.get(id)?.exists === false)) {
    throw new Error("REVENUECAT_DESTINATION_NOT_READY");
  }
  if (!snapshots.length) return { reconciled: 0 };
  const missingUserIds = await applyRevenueCatSnapshots(snapshots, eventId, eventType, observedAt);
  const possiblyRecreated = getDeletedCustomersNeedingCleanup(missingUserIds, fetched);
  if (possiblyRecreated.length) await requeueRevenueCatDeletionForAppUserIds(possiblyRecreated);
  return { reconciled: ids.length - missingUserIds.length };
}

export async function reconcileRevenueCatCustomerAfterRestore(userId: string, fetchImpl: typeof fetch = fetch) {
  const resources = await getRevenueCatCustomerResources(userId, fetchImpl);
  const otherIds = getOriginalCustomerIds(resources).filter((id) => id !== userId);
  return reconcileRevenueCatCustomers(
    [userId, ...otherIds], null, "RESTORE_RECONCILIATION", fetchImpl,
    new Map([[userId, resources]]), [userId],
  );
}
