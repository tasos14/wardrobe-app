import { StyleSheet, Text, type TextProps } from 'react-native';
import { useThemeColors } from '../theme';

export function Title({ style, ...props }: TextProps) {
  const colors = useThemeColors();

  return (
    <Text
      accessibilityRole="header"
      style={[styles.title, { color: colors.text }, style]}
      {...props}
    />
  );
}

export function Body({ style, ...props }: TextProps) {
  const colors = useThemeColors();

  return <Text style={[styles.body, { color: colors.mutedText }, style]} {...props} />;
}

export function ErrorMessage({ message }: { message: string }) {
  const colors = useThemeColors();

  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.body, { color: colors.danger }]}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  body: { fontSize: 16, textAlign: 'center' },
});
