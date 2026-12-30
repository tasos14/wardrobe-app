import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ItemForm } from '../components/ItemForm';
import { prefillFor } from '../items/draft';
import { useItemChanges } from '../items/queries';

export default function AddItemScreen() {
  const { create } = useItemChanges();
  const [savedCount, setSavedCount] = useState(0);
  const [requestId, setRequestId] = useState(randomUUID);
  const asked = useLocalSearchParams<{ category?: string; occasion?: string }>();

  return (
    <ItemForm
      key={savedCount}
      initialDraft={prefillFor(asked)}
      notice={savedCount ? 'savedAddNext' : undefined}
      save={(changes) => create({ ...changes, requestId })}
      actions={[
        { label: 'save', onSaved: () => router.back() },
        {
          label: 'saveAndAddAnother',
          variant: 'link',
          onSaved: () => {
            setRequestId(randomUUID());
            setSavedCount(savedCount + 1);
          },
        },
      ]}
    />
  );
}
