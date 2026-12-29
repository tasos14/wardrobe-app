import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { Body } from './Text';

export function UploadProgress({ fraction }: { fraction: number }) {
  const colors = useThemeColors();
  const percent = Math.round(fraction * 100);

  return (
    <View style={styles.progress}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('uploadProgress')}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={[styles.track, { borderColor: colors.border }]}
      >
        <View style={[styles.bar, { width: `${percent}%`, backgroundColor: colors.primary }]} />
      </View>
      <Body>{t('uploading', { percent: String(percent) })}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { gap: spacing.small },
  track: { height: 12, borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  bar: { height: '100%' },
});
