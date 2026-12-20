import assert from "node:assert/strict";
import test from "node:test";
import { confirmPremiumAfterStoreChange } from "../mobile/src/billing/premiumConfirmation.ts";
import { buildPremiumStatus } from "../lib/premium/rules.ts";

const noWait = async () => {};

test("el SDK activo no confirma éxito si el backend aún muestra Free", async () => {
  let calls = 0;
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: true, isCurrent: () => true, wait: noWait, delays: [0, 0],
    refresh: async (reconcile) => {
      calls += 1;
      assert.equal(reconcile, calls === 1);
      return buildPremiumStatus("free");
    },
  });
  assert.equal(outcome, "pending");
  assert.equal(calls, 3);
});

test("una confirmación tardía del backend actualiza el resultado a Premium", async () => {
  let calls = 0;
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: true, isCurrent: () => true, wait: noWait, delays: [0, 0],
    refresh: async () => ++calls === 1 ? buildPremiumStatus("free") : buildPremiumStatus("premium"),
  });
  assert.equal(outcome, "confirmed");
  assert.equal(calls, 2);
});

test("fallo temporal de RevenueCat o del backend no confirma falsamente", async () => {
  let calls = 0;
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: true, isCurrent: () => true, wait: noWait, delays: [0],
    refresh: async () => { calls += 1; if (calls === 1) throw new Error("temporary"); return buildPremiumStatus("premium"); },
  });
  assert.equal(outcome, "confirmed");
});

test("sin entitlement activo la restauración no anuncia Premium", async () => {
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: false, isCurrent: () => true, wait: noWait,
    refresh: async () => buildPremiumStatus("free"),
  });
  assert.equal(outcome, "inactive");
});

test("cambio de sesión cancela la confirmación sin mezclar cuentas", async () => {
  let current = true;
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: true, isCurrent: () => current, wait: noWait, delays: [0],
    refresh: async () => { current = false; return buildPremiumStatus("premium"); },
  });
  assert.equal(outcome, "session-changed");
});

test("el backend confirma Premium aunque CustomerInfo llegue desactualizado", async () => {
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: false, isCurrent: () => true, wait: noWait,
    refresh: async () => buildPremiumStatus("premium"),
  });
  assert.equal(outcome, "confirmed");
});

test("un error del backend no se presenta como suscripcion inactiva", async () => {
  const outcome = await confirmPremiumAfterStoreChange({
    customerInfoHasPremium: false, isCurrent: () => true, wait: noWait, delays: [0],
    refresh: async () => { throw new Error("temporary"); },
  });
  assert.equal(outcome, "pending");
});
