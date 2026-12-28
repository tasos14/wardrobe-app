import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../components/Button';
import { Body, ErrorMessage } from '../components/Text';
import { createCutout, type CutoutResult } from '../cutout/createCutout';
import { t, type TranslationKey } from '../i18n';
import { spacing, useThemeColors } from '../theme';

type Source = 'camera' | 'library';

interface Attempt {
  photoUri: string;
  outcome: (CutoutResult & { milliseconds: number }) | null;
}

const pickerOptions: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

const pickPhoto = async (source: Source) => {
  if (source === 'library') return ImagePicker.launchImageLibraryAsync(pickerOptions);
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  return granted ? ImagePicker.launchCameraAsync(pickerOptions) : 'denied';
};

function Photo({ label, uri }: { label: string; uri?: string }) {
  const colors = useThemeColors();

  return (
    <View style={styles.column}>
      <Body>{label}</Body>
      <View style={[styles.frame, { backgroundColor: colors.border }]}>
        {uri && (
          <Image
            accessible
            accessibilityLabel={label}
            source={{ uri }}
            resizeMode="contain"
            style={styles.image}
          />
        )}
      </View>
    </View>
  );
}

export default function BackgroundRemovalScreen() {
  const colors = useThemeColors();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);
  const outcome = attempt?.outcome;

  const process = async (photoUri: string) => {
    setAttempt({ photoUri, outcome: null });
    const startedAt = Date.now();
    const result = await createCutout(photoUri);
    setAttempt({ photoUri, outcome: { ...result, milliseconds: Date.now() - startedAt } });
  };

  const whileBusy = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    await work();
    setBusy(false);
  };

  const start = (source: Source) =>
    whileBusy(async () => {
      try {
        const picked = await pickPhoto(source);
        if (picked === 'denied') return setError('errorCameraDenied');
        const photoUri = picked.assets?.[0]?.uri;
        if (photoUri) await process(photoUri);
      } catch {
        setError('errorPhotoPicker');
      }
    });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <Button label={t('takePhoto')} disabled={busy} onPress={() => void start('camera')} />
      <Button label={t('choosePhoto')} disabled={busy} onPress={() => void start('library')} />
      {error && <ErrorMessage message={t(error)} />}
      {attempt && (
        <>
          <View style={styles.row}>
            <Photo label={t('originalPhoto')} uri={attempt.photoUri} />
            <Photo
              label={t('cutoutPhoto')}
              uri={outcome?.status === 'cutout' ? outcome.uri : undefined}
            />
          </View>
          <Body accessibilityLiveRegion="polite">
            {outcome
              ? t('processingTime', { milliseconds: String(outcome.milliseconds) })
              : t('removingBackground')}
          </Body>
          {outcome?.status === 'unavailable' && (
            <>
              <Body>{t('cutoutUnavailable')}</Body>
              <Button
                variant="link"
                label={t('retry')}
                disabled={busy}
                onPress={() => void whileBusy(() => process(attempt.photoUri))}
              />
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.medium, padding: spacing.medium },
  row: { flexDirection: 'row', gap: spacing.small },
  column: { flex: 1, gap: spacing.small },
  frame: { aspectRatio: 3 / 4 },
  image: { flex: 1 },
});
