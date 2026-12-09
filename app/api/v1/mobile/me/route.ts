import { deleteAccountPermanently } from "@/lib/account-deletion/service";
import { processAccountDeletionRequest } from "@/lib/account-deletion/revenuecat";
import { mobileAccountDeleted, mobileApiError } from "@/lib/mobile-api/errors";
import { getMobileIdentity } from "@/lib/mobile-api/request-auth";
import { getPremiumStatusForUser } from "@/lib/premium/entitlements";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";

export async function GET(request: Request) {
  const identity = await getMobileIdentity(request);
  if (identity.status === "account-deleted") return mobileAccountDeleted(identity.userId);
  if (identity.status === "unauthorized") return mobileApiError(401, "UNAUTHORIZED", "Sesión inválida o vencida.");
  const userId = identity.userId;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) return mobileApiError(401, "UNAUTHORIZED", "La cuenta ya no esta disponible.");

    const premium = await getPremiumStatusForUser(userId);
    return Response.json({ user, premium });
  } catch (error) {
    console.error("Mobile me API: error inesperado.", { error });
    return mobileApiError(500, "INTERNAL_ERROR", "No pudimos obtener la cuenta.");
  }
}

export async function DELETE(request: Request) {
  const identity = await getMobileIdentity(request);
  if (identity.status === "account-deleted") {
    return Response.json({ deleted: true, ownerUserId: identity.userId, alreadyDeleted: true });
  }
  if (identity.status === "unauthorized") return mobileApiError(401, "UNAUTHORIZED", "Sesión inválida o vencida.");

  const rateLimit = await checkRateLimit({ type: "mobile-account-delete", key: getClientIp(request), limit: 5, windowMs: 60 * 60 * 1000 });
  if (!rateLimit.allowed) return mobileApiError(429, "RATE_LIMITED", "Demasiados intentos. Probá de nuevo más tarde.");
  const body = await request.json().catch(() => null) as { password?: unknown; confirmation?: unknown } | null;
  if (!body || typeof body.password !== "string" || body.confirmation !== true) {
    return mobileApiError(400, "INVALID_REQUEST", "Confirmá la eliminación e ingresá tu contraseña.");
  }
  if (body.password.length > 128) return mobileApiError(400, "INVALID_REQUEST", "La contraseña no es válida.");

  try {
    const result = await deleteAccountPermanently(identity.userId, body.password);
    if (result.status === "invalid-password") return mobileApiError(401, "INVALID_CREDENTIALS", "La contraseña es incorrecta.");
    if (result.status === "not-found") return mobileAccountDeleted(identity.userId);
    const externalCleanupCompleted = await processAccountDeletionRequest(result.requestId).catch(() => false);
    return Response.json({ deleted: true, ownerUserId: identity.userId, externalCleanupPending: !externalCleanupCompleted });
  } catch (error) {
    console.error("Mobile account deletion: error inesperado.", { name: error instanceof Error ? error.name : "unknown" });
    return mobileApiError(500, "INTERNAL_ERROR", "No pudimos eliminar la cuenta. Tus datos siguen guardados; probá de nuevo.");
  }
}
