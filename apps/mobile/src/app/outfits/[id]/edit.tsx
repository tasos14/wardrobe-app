import { categorySchema } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { LoadedOutfit } from '../../../components/LoadedOutfit';
import { OutfitBuilder } from '../../../components/OutfitBuilder';
import { useOutfitChanges } from '../../../outfits/queries';

export default function EditOutfitScreen() {
  const { id, category, replacing } = useLocalSearchParams<{
    id: string;
    category?: string;
    replacing?: string;
  }>();
  const { update } = useOutfitChanges();
  const wanted = categorySchema.safeParse(category).data;

  return (
    <LoadedOutfit id={id}>
      {(outfit) => (
        <OutfitBuilder
          key={outfit.id}
          initialName={outfit.name ?? ''}
          initialPieces={outfit.items}
          initialTarget={wanted ? { category: wanted, replacing } : null}
          save={(changes) => update(outfit.id, changes)}
          onSaved={() => router.back()}
        />
      )}
    </LoadedOutfit>
  );
}
