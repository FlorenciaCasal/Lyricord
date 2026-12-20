import type { PremiumStatus } from "../types";

export type PremiumConfirmation = "confirmed" | "pending" | "inactive" | "session-changed";

export async function confirmPremiumAfterStoreChange(options: {
  customerInfoHasPremium: boolean;
  refresh: (reconcile: boolean) => Promise<PremiumStatus>;
  isCurrent: () => boolean;
  wait?: (milliseconds: number) => Promise<void>;
  delays?: number[];
}): Promise<PremiumConfirmation> {
  const wait = options.wait ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const delays = options.delays ?? [1_000, 2_000, 3_000];
  let backendConfirmedInactive = false;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (!options.isCurrent()) return "session-changed";
    try {
      const status = await options.refresh(attempt === 0);
      if (!options.isCurrent()) return "session-changed";
      if (status.entitlements.premium) return "confirmed";
      backendConfirmedInactive = true;
      if (!options.customerInfoHasPremium) return "inactive";
    } catch {
      if (!options.isCurrent()) return "session-changed";
      // El webhook puede llegar después o RevenueCat puede estar temporalmente
      // inaccesible. Nunca afirmar éxito si el backend no lo confirmó.
    }
    if (attempt < delays.length) await wait(delays[attempt]);
  }
  return backendConfirmedInactive && !options.customerInfoHasPremium ? "inactive" : "pending";
}
