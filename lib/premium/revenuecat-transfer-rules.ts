import type { RevenueCatWebhookEvent } from "./revenuecat-rules";

export type RevenueCatCustomerResources = {
  exists?: boolean;
  activeEntitlements: Array<{ entitlement_id?: unknown; expires_at?: unknown }>;
  subscriptions: Array<{
    status?: unknown;
    gives_access?: unknown;
    product?: { store_identifier?: unknown };
    environment?: unknown;
    original_customer_id?: unknown;
    store_subscription_identifier?: unknown;
    entitlements?: { items?: Array<{ id?: unknown; lookup_key?: unknown }> };
  }>;
};

export function getTransferUserIds(event: RevenueCatWebhookEvent) {
  const ids = (value: unknown) => Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()))]
    : [];
  const from = ids(event.transferred_from);
  const to = ids(event.transferred_to);
  return from.length && to.length && !from.some((id) => to.includes(id)) ? { from, to } : null;
}

export function getOriginalCustomerIds(resources: RevenueCatCustomerResources) {
  return [...new Set(resources.subscriptions
    .map((subscription) => subscription.original_customer_id)
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0))];
}

export function getPremiumResourceId(resources: RevenueCatCustomerResources[]) {
  for (const customer of resources) {
    for (const subscription of customer.subscriptions) {
      const match = subscription.entitlements?.items?.find((item) => item.lookup_key === "premium");
      if (typeof match?.id === "string" && match.id) return match.id;
    }
  }
  return null;
}

export function getCurrentPremiumSnapshot(
  resources: RevenueCatCustomerResources,
  premiumResourceId: string,
  now = new Date(),
) {
  const entitlement = resources.activeEntitlements.find((item) => item.entitlement_id === premiumResourceId);
  const expiresAt = typeof entitlement?.expires_at === "number" && Number.isFinite(entitlement.expires_at)
    ? new Date(entitlement.expires_at) : null;
  const active = Boolean(entitlement) && (!expiresAt || expiresAt > now);
  const subscription = resources.subscriptions.find((item) =>
    item.gives_access === true && item.entitlements?.items?.some((entry) => entry.id === premiumResourceId));
  return {
    active,
    expiresAt: active ? expiresAt : now,
    productId: typeof subscription?.product?.store_identifier === "string" ? subscription.product.store_identifier : null,
    environment: typeof subscription?.environment === "string" ? subscription.environment.toUpperCase() : null,
    originalTransactionId: typeof subscription?.store_subscription_identifier === "string"
      ? subscription.store_subscription_identifier : null,
  };
}

export function buildRevenueCatReconciliation(
  customers: Array<{ userId: string; resources: RevenueCatCustomerResources }>,
  now = new Date(),
) {
  const premiumResourceId = getPremiumResourceId(customers.map((customer) => customer.resources));
  if (!premiumResourceId) {
    if (customers.some((customer) => customer.resources.activeEntitlements.length > 0)) {
      throw new Error("REVENUECAT_PREMIUM_RESOURCE_UNKNOWN");
    }
    return customers.map(({ userId }) => ({
      userId,
      premium: {
        active: false, expiresAt: now, productId: null,
        environment: null, originalTransactionId: null,
      },
    }));
  }
  return customers.map(({ userId, resources }) => ({
    userId,
    premium: getCurrentPremiumSnapshot(resources, premiumResourceId, now),
  }));
}

export async function prepareRevenueCatReconciliation(
  userIds: string[],
  readCustomer: (userId: string) => Promise<RevenueCatCustomerResources>,
  now = new Date(),
) {
  // Todas las consultas terminan antes de abrir la transacción de escritura.
  // Un fallo temporal no puede dejar sólo una de las cuentas actualizada.
  const resources = await Promise.all(userIds.map(readCustomer));
  return buildRevenueCatReconciliation(userIds.map((userId, index) => ({
    userId, resources: resources[index],
  })), now);
}

export function getDeletedCustomersNeedingCleanup(
  missingUserIds: string[],
  resources: Map<string, RevenueCatCustomerResources>,
) {
  return missingUserIds.filter((id) => resources.get(id)?.exists !== false);
}
