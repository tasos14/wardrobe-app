import { Image, Pressable, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { Body } from './Text';

interface PhotoChoiceProps {
  label: string;
  uri: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}

export function PhotoChoice({ label, uri, selected, disabled, onPress }: PhotoChoiceProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, { borderColor: selected ? colors.primary : colors.border }]}
    >
      <Body>{label}</Body>
      <View style={[styles.frame, { backgroundColor: colors.surface }]}>
        <Image
          accessible
          accessibilityLabel={label}
          source={{ uri }}
          resizeMode="contain"
          style={styles.image}
        />
      </View>
      <Body>{selected ? t('selected') : ' '}</Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: { flex: 1, gap: spacing.small, padding: spacing.small, borderWidth: 2, borderRadius: 8 },
  frame: { aspectRatio: 3 / 4 },
  image: { flex: 1 },
});
