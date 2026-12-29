import type { Outfit } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { LoadedOutfit } from '../../components/LoadedOutfit';
import { OutfitBuilder } from '../../components/OutfitBuilder';
import { t } from '../../i18n';
import { useOutfitChanges } from '../../outfits/queries';

const copyNameOf = ({ name }: Outfit) => (name ? t('copyName', { name }).slice(0, 100) : '');

export default function NewOutfitScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { create } = useOutfitChanges();
  const done = () => router.dismissTo('/outfits');

  if (!from) return <OutfitBuilder save={create} onSaved={done} />;
  return (
    <LoadedOutfit id={from}>
      {(source) => (
        <OutfitBuilder
          initialName={copyNameOf(source)}
          initialPieces={source.items}
          save={create}
          onSaved={done}
        />
      )}
    </LoadedOutfit>
  );
}
