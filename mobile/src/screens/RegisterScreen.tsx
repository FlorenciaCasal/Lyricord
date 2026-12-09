import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useHeaderHeight } from "@react-navigation/elements";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthContext";
import { colors } from "../theme";
import type { RootStackParamList } from "../types";
import { PREMIUM_PRIVACY_URL, PREMIUM_TERMS_URL } from "../utils/premiumLegalLinks";

type Props = NativeStackScreenProps<RootStackParamList, "Register">;

export function RegisterScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { signUp } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      await signUp(email.trim(), password, confirmPassword, acceptTerms);
      if (route.params?.fromLibrary && navigation.canGoBack()) navigation.popTo("Library");
      else navigation.reset({ index: 0, routes: [{ name: "Library" }] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos crear la cuenta.");
    } finally {
      setPending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight : 0}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
      <Text style={styles.title}>Creá tu cuenta</Text>
      <Text style={styles.subtitle}>Respaldá tu repertorio y accedé desde tus dispositivos. Podés seguir usando Musum sin cuenta.</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" autoComplete="email" editable={!pending} />
      <View style={styles.passwordRow}>
        <TextInput style={styles.passwordInput} value={password} onChangeText={setPassword} placeholder="Contraseña" placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoComplete="new-password" editable={!pending} />
        <Pressable accessibilityRole="button" onPress={() => setShowPassword((value) => !value)} style={styles.showButton}>
          <Text style={styles.showButtonText}>{showPassword ? "Ocultar" : "Mostrar"}</Text>
        </Pressable>
      </View>
      <TextInput style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Repetí la contraseña" placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoComplete="new-password" editable={!pending} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acceptTerms }} onPress={() => setAcceptTerms((value) => !value)} style={styles.checkboxRow}>
        <View style={[styles.checkbox, acceptTerms && styles.checkboxChecked]}><Text style={styles.checkmark}>{acceptTerms ? "✓" : ""}</Text></View>
        <Text style={styles.checkboxText}>Acepto los términos de uso y la política de privacidad.</Text>
      </Pressable>
      <View style={styles.legalRow}>
        <Pressable onPress={() => void Linking.openURL(PREMIUM_TERMS_URL)}><Text style={styles.link}>Términos de uso</Text></Pressable>
        <Pressable onPress={() => void Linking.openURL(PREMIUM_PRIVACY_URL)}><Text style={styles.link}>Política de privacidad</Text></Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={[styles.primary, pending && styles.disabled]} disabled={pending} onPress={() => void submit()}>
        {pending ? <ActivityIndicator color={colors.background} /> : <Text style={styles.primaryText}>Crear cuenta</Text>}
      </Pressable>
      <Pressable disabled={pending} onPress={() => navigation.goBack()} style={styles.secondary}>
        <Text style={styles.secondaryText}>Ya tengo cuenta</Text>
      </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { width: "100%", maxWidth: 560, alignSelf: "center", padding: 24, gap: 16 },
  title: { color: colors.text, fontSize: 30, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 23, marginBottom: 8 },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 16, color: colors.text, backgroundColor: colors.surface, fontSize: 16 },
  passwordRow: { minHeight: 52, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface },
  passwordInput: { flex: 1, minHeight: 50, paddingHorizontal: 16, color: colors.text, fontSize: 16 },
  showButton: { minWidth: 76, minHeight: 44, alignItems: "center", justifyContent: "center" },
  showButtonText: { color: colors.green, fontWeight: "700" },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: colors.green, borderColor: colors.green },
  checkmark: { color: colors.background, fontWeight: "900" },
  checkboxText: { color: colors.text, flex: 1, lineHeight: 21 },
  legalRow: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  link: { color: colors.green, textDecorationLine: "underline" },
  error: { color: colors.danger, lineHeight: 21 },
  primary: { minHeight: 52, backgroundColor: colors.green, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  primaryText: { color: colors.background, fontWeight: "800", fontSize: 16 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: colors.text, fontWeight: "700" },
  disabled: { opacity: 0.6 },
});
