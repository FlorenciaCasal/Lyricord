import type { AutomaticSongSyncState } from "../data/songs/sync/AutomaticSongSyncCoordinator";

export function getSongSyncStatusMessage(state: AutomaticSongSyncState): string | null {
  if (state.status === "syncing") return "Guardando respaldo...";
  if (state.status === "offline") return state.pending > 0 ? "Sin conexión · se respaldará cuando vuelva" : null;
  if (state.status === "pending") return state.pending > 0 ? "Cambios guardados en este dispositivo" : null;
  if (state.status === "attention") return "Hay un cambio para revisar";
  if (state.status === "error") return state.pending > 0 ? "No pudimos respaldar los cambios todavía" : null;
  return null;
}
