import { createRegisteredUser, validateRegistrationInput } from "@/lib/auth/registration";
import { createMobileSession } from "@/lib/mobile-api/auth";
import { mobileApiError } from "@/lib/mobile-api/errors";
import { getPremiumStatusForUser } from "@/lib/premium/entitlements";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";

const REGISTER_LIMIT = 5;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const rateLimit = await checkRateLimit({ type: "mobile-register", key: getClientIp(request), limit: REGISTER_LIMIT, windowMs: REGISTER_WINDOW_MS });
    if (!rateLimit.allowed) return mobileApiError(429, "RATE_LIMITED", "Demasiados intentos. Probá de nuevo más tarde.");
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return mobileApiError(400, "INVALID_REQUEST", "El pedido no tiene un formato válido.");
    const validation = validateRegistrationInput(body);
    if (!validation.valid) return mobileApiError(400, "VALIDATION_ERROR", validation.message);
    const user = await createRegisteredUser(validation.email, validation.password);
    if (!user) return mobileApiError(409, "CONFLICT", "Ya existe una cuenta con ese email.");
    const [tokens, premium] = await Promise.all([createMobileSession(user.id), getPremiumStatusForUser(user.id)]);
    return Response.json({ user, premium, ...tokens }, { status: 201 });
  } catch (error) {
    console.error("Mobile register API: error inesperado.", { name: error instanceof Error ? error.name : "unknown" });
    return mobileApiError(500, "INTERNAL_ERROR", "No pudimos crear la cuenta.");
  }
}
