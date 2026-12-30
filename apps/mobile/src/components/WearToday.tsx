import type { Outfit } from '@wardrobe/shared';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { spacing } from '../theme';
import { useWearToday } from '../wearLogs/useWearToday';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';

export function WearToday({ outfit }: { outfit: Outfit }) {
  const { logged, busy, error, log, undo } = useWearToday({
    source: 'outfit',
    outfitId: outfit.id,
  });
  const name = outfit.name ?? t('untitledOutfit');

  return (
    <View style={styles.wear}>
      {logged ? (
        <>
          <Body accessibilityLiveRegion="polite">{t('loggedToday')}</Body>
          <Button
            variant="link"
            label={t('undo')}
            accessibilityLabel={t('undoFor', { name })}
            disabled={busy}
            onPress={() => void undo(logged)}
          />
        </>
      ) : (
        <Button
          label={t('wearToday')}
          accessibilityLabel={t('wearTodayFor', { name })}
          disabled={busy}
          onPress={() => void log()}
        />
      )}
      {error && <ErrorMessage message={t(error)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wear: { gap: spacing.small },
});
