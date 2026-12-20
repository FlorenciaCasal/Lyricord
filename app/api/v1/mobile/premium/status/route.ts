import { mobileApiError } from "@/lib/mobile-api/errors";
import { authorizeMobileRequest } from "@/lib/mobile-api/request-auth";
import { getPremiumStatusForUser } from "@/lib/premium/entitlements";
import { reconcileRevenueCatCustomerAfterRestore } from "@/lib/premium/revenuecat-reconciliation";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const authorization = await authorizeMobileRequest(request);
  if ("response" in authorization) return authorization.response;
  const { userId } = authorization;

  try {
    if (new URL(request.url).searchParams.get("reconcile") === "1") {
      const rateLimit = await checkRateLimit({ type: "premium-reconcile", key: userId, limit: 6, windowMs: 60 * 60 * 1000 });
      if (!rateLimit.allowed) return mobileApiError(429, "RATE_LIMITED", "Probá de nuevo más tarde.");
      try {
        await reconcileRevenueCatCustomerAfterRestore(userId);
      } catch (error) {
        console.error("Mobile premium reconciliation unavailable.", { reason: error instanceof Error ? error.name : "unknown" });
        return mobileApiError(503, "INTERNAL_ERROR", "Estamos actualizando tu suscripción. Probá de nuevo más tarde.");
      }
    }
    const premium = await getPremiumStatusForUser(userId);
    return Response.json(premium);
  } catch (error) {
    console.error("Mobile premium status API: error inesperado.", { error });
    return mobileApiError(500, "INTERNAL_ERROR", "No pudimos obtener el estado Premium.");
  }
}
