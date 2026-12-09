import { processPendingAccountDeletions } from "@/lib/account-deletion/revenuecat";
import { mobileApiError } from "@/lib/mobile-api/errors";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return mobileApiError(401, "UNAUTHORIZED", "No autorizado.");
  }
  return Response.json(await processPendingAccountDeletions());
}
