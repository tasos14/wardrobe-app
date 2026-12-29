import type { Outfit } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { Button } from '../../../components/Button';
import { LoadedOutfit } from '../../../components/LoadedOutfit';
import { PieceRow } from '../../../components/PieceRow';
import { WearToday } from '../../../components/WearToday';
import { Body, ErrorMessage, Title } from '../../../components/Text';
import { t } from '../../../i18n';
import { nameOf } from '../../../items/details';
import { gapsIn, type Target } from '../../../outfits/draft';
import { useOutfitChanges } from '../../../outfits/queries';
import { explainOutfit } from '../../../outfits/validity';
import { useMounted } from '../../../useMounted';
import { spacing, useThemeColors } from '../../../theme';

const edit = (id: string, target?: Target) =>
  router.push({ pathname: '/outfits/[id]/edit', params: { id, ...target } });

function Repairs({ outfit }: { outfit: Outfit }) {
  const { deleted, missing } = gapsIn(outfit.items);

  return (
    <>
      <Title>{t('incomplete')}</Title>
      {explainOutfit(outfit.items).map((problem) => (
        <Body key={problem}>{problem}</Body>
      ))}
      {deleted.map((piece) => (
        <Button
          key={piece.id}
          label={t('replacePiece', { name: nameOf(piece) })}
          onPress={() => edit(outfit.id, { category: piece.category, replacing: piece.id })}
        />
      ))}
      {missing.map((category) => (
        <Button
          key={category}
          label={t(`add.${category}`)}
          onPress={() => edit(outfit.id, { category })}
        />
      ))}
    </>
  );
}

function useDelete(id: string) {
  const { remove } = useOutfitChanges();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useMounted();

  const deleteNow = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await remove(id);
      if (mounted.current) router.dismissTo('/outfits');
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };

  const confirm = () =>
    Alert.alert(t('deleteOutfitTitle'), t('deleteOutfitMessage'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => void deleteNow() },
    ]);

  return { deleting, failed, confirm };
}

function Details({ outfit }: { outfit: Outfit }) {
  const colors = useThemeColors();
  const { deleting, failed, confirm } = useDelete(outfit.id);
  const duplicate = () => router.push({ pathname: '/outfits/new', params: { from: outfit.id } });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <Title>{outfit.name ?? t('untitledOutfit')}</Title>
      {outfit.items.map((piece) => (
        <PieceRow key={piece.id} piece={piece} />
      ))}
      {outfit.incomplete && <Repairs outfit={outfit} />}
      {!outfit.incomplete && !outfit.deletedAt && <WearToday outfit={outfit} />}
      {failed && <ErrorMessage message={t('errorDeleteOutfit')} />}
      <Button label={t('editOutfit')} disabled={deleting} onPress={() => edit(outfit.id)} />
      <Button variant="link" label={t('duplicate')} disabled={deleting} onPress={duplicate} />
      <Button variant="link" label={t('deleteOutfit')} disabled={deleting} onPress={confirm} />
    </ScrollView>
  );
}

export default function OutfitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <LoadedOutfit id={id}>{(outfit) => <Details outfit={outfit} />}</LoadedOutfit>;
}

const styles = StyleSheet.create({
  content: { gap: spacing.medium, padding: spacing.medium },
});
