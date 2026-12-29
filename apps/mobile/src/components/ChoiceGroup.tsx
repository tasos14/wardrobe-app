import { Pressable, StyleSheet, Text, View } from 'react-native';
import { minimumTouchSize, spacing, useThemeColors } from '../theme';

interface ChoiceGroupProps<Value extends string> {
  label: string;
  values: readonly Value[];
  selected: readonly Value[];
  nameOf: (value: Value) => string;
  onPress: (value: Value) => void;
  multiple?: boolean;
  disabled?: boolean;
  swatchOf?: (value: Value) => string | undefined;
}

export function ChoiceGroup<Value extends string>({
  label,
  values,
  selected,
  nameOf,
  onPress,
  multiple = false,
  disabled = false,
  swatchOf,
}: ChoiceGroupProps<Value>) {
  const colors = useThemeColors();

  return (
    <View
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      accessibilityLabel={label}
      style={styles.group}
    >
      <Text style={{ color: colors.text }}>{label}</Text>
      <View style={styles.choices}>
        {values.map((value) => {
          const checked = selected.includes(value);
          const swatch = swatchOf?.(value);

          return (
            <Pressable
              key={value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityLabel={nameOf(value)}
              accessibilityState={{ checked, disabled }}
              disabled={disabled}
              onPress={() => onPress(value)}
              style={[
                styles.choice,
                { borderColor: checked ? colors.primary : colors.border },
                checked && { backgroundColor: colors.surface },
                disabled && styles.disabled,
              ]}
            >
              {swatch && (
                <View
                  style={[styles.swatch, { backgroundColor: swatch, borderColor: colors.border }]}
                />
              )}
              <Text style={{ color: colors.text }}>
                {checked ? `✓ ${nameOf(value)}` : nameOf(value)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.small },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  choice: {
    minHeight: minimumTouchSize,
    minWidth: minimumTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.small,
    paddingHorizontal: spacing.medium,
    borderWidth: 2,
    borderRadius: 8,
  },
  disabled: { opacity: 0.6 },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
});
