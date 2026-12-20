import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthContext";
import { getRevenueCatErrorMessage, logRevenueCatDiagnostic, restorePremiumPurchases } from "../billing/revenueCat";
import { confirmPremiumAfterStoreChange } from "../billing/premiumConfirmation";
import { colors } from "../theme";
import type { RootStackParamList } from "../types";

const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions/";
type Props = NativeStackScreenProps<RootStackParamList, "Account">;

type SettingRowProps = {
  icon: string;
  title: string;
  description?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  featured?: boolean;
  destructive?: boolean;
  last?: boolean;
};

function SettingRow({ icon, title, description, onPress, disabled, loading, featured, destructive, last }: SettingRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={description ? `${title}. ${description}` : title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, featured && styles.featuredRow, !last && styles.rowDivider, pressed && styles.rowPressed, disabled && styles.disabled]}
    >
      <View style={[styles.iconBox, destructive && styles.destructiveIconBox]} accessibilityElementsHidden>
        <Text style={[styles.icon, destructive && styles.destructive]}>{icon}</Text>
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, featured && styles.featuredTitle, destructive && styles.destructive]}>{title}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      {loading ? <ActivityIndicator color={colors.green} /> : <Text style={styles.chevron} accessibilityElementsHidden>›</Text>}
    </Pressable>
  );
}

export function AccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { premium, refreshPremium, signOut, user } = useAuth();
  const [busy, setBusy] = useState<"restore" | "signOut" | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success" | "pending"; text: string } | null>(null);
  const currentUserIdRef = useRef(user?.id ?? null);
  currentUserIdRef.current = user?.id ?? null;
  const refreshPremiumRef = useRef(refreshPremium);
  refreshPremiumRef.current = refreshPremium;
  useFocusEffect(useCallback(() => {
    if (user?.id) void refreshPremiumRef.current().catch(() => undefined);
  }, [user?.id]));
  const hasPremium = premium?.entitlements.premium === true;

  async function restorePurchases() {
    if (!user || busy) return;
    setBusy("restore");
    setFeedback(null);
    try {
      const result = await restorePremiumPurchases(user.id);
      const confirmation = await confirmPremiumAfterStoreChange({
        customerInfoHasPremium: result.customerInfoHasPremium,
        refresh: refreshPremium,
        isCurrent: () => currentUserIdRef.current === user.id,
      });
      if (confirmation === "session-changed") return;
      setFeedback({
        type: confirmation === "confirmed" ? "success" : confirmation === "pending" ? "pending" : "error",
        text: confirmation === "confirmed"
          ? "Tu suscripción Premium está activa en esta cuenta."
          : confirmation === "pending"
            ? "Estamos actualizando tu suscripción. Revisá Mi cuenta en unos minutos."
            : "No encontramos una suscripción Premium activa para restaurar.",
      });
    } catch (reason) {
      logRevenueCatDiagnostic("restore-purchases-from-account", reason);
      setFeedback({ type: "error", text: getRevenueCatErrorMessage(reason) });
    } finally {
      setBusy(null);
    }
  }

  async function closeSession() {
    if (busy) return;
    setBusy("signOut");
    setFeedback(null);
    try {
      await signOut();
      navigation.reset({ index: 0, routes: [{ name: "Library" }] });
    } catch (reason) {
      setFeedback({ type: "error", text: reason instanceof Error ? reason.message : "No pudimos cerrar sesión." });
      setBusy(null);
    }
  }

  if (!user) return <View style={styles.center}><Text style={styles.muted}>No hay una sesión activa.</Text></View>;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 28) + 20 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>IDENTIDAD</Text>
        <View style={styles.identityCard}>
          <Text style={styles.identityLabel}>EMAIL</Text>
          <Text style={styles.email} selectable>{user.email}</Text>
          <View style={styles.planRow}>
            <Text style={styles.identityLabel}>PLAN ACTUAL</Text>
            <Text style={[styles.planBadge, hasPremium && styles.premiumBadge]}>{hasPremium ? "Premium" : "Free"}</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>SUSCRIPCIÓN</Text>
        <View style={styles.rowsCard}>
          <SettingRow
            icon="✦"
            featured
            title={hasPremium ? "Musum Premium" : "Descubrí Musum Premium"}
            description={hasPremium ? "Consultá los beneficios de tu plan" : "Canciones e importaciones sin límite"}
            onPress={() => navigation.navigate("Premium")}
          />
          <SettingRow
            icon="↻"
            title="Restaurar compras"
            description="Recuperá una suscripción que ya contrataste"
            onPress={() => void restorePurchases()}
            disabled={busy !== null}
            loading={busy === "restore"}
            last={Platform.OS !== "ios"}
          />
          {Platform.OS === "ios" ? (
            <SettingRow
              icon="↗"
              title="Administrar suscripción"
              description="Gestioná tu suscripción desde Apple"
              onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)}
              last
            />
          ) : null}
        </View>
        <Text style={styles.restoreExplanation}>
          Restaurar puede trasladar una suscripción activa a esta cuenta de Musum. No recupera ni transfiere canciones de otra cuenta.
        </Text>
        {feedback ? <Text accessibilityRole="alert" style={feedback.type === "error" ? styles.error : feedback.type === "pending" ? styles.pending : styles.message}>{feedback.text}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>CUENTA</Text>
        <View style={styles.rowsCard}>
          <SettingRow icon="↪" title="Cerrar sesión" onPress={() => void closeSession()} disabled={busy !== null} loading={busy === "signOut"} />
          <SettingRow icon="×" title="Eliminar mi cuenta" onPress={() => navigation.navigate("DeleteAccount")} disabled={busy !== null} destructive last />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 20, paddingTop: 16, gap: 24 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  muted: { color: colors.muted },
  section: { gap: 10 },
  sectionLabel: { color: colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1.3, marginLeft: 4 },
  identityCard: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 18, gap: 7 },
  identityLabel: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  email: { color: colors.text, fontSize: 17, fontWeight: "600" },
  planRow: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 },
  planBadge: { color: colors.text, backgroundColor: colors.border, overflow: "hidden", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5, fontWeight: "800" },
  premiumBadge: { color: colors.background, backgroundColor: colors.green },
  rowsCard: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  featuredRow: { backgroundColor: "#0b211a" },
  rowDivider: { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  rowPressed: { backgroundColor: colors.border },
  iconBox: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  destructiveIconBox: { backgroundColor: "#3b1720" },
  icon: { color: colors.green, fontSize: 19, fontWeight: "700" },
  destructive: { color: colors.danger },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  featuredTitle: { color: colors.green },
  rowDescription: { color: colors.muted, fontSize: 13 },
  chevron: { color: colors.muted, fontSize: 26, lineHeight: 28 },
  disabled: { opacity: 0.55 },
  error: { color: colors.danger, marginHorizontal: 4 },
  message: { color: colors.green, marginHorizontal: 4 },
  pending: { color: colors.muted, marginHorizontal: 4 },
  restoreExplanation: { color: colors.muted, fontSize: 12, lineHeight: 17, marginHorizontal: 4 },
});
