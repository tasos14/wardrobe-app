import type { Item } from '@wardrobe/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button } from '../../../components/Button';
import { ItemForm } from '../../../components/ItemForm';
import { LoadedItem } from '../../../components/LoadedItem';
import { ErrorMessage } from '../../../components/Text';
import { t } from '../../../i18n';
import { useItemChanges } from '../../../items/queries';
import { useMounted } from '../../../useMounted';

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
      if (mounted.current) router.dismissTo('/closet');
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

export default function EditItemScreen() {
  return <LoadedItem>{(item) => <EditItem key={item.id} item={item} />}</LoadedItem>;
}
