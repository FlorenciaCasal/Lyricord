import { mobileApiError } from "@/lib/mobile-api/errors";
import { authorizeMobileRequest } from "@/lib/mobile-api/request-auth";
import { getPremiumStatusForUser } from "@/lib/premium/entitlements";

export async function GET(request: Request) {
  const authorization = await authorizeMobileRequest(request);
  if ("response" in authorization) return authorization.response;
  const { userId } = authorization;

  try {
    const premium = await getPremiumStatusForUser(userId);
    return Response.json(premium);
  } catch (error) {
    console.error("Mobile premium status API: error inesperado.", { error });
    return mobileApiError(500, "INTERNAL_ERROR", "No pudimos obtener el estado Premium.");
  }
}
