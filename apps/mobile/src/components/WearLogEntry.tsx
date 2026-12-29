import type { WearLog } from '@wardrobe/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { spacing, useThemeColors } from '../theme';
import { nameOfDay } from '../wearLogs/days';
import { useWearLogChanges } from '../wearLogs/queries';
import { Button } from './Button';
import { ItemPhoto } from './ItemPhoto';
import { ErrorMessage } from './Text';

const useDelete = (id: string) => {
  const { remove } = useWearLogChanges();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const deleteNow = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await remove(id);
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };

  const confirm = () =>
    Alert.alert(t('deleteEntryTitle'), t('deleteEntryMessage'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => void deleteNow() },
    ]);

  return { deleting, failed, confirm };
};

export function WearLogEntry({ wearLog }: { wearLog: WearLog }) {
  const colors = useThemeColors();
  const { deleting, failed, confirm } = useDelete(wearLog.id);
  const described = {
    day: nameOfDay(wearLog.wornOn),
    names: wearLog.items.map(nameOf).join('; '),
  };
  const edit = () => router.push({ pathname: '/history/[id]/edit', params: { id: wearLog.id } });

  return (
    <View style={[styles.entry, { backgroundColor: colors.surface }]}>
      <View style={styles.photos}>
        {wearLog.items.map((piece) => (
          <View key={piece.id} style={styles.photo}>
            {piece.cutoutPhotoUrl || piece.originalPhotoUrl ? (
              <ItemPhoto item={piece} label={nameOf(piece)} />
            ) : (
              <Text style={{ color: colors.text }}>{nameOf(piece)}</Text>
            )}
          </View>
        ))}
      </View>
      {failed && <ErrorMessage message={t('errorDeleteEntry')} />}
      <View style={styles.actions}>
        <Button
          variant="link"
          label={t('edit')}
          accessibilityLabel={t('editEntryFor', described)}
          disabled={deleting}
          onPress={edit}
        />
        <Button
          variant="link"
          label={t('delete')}
          accessibilityLabel={t('deleteEntryFor', described)}
          disabled={deleting}
          onPress={confirm}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { gap: spacing.small, padding: spacing.medium, borderRadius: 8 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  photo: { width: 64, height: 64 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
});
