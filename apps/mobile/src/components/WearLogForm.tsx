import { calendarDateSchema, type Item } from '@wardrobe/shared';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { ApiError, ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { nameOf } from '../items/details';
import { spacing, useThemeColors } from '../theme';
import { useMounted } from '../useMounted';
import { today, yesterday } from '../wearLogs/days';
import { Button } from './Button';
import { PiecePicker } from './PiecePicker';
import { PieceRow } from './PieceRow';
import { Body, ErrorMessage } from './Text';
import { TextField } from './TextField';

export interface WornDay {
  wornOn: string;
  itemIds: string[];
}

const problemWithDate = (date: string): TranslationKey | null => {
  if (!calendarDateSchema.safeParse(date).success) return 'errorDate';
  return date > today() ? 'errorFutureDate' : null;
};

const failureOf = (error: unknown): TranslationKey => {
  if (error instanceof ConnectionError) return 'errorSaveOffline';
  if (!(error instanceof ApiError)) return 'errorSave';
  if (error.fields.wornOn) return 'errorFutureDate';
  return error.fields.itemIds ? 'errorOutfitPieces' : 'errorSave';
};

const useSave = (save: (day: WornDay) => Promise<unknown>, onSaved: () => void) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const mounted = useMounted();

  const submit = async (day: WornDay) => {
    setSaving(true);
    setError(null);
    try {
      await save(day);
      if (mounted.current) onSaved();
    } catch (failure) {
      setError(failureOf(failure));
    }
    setSaving(false);
  };

  return { saving, error, submit };
};

interface WearLogFormProps {
  initialDate?: string;
  initialPieces?: Item[];
  save: (day: WornDay) => Promise<unknown>;
  onSaved: () => void;
}

export function WearLogForm({
  initialDate = today(),
  initialPieces = [],
  save,
  onSaved,
}: WearLogFormProps) {
  const colors = useThemeColors();
  const [date, setDate] = useState(initialDate);
  const [pieces, setPieces] = useState(initialPieces);
  const [picking, setPicking] = useState(false);
  const { saving, error, submit } = useSave(save, onSaved);
  const dateProblem = date === initialDate ? null : problemWithDate(date);

  const add = (chosen: Item) => {
    setPieces((current) => [...current.filter((piece) => piece.id !== chosen.id), chosen]);
    setPicking(false);
  };

  const remove = (removed: Item) =>
    setPieces((current) => current.filter((piece) => piece.id !== removed.id));

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label={t('wornOnLabel')}
          value={date}
          onChangeText={setDate}
          maxLength={10}
          keyboardType="numbers-and-punctuation"
          editable={!saving}
        />
        <View style={styles.shortcuts}>
          <Button
            variant="link"
            label={t('today')}
            disabled={saving}
            onPress={() => setDate(today())}
          />
          <Button
            variant="link"
            label={t('yesterday')}
            disabled={saving}
            onPress={() => setDate(yesterday())}
          />
        </View>
        {dateProblem && <ErrorMessage message={t(dateProblem)} />}
        {pieces.map((piece) => (
          <View key={piece.id}>
            <PieceRow piece={piece} />
            <Button
              variant="link"
              label={t('removePiece', { name: nameOf(piece) })}
              disabled={saving}
              onPress={() => remove(piece)}
            />
          </View>
        ))}
        {pieces.length === 0 && <Body>{t('chooseSomething')}</Body>}
        <Button
          variant="link"
          label={t('addWornItem')}
          disabled={saving}
          onPress={() => setPicking(true)}
        />
        {error && <ErrorMessage message={t(error)} />}
        {saving && <Body accessibilityLiveRegion="polite">{t('saving')}</Body>}
        <Button
          label={t('save')}
          disabled={saving || pieces.length === 0 || dateProblem !== null}
          onPress={() => void submit({ wornOn: date, itemIds: pieces.map(({ id }) => id) })}
        />
      </ScrollView>
      {picking && <PiecePicker onPick={add} onClose={() => setPicking(false)} />}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.medium, padding: spacing.medium },
  shortcuts: { flexDirection: 'row', justifyContent: 'center' },
});
