import { StyleSheet, Text, View } from "react-native";
import { useAutomaticSongSync } from "../data/songs";
import { colors } from "../theme";
import { getSongSyncStatusMessage } from "./songSyncStatusPresentation";

export function SongSyncStatusIndicator() {
  const { state } = useAutomaticSongSync();

  const message = getSongSyncStatusMessage(state);
  const attention = state.status === "attention" || state.status === "error";
  return (
    <View accessibilityLiveRegion="polite" style={styles.container}>
      {message ? <>
        <View style={[styles.dot, attention && styles.dotAttention]} />
        <Text style={[styles.text, attention && styles.textAttention]}>{message}</Text>
      </> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 20 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted },
  dotAttention: { backgroundColor: colors.danger },
  text: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  textAttention: { color: colors.text },
});
