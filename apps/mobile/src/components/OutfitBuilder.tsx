import type { Item, NewOutfit } from '@wardrobe/shared';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { ApiError, ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { nameOf } from '../items/details';
import {
  bodies,
  bodyAfterPicking,
  slotsOf,
  splitByBody,
  startingBody,
  withPiece,
  type Target,
} from '../outfits/draft';
import { explainOutfit } from '../outfits/validity';
import { spacing, useThemeColors } from '../theme';
import { useMounted } from '../useMounted';
import { Button } from './Button';
import { ChoiceGroup } from './ChoiceGroup';
import { OutfitSlot } from './OutfitSlot';
import { PiecePicker } from './PiecePicker';
import { Body, ErrorMessage } from './Text';
import { TextField } from './TextField';

const failureOf = (error: unknown): TranslationKey => {
  if (error instanceof ConnectionError) return 'errorSaveOffline';
  return error instanceof ApiError && error.fields.itemIds ? 'errorOutfitPieces' : 'errorSave';
};

const useSave = (save: (outfit: NewOutfit) => Promise<unknown>, onSaved: () => void) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const mounted = useMounted();

  const submit = async (outfit: NewOutfit) => {
    setSaving(true);
    setError(null);
    try {
      await save(outfit);
      if (mounted.current) onSaved();
    } catch (failure) {
      setError(failureOf(failure));
    }
    setSaving(false);
  };

  return { saving, error, submit };
};

const usePieces = (initialPieces: Item[], initialTarget: Target | null) => {
  const [pieces, setPieces] = useState(initialPieces);
  const [body, setBody] = useState(() => startingBody(initialPieces));
  const [target, setTarget] = useState(initialTarget);

  return {
    ...splitByBody(pieces, body),
    body,
    setBody,
    target,
    choose: setTarget,
    close: () => setTarget(null),
    pick: (chosen: Item) => {
      if (!target) return;
      setPieces((current) => withPiece(current, chosen, target));
      setBody((current) => bodyAfterPicking(current, chosen));
      setTarget(null);
    },
    remove: (removed: Item) =>
      setPieces((current) => current.filter((piece) => piece.id !== removed.id)),
  };
};

const problemsWith = (pieces: Item[]) => [
  ...explainOutfit(pieces),
  ...(pieces.some((piece) => piece.deletedAt) ? [t('replaceDeleted')] : []),
];

interface OutfitBuilderProps {
  initialName?: string;
  initialPieces?: Item[];
  initialTarget?: Target | null;
  save: (outfit: NewOutfit) => Promise<unknown>;
  onSaved: () => void;
}

export function OutfitBuilder({
  initialName = '',
  initialPieces = [],
  initialTarget = null,
  save,
  onSaved,
}: OutfitBuilderProps) {
  const colors = useThemeColors();
  const [name, setName] = useState(initialName);
  const draft = usePieces(initialPieces, initialTarget);
  const { saving, error, submit } = useSave(save, onSaved);
  const problems = problemsWith(draft.used);

  const submitDraft = () =>
    void submit({ name: name.trim() || null, itemIds: draft.used.map(({ id }) => id) });

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('outfitNameLabel')}
          value={name}
          onChangeText={setName}
          maxLength={100}
          editable={!saving}
        />
        <ChoiceGroup
          label={t('bodyLabel')}
          values={bodies}
          selected={[draft.body]}
          nameOf={(value) => t(`body.${value}`)}
          onPress={draft.setBody}
          disabled={saving}
        />
        {draft.kept.length > 0 && (
          <Body accessibilityLiveRegion="polite">
            {t('keptPieces', { names: draft.kept.map(nameOf).join('; ') })}
          </Body>
        )}
        {slotsOf(draft.body).map((category) => (
          <OutfitSlot
            key={category}
            category={category}
            pieces={draft.used.filter((piece) => piece.category === category)}
            locked={saving}
            onChoose={draft.choose}
            onRemove={draft.remove}
          />
        ))}
        {problems.map((problem) => (
          <Body key={problem}>{problem}</Body>
        ))}
        {error && <ErrorMessage message={t(error)} />}
        {saving && <Body accessibilityLiveRegion="polite">{t('saving')}</Body>}
        <Button label={t('save')} disabled={saving || problems.length > 0} onPress={submitDraft} />
      </ScrollView>
      {draft.target && (
        <PiecePicker category={draft.target.category} onPick={draft.pick} onClose={draft.close} />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.medium, padding: spacing.medium },
});
