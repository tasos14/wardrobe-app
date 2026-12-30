import type { WearLog } from '@wardrobe/shared';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { spacing, useThemeColors } from '../theme';
import { ItemPhoto } from './ItemPhoto';
import { LoggedToday } from './LoggedToday';
import { ErrorMessage, Title } from './Text';
import { useAttempt } from './useAttempt';

interface LoggedOutfitProps {
  number: number;
  log: WearLog;
  undo: (log: WearLog) => Promise<void>;
}

export function LoggedOutfit({ number, log, undo }: LoggedOutfitProps) {
  const colors = useThemeColors();
  const { busy, error, attempt } = useAttempt();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Title>{t('loggedOutfitTitle', { number: String(number) })}</Title>
      <View style={styles.pieces}>
        {log.items.map((item) => (
          <View key={item.id} style={[styles.photo, { backgroundColor: colors.background }]}>
            <ItemPhoto item={item} label={nameOf(item)} />
          </View>
        ))}
      </View>
      <LoggedToday
        undoLabel={t('forLoggedOutfit', { action: t('undo'), number: String(number) })}
        disabled={busy}
        onUndo={() => void attempt(() => undo(log), 'errorUndo')}
      />
      {error && <ErrorMessage message={t(error)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: spacing.medium,
    marginHorizontal: spacing.medium,
    borderRadius: 8,
  },
  pieces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.small },
  photo: { width: 100, height: 100, borderRadius: 8 },
});
