import { useQuery } from '@tanstack/react-query';
import type { Item } from '@wardrobe/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { ApiError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { draftOf, readDraft, type Draft, type ItemChanges } from '../items/draft';
import type { PhotoSource } from '../photos/pickPhoto';
import { suggestColor } from '../photos/suggestColor';
import { onSupabase } from '../photos/uploadPhoto';
import { useCapture, type Capture } from '../photos/useCapture';
import { useUpload } from '../photos/useUpload';
import { spacing, useThemeColors } from '../theme';
import { Button } from './Button';
import { ItemFields, OptionalFields } from './ItemFields';
import { PhotoCapture, readyCutout } from './PhotoCapture';
import { Body, ErrorMessage } from './Text';
import { UploadProgress } from './UploadProgress';

const chosenPhotos = (capture: Capture, useOriginal: boolean) => ({
  originalUri: capture.originalUri,
  cutoutUri: useOriginal ? null : readyCutout(capture),
});

const useSuggestedColor = (capture: Capture | null, useOriginal: boolean) => {
  const settled = capture && (useOriginal || capture.cutout.status !== 'working');
  const photos = settled ? chosenPhotos(capture, useOriginal) : null;
  const uri = photos?.cutoutUri ?? photos?.originalUri;
  const kind = photos?.cutoutUri ? 'cutout' : 'original';
  const { data } = useQuery({
    queryKey: ['photoColor', uri, kind],
    queryFn: () => suggestColor(uri!, kind),
    enabled: Boolean(uri),
    staleTime: Infinity,
    retry: false,
    networkMode: 'always',
  });

  return data ?? null;
};

const useMounted = () => {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
};

const detailErrors: TranslationKey[] = ['errorPrice', 'errorPurchaseDate'];

const failureOf = (error: unknown): TranslationKey =>
  error instanceof TypeError ? 'errorSaveOffline' : 'errorSave';

const lostUpload = (error: unknown) =>
  error instanceof ApiError &&
  Boolean(error.fields.originalPhotoPath ?? error.fields.cutoutPhotoPath);

export interface SaveAction {
  label: TranslationKey;
  variant?: 'primary' | 'link';
  onSaved: (item: Item) => void;
}

interface ItemFormProps {
  item?: Item;
  notice?: TranslationKey;
  actions: SaveAction[];
  save: (changes: ItemChanges) => Promise<Item>;
  children?: ReactNode;
}

function CurrentPhoto({ item }: { item: Item }) {
  const url = item.cutoutPhotoUrl ?? item.originalPhotoUrl;

  if (!url) return null;
  return (
    <Image
      accessible
      accessibilityLabel={t('currentPhoto')}
      source={{ uri: onSupabase(url) }}
      resizeMode="contain"
      style={styles.current}
    />
  );
}

export function ItemForm({ item, notice, actions, save, children }: ItemFormProps) {
  const colors = useThemeColors();
  const camera = useCapture();
  const { fraction, upload, forget } = useUpload();
  const [draft, setDraft] = useState(() => draftOf(item));
  const [useOriginal, setUseOriginal] = useState(false);
  const [errors, setErrors] = useState<TranslationKey[]>([]);
  const [saving, setSaving] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const mounted = useMounted();
  const { capture, preparing } = camera;
  const suggested = useSuggestedColor(capture, useOriginal);
  const color = draft.color ?? suggested;

  const change = (changed: Partial<Draft>) => setDraft((current) => ({ ...current, ...changed }));

  const pick = (source: PhotoSource) => void camera.start(source, () => setUseOriginal(false));

  const send = async (changes: ItemChanges, action: SaveAction) => {
    let photos = {};
    if (capture) {
      const uploaded = await upload(chosenPhotos(capture, useOriginal));
      if (!uploaded) return setErrors(['errorUpload']);
      photos = uploaded;
    }
    try {
      const saved = await save({ ...changes, ...photos });
      if (mounted.current) action.onSaved(saved);
    } catch (error) {
      if (lostUpload(error)) forget();
      setErrors([failureOf(error)]);
    }
  };

  const submit = async (action: SaveAction) => {
    const { details, errors: invalid } = readDraft(draft, color);
    const missingPhoto: TranslationKey[] = item || capture ? [] : ['errorPhotoRequired'];
    setErrors([...missingPhoto, ...invalid]);
    if (invalid.some((error) => detailErrors.includes(error))) setDetailsOpen(true);
    if (!details || missingPhoto.length) return;
    setSaving(true);
    await send(details, action);
    setSaving(false);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {notice && <Body accessibilityLiveRegion="polite">{t(notice)}</Body>}
        {item && !capture && <CurrentPhoto item={item} />}
        <PhotoCapture
          camera={camera}
          useOriginal={useOriginal}
          locked={saving}
          onPick={pick}
          onChoose={setUseOriginal}
        />
        <ItemFields draft={draft} color={color} locked={saving} onChange={change} />
        <OptionalFields
          draft={draft}
          locked={saving}
          onChange={change}
          open={detailsOpen}
          onToggle={() => setDetailsOpen(!detailsOpen)}
        />
        {errors.map((error) => (
          <ErrorMessage key={error} message={t(error)} />
        ))}
        {fraction !== null && <UploadProgress fraction={fraction} />}
        {saving && <Body accessibilityLiveRegion="polite">{t('saving')}</Body>}
        {capture?.cutout.status === 'working' && !useOriginal && (
          <Body>{t('savingKeepsOriginal')}</Body>
        )}
        {actions.map((action) => (
          <Button
            key={action.label}
            variant={action.variant}
            label={t(action.label)}
            disabled={saving || preparing}
            onPress={() => void submit(action)}
          />
        ))}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.medium, padding: spacing.medium },
  current: { aspectRatio: 3 / 4, width: '50%', alignSelf: 'center' },
});
