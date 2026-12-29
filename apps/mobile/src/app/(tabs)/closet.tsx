import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { ClosetControls } from '../../components/ClosetControls';
import { EmptyState } from '../../components/EmptyState';
import { ClosetResults } from '../../components/ClosetResults';
import { t } from '../../i18n';
import { useItems } from '../../items/queries';
import { useClosetFilters } from '../../items/useClosetFilters';
import { spacing, useThemeColors } from '../../theme';

const addItem = () => router.push('/add-item');

export default function ClosetScreen() {
  const colors = useThemeColors();
  const filters = useClosetFilters();
  const items = useItems(filters.applied);
  const filtered = Object.keys(filters.active).length > 0;
  const isNewCloset =
    !filtered &&
    !items.isPlaceholderData &&
    items.data?.pages.every((page) => page.items.length === 0);

  if (isNewCloset)
    return (
      <EmptyState
        title={t('closetEmptyTitle')}
        description={t('closetEmptyDescription')}
        action={{ label: t('addItem'), onPress: addItem }}
      />
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ClosetControls filters={filters} />
      <View style={styles.results}>
        <ClosetResults items={items} filtered={filtered} />
      </View>
      <View style={styles.footer}>
        <Button label={t('addItem')} onPress={addItem} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  results: { flex: 1 },
  footer: { padding: spacing.medium },
});
