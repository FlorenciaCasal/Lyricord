import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useHeaderHeight } from "@react-navigation/elements";
import { useState } from "react";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthContext";
import { useAutomaticSongSync } from "../data/songs/sync/AutomaticSongSyncProvider";
import { colors } from "../theme";
import type { RootStackParamList } from "../types";

const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions/";
type Props = NativeStackScreenProps<RootStackParamList, "DeleteAccount">;

export function DeleteAccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { deleteAccount, user } = useAuth();
  const { resumeAfterAccountDeletionFailure, suspendForAccountDeletion } = useAutomaticSongSync();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletePromptOpen, setDeletePromptOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function confirmDeletion() {
    if (deletePromptOpen || busy) return;
    if (!password) { setError("Ingresá tu contraseña para confirmar."); return; }
    Keyboard.dismiss();
    setDeletePromptOpen(true);
    Alert.alert(
      "¿Eliminar tu cuenta definitivamente?",
      "Se eliminarán tu cuenta, canciones y versiones vinculadas, sesiones y registros de uso. Las canciones anónimas de este dispositivo se conservarán. Esta acción es irreversible.",
      [
        { text: "Cancelar", style: "cancel", onPress: () => setDeletePromptOpen(false) },
        { text: "Eliminar definitivamente", style: "destructive", onPress: () => { setDeletePromptOpen(false); void performDeletion(); } },
      ],
      { cancelable: true, onDismiss: () => setDeletePromptOpen(false) },
    );
  }

  async function performDeletion() {
    if (!user || busy) return;
    const ownerUserId = user.id;
    setBusy(true); setError(null);
    suspendForAccountDeletion();
    try {
      await deleteAccount(password);
      Alert.alert("Cuenta eliminada", "Tu cuenta y sus datos fueron eliminados. Musum seguirá disponible como invitado.", [
        { text: "Entendido", onPress: () => navigation.reset({ index: 0, routes: [{ name: "Library" }] }) },
      ]);
    } catch (reason) {
      resumeAfterAccountDeletionFailure(ownerUserId);
      setError(reason instanceof Error ? reason.message : "No pudimos eliminar la cuenta. Tus datos siguen guardados.");
      setBusy(false);
    }
  }

  if (!user) return <View style={styles.center}><Text style={styles.muted}>No hay una sesión activa.</Text></View>;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight : 0}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 28) + 20 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      >
        <View style={styles.dangerCard}>
          <Text style={styles.dangerTitle}>Esta acción es irreversible</Text>
          <Text style={styles.dangerText}>Se eliminarán definitivamente tu cuenta, canciones y versiones vinculadas, sesiones y uso registrado. Las canciones anónimas que nunca vinculaste se conservarán en este dispositivo.</Text>
          <Text style={styles.dangerText}>Eliminar la cuenta no cancela automáticamente una suscripción de Apple. Podés administrarla antes o después desde App Store.</Text>
          {Platform.OS === "ios" ? (
            <Pressable accessibilityRole="link" style={styles.subscriptionLink} onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)}>
              <Text style={styles.link}>Administrar suscripción</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.passwordLabel}>Confirmá con tu contraseña actual</Text>
        <View style={styles.passwordRow}>
          <TextInput
            style={styles.passwordInput}
            value={password}
            onChangeText={(value) => { setPassword(value); setError(null); }}
            placeholder="Contraseña actual"
            placeholderTextColor={colors.muted}
            secureTextEntry={!showPassword}
            autoComplete="current-password"
            editable={!busy}
            returnKeyType="done"
            onSubmitEditing={confirmDeletion}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} style={styles.showButton} onPress={() => setShowPassword((value) => !value)}>
            <Text style={styles.link}>{showPassword ? "Ocultar" : "Mostrar"}</Text>
          </Pressable>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" style={[styles.deleteButton, (busy || deletePromptOpen) && styles.disabled]} disabled={busy || deletePromptOpen} onPress={confirmDeletion}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.deleteText}>Eliminar mi cuenta</Text>}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 20, paddingTop: 16, gap: 18 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  muted: { color: colors.muted },
  dangerCard: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 16, padding: 18, gap: 14 },
  dangerTitle: { color: colors.danger, fontSize: 20, fontWeight: "800" },
  dangerText: { color: colors.text, fontSize: 15 },
  subscriptionLink: { minHeight: 44, alignSelf: "flex-start", justifyContent: "center" },
  link: { color: colors.green, fontWeight: "700", textDecorationLine: "underline" },
  passwordLabel: { color: colors.text, fontSize: 16, fontWeight: "700" },
  passwordRow: { flexDirection: "row", minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center" },
  passwordInput: { flex: 1, minHeight: 50, color: colors.text, paddingHorizontal: 14, fontSize: 16 },
  showButton: { minWidth: 76, minHeight: 44, alignItems: "center", justifyContent: "center" },
  deleteButton: { minHeight: 52, borderRadius: 12, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
  deleteText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  disabled: { opacity: 0.6 },
  error: { color: colors.danger },
});
