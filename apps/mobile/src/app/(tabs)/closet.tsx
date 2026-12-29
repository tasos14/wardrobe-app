import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { ItemRow } from '../../components/ItemRow';
import { LoadingState } from '../../components/LoadingState';
import { t } from '../../i18n';
import { useItems } from '../../items/queries';
import { spacing, useThemeColors } from '../../theme';

const addItem = () => router.push('/add-item');

export default function ClosetScreen() {
  const colors = useThemeColors();
  const { data, isError, isFetching, refetch } = useItems();

  if (!data) {
    if (isError && !isFetching)
      return <ErrorState message={t('errorLoadItems')} onRetry={() => void refetch()} />;
    return <LoadingState />;
  }
  if (data.length === 0)
    return (
      <EmptyState
        title={t('closetEmptyTitle')}
        description={t('closetEmptyDescription')}
        action={{ label: t('addItem'), onPress: addItem }}
      />
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        data={data}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => (
          <ItemRow
            item={item}
            onPress={() => router.push({ pathname: '/items/[id]', params: { id: item.id } })}
          />
        )}
      />
      <View style={styles.footer}>
        <Button label={t('addItem')} onPress={addItem} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  footer: { padding: spacing.medium },
});
