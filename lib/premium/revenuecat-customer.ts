import "server-only";

import { getRevenueCatDeletionConfiguration } from "@/lib/account-deletion/revenuecat-client";
import type { RevenueCatCustomerResources } from "./revenuecat-transfer-rules";

type RevenueCatList = { items?: unknown[]; next_page?: string | null };

export async function getRevenueCatCustomerResources(
  appUserId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<RevenueCatCustomerResources> {
  const configuration = getRevenueCatDeletionConfiguration();
  if (!configuration) throw new Error("REVENUECAT_CUSTOMER_LOOKUP_NOT_CONFIGURED");
  const { projectId, apiKey } = configuration;
  const base = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(projectId)}/customers/${encodeURIComponent(appUserId)}`;
  const headers = { Authorization: `Bearer ${apiKey}` };
  const customer = await fetchImpl(base, { method: "GET", headers, signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (customer.status === 404) return { exists: false, activeEntitlements: [], subscriptions: [] };
  if (!customer.ok) throw new Error(`REVENUECAT_CUSTOMER_LOOKUP_HTTP_${customer.status}`);

  async function list(resource: "active_entitlements" | "subscriptions") {
    const items: unknown[] = [];
    let next: string | null = `${base}/${resource}?limit=100`;
    for (let page = 0; next && page < 10; page += 1) {
      const response = await fetchImpl(next, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`REVENUECAT_CUSTOMER_LOOKUP_HTTP_${response.status}`);
      const body = await response.json() as RevenueCatList;
      if (!Array.isArray(body.items)) throw new Error("REVENUECAT_CUSTOMER_LOOKUP_INVALID_RESPONSE");
      items.push(...body.items);
      if (body.next_page) {
        const candidate = new URL(body.next_page, "https://api.revenuecat.com");
        if (candidate.origin !== "https://api.revenuecat.com" ||
          !candidate.pathname.startsWith(new URL(`${base}/${resource}`).pathname)) {
          throw new Error("REVENUECAT_CUSTOMER_LOOKUP_INVALID_PAGE");
        }
        next = candidate.toString();
      } else next = null;
    }
    if (next) throw new Error("REVENUECAT_CUSTOMER_LOOKUP_TOO_MANY_PAGES");
    return items;
  }

  const [activeEntitlements, subscriptions] = await Promise.all([
    list("active_entitlements"), list("subscriptions"),
  ]);
  return {
    exists: true,
    activeEntitlements: activeEntitlements as RevenueCatCustomerResources["activeEntitlements"],
    subscriptions: subscriptions as RevenueCatCustomerResources["subscriptions"],
  };
}
