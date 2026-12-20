import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  FOLLOW_HELP_DESCRIPTION,
  FOLLOW_HELP_KEY,
  FOLLOW_HELP_TITLE,
  shouldRestoreAutoFollow,
} from "../mobile/src/utils/followHelp.ts";

test("el primer seguimiento espera una activación consciente y la ayuda vista", () => {
  assert.equal(shouldRestoreAutoFollow(null, false), false);
  assert.equal(shouldRestoreAutoFollow("true", false), false);
  assert.equal(shouldRestoreAutoFollow("permission-denied", true), false);
  assert.equal(shouldRestoreAutoFollow("true", true), true);
  assert.equal(FOLLOW_HELP_KEY, "lyricord.mobile.follow-help-seen");
});

test("la ayuda conserva el copy aprobado y se ofrece antes de activar el micrófono", () => {
  assert.equal(FOLLOW_HELP_TITLE, "Tocá tu propia versión");
  assert.equal(FOLLOW_HELP_DESCRIPTION, "Antes de usar el seguimiento, corregí los acordes incorrectos y eliminá las partes que no quieras tocar. Así Musum puede acompañarte mejor.");
  const screen = readFileSync(new URL("../mobile/src/screens/SongDetailScreen.tsx", import.meta.url), "utf8");
  assert.match(screen, /if \(!followHelpSeenRef\.current\) \{\s*showFollowHelp\(\(\) => void enableAutoFollow\(\)\);\s*return;/);
  assert.match(screen, /accessibilityLabel="Información sobre el seguimiento"/);
  assert.match(screen, /onPress=\{\(\) => showFollowHelp\(\)\}/);
  assert.match(screen, /SecureStore\.setItemAsync\(FOLLOW_HELP_KEY, "true"\)/);
  assert.match(screen, /disabled=\{!canAutoFollow \|\| !preferenceLoaded\}/);
  assert.match(screen, /<Modal visible=\{followHelpVisible\} transparent animationType="fade"/);
  assert.match(screen, /onPress=\{acknowledgeFollowHelp\}/);
  assert.match(screen, /followHelpConfirm: \{[^}]*backgroundColor: colors\.greenPressed/);
  assert.doesNotMatch(screen, /Alert\.alert\(FOLLOW_HELP_TITLE/);
});
