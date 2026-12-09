import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthContext";
import { getRevenueCatErrorMessage, logRevenueCatDiagnostic, restorePremiumPurchases } from "../billing/revenueCat";
import { useAutomaticSongSync } from "../data/songs/sync/AutomaticSongSyncProvider";
import { colors } from "../theme";
import type { RootStackParamList } from "../types";

const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions/";
type Props = NativeStackScreenProps<RootStackParamList, "Account">;

export function AccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { deleteAccount, premium, refreshPremium, signOut, user } = useAuth();
  const { resumeAfterAccountDeletionFailure, suspendForAccountDeletion } = useAutomaticSongSync();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<"restore" | "delete" | null>(null);
  const [deletePromptOpen, setDeletePromptOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function restorePurchases() {
    if (!user) return;
    setBusy("restore"); setError(null); setMessage(null);
    try {
      const result = await restorePremiumPurchases(user.id);
      await refreshPremium();
      setMessage(result.customerInfoHasPremium ? "Tu compra Premium quedó restaurada." : "No encontramos una suscripción Premium activa.");
    } catch (reason) {
      logRevenueCatDiagnostic("restore-purchases-from-account", reason);
      setError(getRevenueCatErrorMessage(reason));
    } finally { setBusy(null); }
  }

  function confirmDeletion() {
    if (deletePromptOpen || busy) return;
    if (!password) { setError("Ingresá tu contraseña para confirmar."); return; }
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
    setBusy("delete"); setError(null); setMessage(null);
    suspendForAccountDeletion();
    try {
      await deleteAccount(password);
      Alert.alert("Cuenta eliminada", "Tu cuenta y sus datos fueron eliminados. Musum seguirá disponible como invitado.", [
        { text: "Entendido", onPress: () => navigation.reset({ index: 0, routes: [{ name: "Library" }] }) },
      ]);
    } catch (reason) {
      resumeAfterAccountDeletionFailure(ownerUserId);
      setError(reason instanceof Error ? reason.message : "No pudimos eliminar la cuenta. Tus datos siguen guardados.");
      setBusy(null);
    }
  }

  if (!user) return <View style={styles.center}><Text style={styles.muted}>No hay una sesión activa.</Text></View>;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 28) }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      <View style={styles.card}>
        <Text style={styles.label}>EMAIL</Text><Text style={styles.value}>{user.email}</Text>
        <Text style={styles.label}>PLAN</Text><Text style={styles.value}>{premium?.entitlements.premium ? "Premium" : "Free"}</Text>
      </View>
      <Pressable style={styles.primary} onPress={() => navigation.navigate("Premium")}><Text style={styles.primaryText}>Ver Musum Premium</Text></Pressable>
      <Pressable style={styles.secondary} disabled={busy !== null} onPress={() => void restorePurchases()}>
        {busy === "restore" ? <ActivityIndicator color={colors.green} /> : <Text style={styles.secondaryText}>Restaurar compras</Text>}
      </Pressable>
      <Pressable style={styles.secondary} onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)}><Text style={styles.secondaryText}>Administrar suscripción</Text></Pressable>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <Pressable style={styles.secondary} disabled={busy !== null} onPress={() => void signOut().then(() => navigation.reset({ index: 0, routes: [{ name: "Library" }] }))}><Text style={styles.secondaryText}>Cerrar sesión</Text></Pressable>

      <View style={styles.dangerCard}>
        <Text style={styles.dangerTitle}>Eliminar mi cuenta</Text>
        <Text style={styles.dangerText}>Se eliminarán definitivamente tu cuenta, canciones y versiones vinculadas, sesiones y uso registrado. Las canciones anónimas que nunca vinculaste se conservarán en este dispositivo.</Text>
        <Text style={styles.dangerText}>Eliminar la cuenta no cancela automáticamente una suscripción de Apple. Podés administrarla antes o después desde App Store.</Text>
        <Pressable onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)}><Text style={styles.link}>Administrar suscripción</Text></Pressable>
        <View style={styles.passwordRow}>
          <TextInput style={styles.passwordInput} value={password} onChangeText={setPassword} placeholder="Contraseña actual" placeholderTextColor={colors.muted} secureTextEntry={!showPassword} editable={busy === null} />
          <Pressable style={styles.showButton} onPress={() => setShowPassword((value) => !value)}><Text style={styles.link}>{showPassword ? "Ocultar" : "Mostrar"}</Text></Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable style={[styles.deleteButton, (busy !== null || deletePromptOpen) && styles.disabled]} disabled={busy !== null || deletePromptOpen} onPress={confirmDeletion}>
          {busy === "delete" ? <ActivityIndicator color="#fff" /> : <Text style={styles.deleteText}>Eliminar mi cuenta</Text>}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background }, content: { width: "100%", maxWidth: 680, alignSelf: "center", padding: 20, gap: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }, muted: { color: colors.muted },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 18, gap: 6 },
  label: { color: colors.muted, fontSize: 12, fontWeight: "800", marginTop: 6 }, value: { color: colors.text, fontSize: 17 },
  primary: { minHeight: 50, borderRadius: 12, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" }, primaryText: { color: colors.background, fontWeight: "800" },
  secondary: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }, secondaryText: { color: colors.text, fontWeight: "700" },
  dangerCard: { marginTop: 20, borderWidth: 1, borderColor: colors.danger, borderRadius: 16, padding: 18, gap: 14 }, dangerTitle: { color: colors.danger, fontSize: 20, fontWeight: "800" }, dangerText: { color: colors.text, lineHeight: 22 },
  link: { color: colors.green, fontWeight: "700", textDecorationLine: "underline" },
  passwordRow: { flexDirection: "row", minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center" }, passwordInput: { flex: 1, color: colors.text, paddingHorizontal: 14, fontSize: 16 }, showButton: { minWidth: 76, minHeight: 44, alignItems: "center", justifyContent: "center" },
  deleteButton: { minHeight: 50, borderRadius: 12, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }, deleteText: { color: "#fff", fontWeight: "800" }, disabled: { opacity: 0.6 },
  error: { color: colors.danger, lineHeight: 21 }, message: { color: colors.green, lineHeight: 21 },
});
