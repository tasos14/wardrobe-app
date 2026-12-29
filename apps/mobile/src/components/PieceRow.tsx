import type { Item } from '@wardrobe/shared';
import { StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { spacing, useThemeColors } from '../theme';
import { ItemPhoto } from './ItemPhoto';

export function PieceRow({ piece }: { piece: Item }) {
  const colors = useThemeColors();

  return (
    <View style={styles.row}>
      <View style={[styles.thumbnail, { backgroundColor: colors.surface }]}>
        <ItemPhoto item={piece} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{nameOf(piece)}</Text>
        {piece.deletedAt && <Text style={{ color: colors.danger }}>{t('deletedPiece')}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium },
  thumbnail: { width: 64, height: 64, borderRadius: 8 },
  text: { flex: 1 },
  name: { fontSize: 16 },
});
