import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("all mobile password fields use a native secure input with a visibility control", () => {
  const input = source("../mobile/src/components/PasswordInput.tsx");
  const login = source("../mobile/src/screens/LoginScreen.tsx");
  const register = source("../mobile/src/screens/RegisterScreen.tsx");
  const deletion = source("../mobile/src/screens/DeleteAccountScreen.tsx");

  assert.match(input, /useState\(false\)/);
  assert.match(input, /secureTextEntry=\{!visible\}/);
  assert.match(input, /key=\{visible \? "visible" : "secure"\}/);
  assert.match(input, /value=\{value\}/);
  assert.match(input, /onChangeText=\{onChangeText\}/);
  assert.match(input, /setVisible\(\(current\) => !current\)/);
  assert.match(input, /restoreFocusRef\.current = inputRef\.current\?\.isFocused\(\) === true/);
  assert.match(input, /inputRef\.current\?\.focus\(\)/);
  assert.match(input, /autoComplete=\{autoComplete\}/);
  assert.match(input, /autoCapitalize="none"/);
  assert.match(input, /autoCorrect=\{false\}/);
  assert.match(input, /disabled=\{!editable\}/);

  assert.match(login, /<PasswordInput[\s\S]*?autoComplete="current-password"/);
  assert.equal((register.match(/<PasswordInput\b/g) ?? []).length, 2);
  assert.equal((register.match(/autoComplete="new-password"/g) ?? []).length, 2);
  assert.match(deletion, /<PasswordInput[\s\S]*?autoComplete="current-password"/);
});
