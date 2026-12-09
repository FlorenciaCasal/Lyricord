export type RevenueCatDeletionConfiguration = { projectId: string; apiKey: string };

export function getRevenueCatDeletionConfiguration(environment: NodeJS.ProcessEnv = process.env): RevenueCatDeletionConfiguration | null {
  const projectId = environment.REVENUECAT_PROJECT_ID?.trim();
  const apiKey = environment.REVENUECAT_SECRET_API_KEY?.trim();
  return projectId && apiKey ? { projectId, apiKey } : null;
}

export async function deleteRevenueCatCustomer(
  appUserId: string,
  fetchImpl: typeof fetch = fetch,
  configuration = getRevenueCatDeletionConfiguration(),
) {
  if (!configuration) throw new Error("REVENUECAT_ACCOUNT_DELETION_NOT_CONFIGURED");
  const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(configuration.projectId)}/customers/${encodeURIComponent(appUserId)}`;
  const headers = { Authorization: `Bearer ${configuration.apiKey}` };

  const current = await fetchImpl(url, { method: "GET", headers });
  if (current.status === 404) return;
  if (!current.ok) throw new Error(`REVENUECAT_ACCOUNT_LOOKUP_HTTP_${current.status}`);

  const deletion = await fetchImpl(url, { method: "DELETE", headers });
  if (deletion.status === 404) return;
  if (!deletion.ok) throw new Error(`REVENUECAT_ACCOUNT_DELETION_HTTP_${deletion.status}`);

  // RevenueCat procesa la eliminación de forma asíncrona. GET v2 no crea el
  // Customer y un 404 es la confirmación documentada de eliminación efectiva.
  const confirmation = await fetchImpl(url, { method: "GET", headers });
  if (confirmation.status === 404) return;
  if (!confirmation.ok) throw new Error(`REVENUECAT_ACCOUNT_CONFIRMATION_HTTP_${confirmation.status}`);
  throw new Error("REVENUECAT_ACCOUNT_DELETION_PENDING");
}
