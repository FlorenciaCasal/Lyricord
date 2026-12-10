import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateRegistrationInput } from "../lib/auth/registration-validation.ts";
import { deleteRevenueCatCustomer } from "../lib/account-deletion/revenuecat-client.ts";

test("web and mobile registration share normalized validation rules", () => {
  assert.deepEqual(validateRegistrationInput({
    email: "  PERSONA@EXAMPLE.COM ", password: "secreto1", confirmPassword: "secreto1", acceptTerms: true,
  }), { valid: true, email: "persona@example.com", password: "secreto1" });
  assert.equal(validateRegistrationInput({ email: "persona@example.com", password: "corta", confirmPassword: "corta", acceptTerms: true }).valid, false);
  assert.equal(validateRegistrationInput({ email: "persona@example.com", password: "secreto1", confirmPassword: "distinta1", acceptTerms: true }).valid, false);
  assert.equal(validateRegistrationInput({ email: "persona@example.com", password: "secreto1", confirmPassword: "secreto1", acceptTerms: false }).valid, false);
});

test("native registration no longer opens the web registration URL", () => {
  const app = readFileSync(new URL("../mobile/App.tsx", import.meta.url), "utf8");
  const login = readFileSync(new URL("../mobile/src/screens/LoginScreen.tsx", import.meta.url), "utf8");
  const register = readFileSync(new URL("../mobile/src/screens/RegisterScreen.tsx", import.meta.url), "utf8");
  assert.match(login, /navigate\("Register"/);
  assert.doesNotMatch(login, /openURL\(registrationUrl\)/);
  assert.match(register, /signUp\(/);
  assert.match(register, /Acepto los términos de uso y la política de privacidad/);
  assert.match(app, /headerBackTitle: "Volver"/);
  assert.match(register, /KeyboardAvoidingView/);
  assert.match(register, /keyboardVerticalOffset=.*headerHeight/);
});

test("authenticated empty library hides guest-only copy and production hides DEV controls", () => {
  const library = readFileSync(new URL("../mobile/src/screens/LibraryScreen.tsx", import.meta.url), "utf8");
  const syncControl = readFileSync(
    new URL("../mobile/src/components/DevelopmentSongSyncControl.tsx", import.meta.url),
    "utf8",
  );
  assert.match(library, /user\s*\?\s*"Pegá una letra con acordes o escribila\."/);
  assert.match(library, /\{__DEV__ && user \?/);
  assert.match(library, /\{__DEV__ \?/);
  assert.match(syncControl, /if \(!__DEV__/);
});

test("account deletion has durable external cleanup and refresh-token tombstones", () => {
  const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
  const service = readFileSync(new URL("../lib/account-deletion/service.ts", import.meta.url), "utf8");
  const refresh = readFileSync(new URL("../lib/mobile-api/auth.ts", import.meta.url), "utf8");
  const client = readFileSync(new URL("../mobile/src/api/client.ts", import.meta.url), "utf8");
  const app = readFileSync(new URL("../mobile/App.tsx", import.meta.url), "utf8");
  assert.match(schema, /model AccountDeletionRequest/);
  assert.match(schema, /model DeletedMobileSession/);
  assert.match(service, /TransactionIsolationLevel\.Serializable/);
  assert.match(service, /P2034/);
  assert.match(refresh, /status: "account-deleted"/);
  assert.match(refresh, /TransactionIsolationLevel\.Serializable/);
  assert.match(refresh, /P2034/);
  assert.match(client, /parsed\.code === "ACCOUNT_DELETED"/);
  assert.match(client, /DELETED_ACCOUNT_CLEANUP_KEY/);
  assert.match(app, /purgeOwnerData\(deletedAccountOwnerId\)/);
});

test("mobile account UI requires password and explains subscription and anonymous-song consequences", () => {
  const account = readFileSync(new URL("../mobile/src/screens/AccountScreen.tsx", import.meta.url), "utf8");
  const deletion = readFileSync(new URL("../mobile/src/screens/DeleteAccountScreen.tsx", import.meta.url), "utf8");
  const app = readFileSync(new URL("../mobile/App.tsx", import.meta.url), "utf8");
  assert.match(account, /navigate\("DeleteAccount"\)/);
  assert.doesNotMatch(account, /deleteAccount\(/);
  assert.match(account, /IDENTIDAD/);
  assert.match(account, /SUSCRIPCI.{1,2}N/);
  assert.match(account, /CUENTA/);
  assert.match(account, /Recuper.{1,2} una suscripci.{1,2}n que ya contrataste/);
  assert.match(account, /Gestion.{1,2} tu suscripci.{1,2}n desde Apple/);
  assert.match(app, /name="DeleteAccount" component=\{DeleteAccountScreen\}/);
  assert.match(deletion, /placeholder="Contrase.{1,2}a actual"/);
  assert.match(deletion, /Las canciones an.{1,2}nimas/);
  assert.match(deletion, /no cancela autom.{1,2}ticamente una suscripci.{1,2}n de Apple/);
  assert.match(deletion, /Eliminar definitivamente/);
  assert.match(deletion, /await deleteAccount\(password\)/);
  assert.match(deletion, /suspendForAccountDeletion\(\)/);
  assert.match(deletion, /resumeAfterAccountDeletionFailure\(ownerUserId\)/);
  assert.match(deletion, /keyboardVerticalOffset=.*headerHeight/);
});

test("deleted RevenueCat aliases are ignored, requeued for cleanup and never attached to a new profile", () => {
  const webhook = readFileSync(new URL("../lib/premium/revenuecat.ts", import.meta.url), "utf8");
  assert.match(webhook, /requeueRevenueCatDeletionForAppUserIds\(appUserIds\)/);
  assert.match(webhook, /const appUserId = user\.id/);
  assert.doesNotMatch(webhook, /const appUserId = revenueCatStringOrNull\(event\.app_user_id\)/);
});

test("privacy policy points to in-app account deletion and keeps support optional", () => {
  const privacy = readFileSync(new URL("../app/privacy/page.tsx", import.meta.url), "utf8");
  assert.match(privacy, /Biblioteca → Cuenta → Eliminar mi cuenta/);
  assert.match(privacy, /no es un requisito para eliminar tu cuenta/);
});

test("RevenueCat cleanup deletes the Customer and confirms the asynchronous result", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const responses = [new Response("{}", { status: 200 }), new Response("{}", { status: 200 }), new Response(null, { status: 404 })];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return responses.shift() ?? new Response(null, { status: 500 });
  }) as typeof fetch;
  await deleteRevenueCatCustomer("user/with space", fetchImpl, { projectId: "project_1", apiKey: "secret" });
  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /projects\/project_1\/customers\/user%2Fwith%20space$/);
  assert.deepEqual(calls.map(({ init }) => init?.method), ["GET", "DELETE", "GET"]);
  assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, "Bearer secret");
});

test("RevenueCat cleanup is idempotent when the Customer no longer exists", async () => {
  let calls = 0;
  const fetchImpl = (async () => { calls += 1; return new Response(null, { status: 404 }); }) as typeof fetch;
  await deleteRevenueCatCustomer("user_1", fetchImpl, { projectId: "project_1", apiKey: "secret" });
  assert.equal(calls, 1);
});

test("RevenueCat cleanup fails closed when server configuration is absent", async () => {
  await assert.rejects(() => deleteRevenueCatCustomer("user_1", fetch, null), /NOT_CONFIGURED/);
});

test("account-deletion retries use the Hobby-compatible secured daily cron", () => {
  const configuration = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: Array<{ path: string; schedule: string }>;
  };
  const route = readFileSync(
    new URL("../app/api/internal/account-deletions/process/route.ts", import.meta.url),
    "utf8",
  );
  assert.deepEqual(configuration.crons, [{
    path: "/api/internal/account-deletions/process",
    schedule: "0 3 * * *",
  }]);
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /Bearer \$\{secret\}/);
});
