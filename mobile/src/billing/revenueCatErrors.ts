type RevenueCatErrorLike = {
  userCancelled?: boolean | null;
  message?: string;
  code?: string;
};

export function getRevenueCatErrorMessage(error: unknown) {
  const maybeError = error as RevenueCatErrorLike | null;
  const code = maybeError?.code?.toUpperCase() ?? "";
  const message = maybeError?.message?.toLowerCase() ?? (typeof error === "string" ? error.toLowerCase() : "");

  if (maybeError?.userCancelled || code.includes("CANCEL")) return "Compra cancelada.";
  if (code.includes("NETWORK") || message.includes("network") || message.includes("offline")) {
    return "No pudimos conectarnos con la tienda. Revisá tu conexión e intentá de nuevo.";
  }
  if (code.includes("PURCHASE_NOT_ALLOWED") || message.includes("purchase not allowed")) {
    return "Las compras no están habilitadas en este dispositivo.";
  }
  if (code.includes("PAYMENT_PENDING") || message.includes("payment pending")) {
    return "La compra está pendiente de aprobación en App Store.";
  }
  if (
    code.includes("PRODUCT_NOT_AVAILABLE")
    || message.includes("none of the products")
    || message.includes("could not be fetched from app store connect")
  ) {
    return "Los planes Premium no están disponibles en este momento. Probá de nuevo más tarde.";
  }
  if (message.includes("native-module-unavailable")) {
    return "Las compras no están disponibles en esta versión. Actualizá Musum e intentá de nuevo.";
  }

  return "No pudimos completar la operación con App Store. Probá de nuevo más tarde.";
}

