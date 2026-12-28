import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useThemeColors } from '../theme';

export function StateView({ children }: { children: ReactNode }) {
  const colors = useThemeColors();

  return <View style={[styles.view, { backgroundColor: colors.background }]}>{children}</View>;
}

const styles = StyleSheet.create({
  view: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.medium,
    padding: spacing.large,
  },
});
