import assert from "node:assert/strict";
import test from "node:test";
import { getRevenueCatErrorMessage } from "../mobile/src/billing/revenueCatErrors.ts";

test("RevenueCat no expone errores técnicos de configuración al usuario", () => {
  const technical = new Error(
    "There is an issue with your configuration. None of the products registered in the RevenueCat dashboard could be fetched from App Store Connect.",
  );
  assert.equal(
    getRevenueCatErrorMessage(technical),
    "Los planes Premium no están disponibles en este momento. Probá de nuevo más tarde.",
  );
  assert.doesNotMatch(getRevenueCatErrorMessage(technical), /RevenueCat|App Store Connect|configuration/i);
});

test("RevenueCat comunica cancelación, conectividad y módulo ausente en español", () => {
  assert.equal(getRevenueCatErrorMessage({ userCancelled: true }), "Compra cancelada.");
  assert.match(getRevenueCatErrorMessage({ code: "NETWORK_ERROR" }), /conexión/);
  assert.match(getRevenueCatErrorMessage(new Error("native-module-unavailable")), /actualizá Musum/i);
});

test("RevenueCat usa un mensaje seguro para errores desconocidos", () => {
  const message = getRevenueCatErrorMessage(new Error("secret technical detail"));
  assert.equal(message, "No pudimos completar la operación con App Store. Probá de nuevo más tarde.");
  assert.doesNotMatch(message, /secret technical detail/);
});

