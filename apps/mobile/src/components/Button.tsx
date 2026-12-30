import { Pressable, StyleSheet, Text } from 'react-native';
import { minimumTouchSize, spacing, useThemeColors } from '../theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'link';
  expanded?: boolean;
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  expanded,
  accessibilityLabel,
}: ButtonProps) {
  const colors = useThemeColors();
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        isPrimary && { backgroundColor: colors.primary },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, { color: isPrimary ? colors.onPrimary : colors.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minimumTouchSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.large,
    borderRadius: 8,
  },
  disabled: { opacity: 0.6 },
  label: { fontSize: 16, fontWeight: 'bold', textAlign: 'center' },
});
