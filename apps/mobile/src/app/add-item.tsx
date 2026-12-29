import { router } from 'expo-router';
import { useState } from 'react';
import { ItemForm } from '../components/ItemForm';
import { useItemChanges } from '../items/queries';

export default function AddItemScreen() {
  const { create } = useItemChanges();
  const [savedCount, setSavedCount] = useState(0);

  return (
    <ItemForm
      key={savedCount}
      notice={savedCount ? 'savedAddNext' : undefined}
      save={create}
      actions={[
        { label: 'save', onSaved: () => router.back() },
        {
          label: 'saveAndAddAnother',
          variant: 'link',
          onSaved: () => setSavedCount(savedCount + 1),
        },
      ]}
    />
  );
}
