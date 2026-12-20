import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRevenueCatReconciliation, getDeletedCustomersNeedingCleanup, getOriginalCustomerIds, getTransferUserIds,
  prepareRevenueCatReconciliation,
  type RevenueCatCustomerResources,
} from "../lib/premium/revenuecat-transfer-rules.ts";
import { shouldApplyRevenueCatEvent } from "../lib/premium/revenuecat-rules.ts";

const now = new Date("2026-12-17T12:00:00.000Z");
const premiumSubscription = {
  gives_access: true, status: "active", environment: "sandbox",
  original_customer_id: "account_a",
  product: { store_identifier: "com.musum.premium.monthly" },
  entitlements: { items: [{ id: "ent_premium", lookup_key: "premium" }] },
};
const empty: RevenueCatCustomerResources = { activeEntitlements: [], subscriptions: [] };

test("compra inicial: RevenueCat activo concede Premium sólo a A", () => {
  const rows = buildRevenueCatReconciliation([{ userId: "account_a", resources: {
    activeEntitlements: [{ entitlement_id: "ent_premium", expires_at: now.getTime() + 60_000 }],
    subscriptions: [premiumSubscription],
  } }], now);
  assert.equal(rows[0].premium.active, true);
  assert.equal(rows[0].premium.productId, "com.musum.premium.monthly");
});

test("TRANSFER A a B: sólo B recibe Premium, sin tocar canciones ni versiones", () => {
  const ids = getTransferUserIds({ type: "TRANSFER", transferred_from: ["account_a"], transferred_to: ["account_b"] });
  assert.deepEqual(ids, { from: ["account_a"], to: ["account_b"] });
  const b: RevenueCatCustomerResources = {
    activeEntitlements: [{ entitlement_id: "ent_premium", expires_at: now.getTime() + 60_000 }],
    subscriptions: [premiumSubscription],
  };
  assert.deepEqual(getOriginalCustomerIds(b), ["account_a"]);
  const rows = buildRevenueCatReconciliation([
    { userId: "account_a", resources: empty },
    { userId: "account_b", resources: b },
  ], now);
  assert.deepEqual(rows.map((row) => [row.userId, row.premium.active]), [
    ["account_a", false], ["account_b", true],
  ]);
  assert.deepEqual(Object.keys(rows[0]), ["userId", "premium"]);
});

test("TRANSFER repetido produce el mismo estado y deduplica IDs", () => {
  const event = { type: "TRANSFER", transferred_from: ["account_a", "account_a"], transferred_to: ["account_b", "account_b"] };
  assert.deepEqual(getTransferUserIds(event), { from: ["account_a"], to: ["account_b"] });
  assert.deepEqual(getTransferUserIds(event), getTransferUserIds(event));
  assert.equal(getTransferUserIds({ type: "TRANSFER", transferred_from: ["account_a"], transferred_to: ["account_a"] }), null);
});

test("webhook antiguo no supera un snapshot posterior de la transferencia", () => {
  assert.deepEqual(shouldApplyRevenueCatEvent({ lastEventId: "transfer", lastEventAt: now }, {
    id: "old_purchase", event_timestamp_ms: now.getTime() - 1000,
  }), { apply: false, reason: "stale-event" });
});

test("compra vencida durante la conciliación no concede Premium a B", () => {
  const rows = buildRevenueCatReconciliation([{ userId: "account_b", resources: {
    activeEntitlements: [{ entitlement_id: "ent_premium", expires_at: now.getTime() - 1 }],
    subscriptions: [premiumSubscription],
  } }], now);
  assert.equal(rows[0].premium.active, false);
});

test("una respuesta incompleta no revoca ni concede Premium por suposición", () => {
  assert.throws(() => buildRevenueCatReconciliation([{ userId: "account_b", resources: {
    activeEntitlements: [{ entitlement_id: "unknown", expires_at: now.getTime() + 1000 }],
    subscriptions: [],
  } }], now), /REVENUECAT_PREMIUM_RESOURCE_UNKNOWN/);
  assert.equal(buildRevenueCatReconciliation([{ userId: "account_b", resources: empty }], now)[0].premium.active, false);
});

test("la conciliación admite cuenta origen eliminada sin inferir otra identidad", () => {
  const b: RevenueCatCustomerResources = {
    activeEntitlements: [{ entitlement_id: "ent_premium", expires_at: now.getTime() + 60_000 }],
    subscriptions: [premiumSubscription],
  };
  assert.deepEqual(getOriginalCustomerIds(b), ["account_a"]);
  const rows = buildRevenueCatReconciliation([{ userId: "account_a", resources: empty }, { userId: "account_b", resources: b }], now);
  assert.equal(rows[1].userId, "account_b");
  assert.equal(rows[1].premium.active, true);
  assert.deepEqual(getDeletedCustomersNeedingCleanup(["account_a"], new Map([["account_a", { ...empty, exists: false }]])), []);
  assert.deepEqual(getDeletedCustomersNeedingCleanup(["account_a"], new Map([["account_a", { ...empty, exists: true }]])), ["account_a"]);
});

test("fallo temporal al consultar RevenueCat aborta antes de preparar escrituras", async () => {
  let visited = 0;
  await assert.rejects(prepareRevenueCatReconciliation(["account_a", "account_b"], async (id) => {
    visited += 1;
    if (id === "account_b") throw new Error("RevenueCat temporarily unavailable");
    return empty;
  }, now), /temporarily unavailable/);
  assert.equal(visited, 2);
});
