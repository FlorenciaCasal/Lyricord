import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { colors } from "../theme";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
  editable?: boolean;
  onSubmitEditing?: () => void;
  returnKeyType?: "done" | "go" | "next";
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  visibilityLabel?: string;
};

export function PasswordInput({
  value,
  onChangeText,
  placeholder,
  autoComplete,
  editable = true,
  onSubmitEditing,
  returnKeyType,
  containerStyle,
  inputStyle,
  visibilityLabel = "contraseña",
}: Props) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      inputRef.current?.focus();
    }
  }, [visible]);

  function toggleVisibility() {
    restoreFocusRef.current = inputRef.current?.isFocused() === true;
    setVisible((current) => !current);
  }

  return (
    <View style={[styles.row, containerStyle]}>
      <TextInput
        key={visible ? "visible" : "secure"}
        ref={inputRef}
        style={[styles.input, inputStyle]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        accessibilityLabel={placeholder}
        secureTextEntry={!visible}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect={false}
        editable={editable}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={returnKeyType}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${visible ? "Ocultar" : "Mostrar"} ${visibilityLabel}`}
        accessibilityState={{ disabled: !editable }}
        disabled={!editable}
        style={styles.toggle}
        onPress={toggleVisibility}
      >
        <Text style={styles.toggleText}>{visible ? "Ocultar" : "Mostrar"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 16, color: colors.text, fontSize: 16 },
  toggle: { minWidth: 76, minHeight: 44, alignItems: "center", justifyContent: "center" },
  toggleText: { color: colors.green, fontWeight: "700" },
});
