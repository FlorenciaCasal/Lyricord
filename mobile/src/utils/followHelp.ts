export const FOLLOW_HELP_KEY = "lyricord.mobile.follow-help-seen";

export const FOLLOW_HELP_TITLE = "Tocá tu propia versión";
export const FOLLOW_HELP_DESCRIPTION =
  "Antes de usar el seguimiento, corregí los acordes incorrectos y eliminá las partes que no quieras tocar. Así Musum puede acompañarte mejor.";

export function shouldRestoreAutoFollow(preference: string | null, helpSeen: boolean): boolean {
  return preference === "true" && helpSeen;
}
