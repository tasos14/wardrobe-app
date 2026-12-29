import type { Item } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { ItemForm } from '../../components/ItemForm';
import { LoadingState } from '../../components/LoadingState';
import { ErrorMessage } from '../../components/Text';
import { t } from '../../i18n';
import { useItem, useItemChanges } from '../../items/queries';
import { useMounted } from '../../useMounted';

function EditItem({ item }: { item: Item }) {
  const { update, remove } = useItemChanges();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useMounted();

  const deleteNow = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await remove(item.id);
      if (mounted.current) router.back();
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t('deleteItemTitle'), t('deleteItemMessage'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => void deleteNow() },
    ]);

  return (
    <ItemForm
      item={item}
      busy={deleting}
      save={(changes) => update(item.id, changes)}
      actions={[{ label: 'saveChanges', onSaved: () => router.back() }]}
    >
      {failed && <ErrorMessage message={t('errorDelete')} />}
      <Button variant="link" label={t('deleteItem')} disabled={deleting} onPress={confirmDelete} />
    </ItemForm>
  );
}

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError, isFetching, refetch } = useItem(id);

  if (data) return <EditItem key={data.id} item={data} />;
  if (isError && !isFetching)
    return <ErrorState message={t('errorLoadItem')} onRetry={() => void refetch()} />;
  return <LoadingState />;
}
