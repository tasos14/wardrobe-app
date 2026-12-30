import type { Category, Item } from '@wardrobe/shared';
import { router } from 'expo-router';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { useItems } from '../items/queries';
import { useClosetFilters } from '../items/useClosetFilters';
import { spacing, useThemeColors } from '../theme';
import { Button } from './Button';
import { ClosetControls } from './ClosetControls';
import { ClosetResults } from './ClosetResults';
import { EmptyState } from './EmptyState';
import { Title } from './Text';

interface PiecePickerProps {
  category?: Category;
  onPick: (item: Item) => void;
  onClose: () => void;
}

function CategoryCloset({ category, onPick, onClose }: PiecePickerProps) {
  const filters = useClosetFilters(category ? { category } : {});
  const title = category ? t(`slot.${category}`) : t('chooseItem');
  const items = useItems(filters.applied, { orSaved: true });
  const filtered = Object.keys(filters.active).length > 0;
  const found = items.data?.pages.flatMap((page) => page.items) ?? [];
  const isEmptyCategory =
    !filtered && !items.isPlaceholderData && items.data !== undefined && found.length === 0;

  const pick = (id: string) => {
    const chosen = found.find((item) => item.id === id);
    if (chosen) onPick(chosen);
  };

  const addItem = () => {
    onClose();
    router.push('/add-item');
  };

  if (isEmptyCategory)
    return (
      <EmptyState
        title={title}
        description={t(category ? 'categoryEmpty' : 'closetEmptyDescription')}
        action={{ label: t('addItem'), onPress: addItem }}
      />
    );

  return (
    <>
      <Title>{title}</Title>
      <ClosetControls filters={filters} />
      <View style={styles.results}>
        <ClosetResults items={items} filtered={filtered} onPress={pick} />
      </View>
    </>
  );
}

export function PiecePicker(props: PiecePickerProps) {
  const colors = useThemeColors();

  return (
    <Modal animationType="slide" onRequestClose={props.onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={styles.results}>
          <CategoryCloset {...props} />
        </View>
        <View style={styles.footer}>
          <Button variant="link" label={t('cancel')} onPress={props.onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  results: { flex: 1 },
  footer: { padding: spacing.small },
});
