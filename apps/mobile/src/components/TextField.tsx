import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { minimumTouchSize, spacing, useThemeColors } from '../theme';

export function TextField({ label, ...props }: TextInputProps & { label: string }) {
  const colors = useThemeColors();

  return (
    <View style={styles.field}>
      <Text style={{ color: colors.text }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.mutedText}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.small },
  input: {
    minHeight: minimumTouchSize,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: spacing.medium,
    fontSize: 18,
  },
});
