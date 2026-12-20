import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { getSongSyncStatusMessage } from "../mobile/src/components/songSyncStatusPresentation.ts";

test("sincronizaciones breves sólo cambian el texto, no el espacio reservado por el indicador", () => {
  assert.equal(getSongSyncStatusMessage({ status: "idle" }), null);
  assert.equal(getSongSyncStatusMessage({ status: "syncing" }), "Guardando respaldo...");
  assert.equal(getSongSyncStatusMessage({ status: "idle" }), null);
  const component = readFileSync(new URL("../mobile/src/components/SongSyncStatusIndicator.tsx", import.meta.url), "utf8");
  assert.match(component, /minHeight:\s*20/);
  assert.doesNotMatch(component, /if\s*\(!message\)\s*return null/);
});

test("errores y conflictos visibles no se ocultan", () => {
  assert.equal(getSongSyncStatusMessage({ status: "attention", pending: 0 }), "Hay un cambio para revisar");
  assert.equal(getSongSyncStatusMessage({ status: "error", pending: 1 }), "No pudimos respaldar los cambios todavía");
  assert.equal(getSongSyncStatusMessage({ status: "offline", pending: 2 }), "Sin conexión · se respaldará cuando vuelva");
});
