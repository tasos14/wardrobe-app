import { StyleSheet, View } from 'react-native';
import { t, type TranslationKey } from '../i18n';
import { spacing } from '../theme';
import { Button } from './Button';
import { Body } from './Text';

export function SavedNotice({
  message,
  onRetry,
}: {
  message: TranslationKey;
  onRetry: () => void;
}) {
  return (
    <View style={styles.notice}>
      <Body accessibilityLiveRegion="polite">{t(message)}</Body>
      <Button variant="link" label={t('retry')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignItems: 'center', padding: spacing.small },
});
