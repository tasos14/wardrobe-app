import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import type { PhotoSource } from '../photos/pickPhoto';
import { useCapture, type Capture } from '../photos/useCapture';
import { useUpload, type UploadedPhotos } from '../photos/useUpload';
import { spacing, useThemeColors } from '../theme';
import { Button } from './Button';
import { PhotoChoice } from './PhotoChoice';
import { Body, ErrorMessage, Title } from './Text';
import { UploadProgress } from './UploadProgress';

const readyCutout = ({ cutout }: Capture) => (cutout.status === 'ready' ? cutout.uri : null);

interface PreviewProps {
  capture: Capture;
  useOriginal: boolean;
  locked: boolean;
  onChoose: (useOriginal: boolean) => void;
  onRetryCutout: () => void;
}

function Preview({ capture, useOriginal, locked, onChoose, onRetryCutout }: PreviewProps) {
  const { originalUri, cutout } = capture;
  const cutoutUri = readyCutout(capture);

  return (
    <>
      <View accessibilityRole="radiogroup" style={styles.row}>
        <PhotoChoice
          label={t('originalPhoto')}
          uri={originalUri}
          selected={useOriginal || !cutoutUri}
          disabled={locked}
          onPress={() => onChoose(true)}
        />
        {cutoutUri && (
          <PhotoChoice
            label={t('cutoutPhoto')}
            uri={cutoutUri}
            selected={!useOriginal}
            disabled={locked}
            onPress={() => onChoose(false)}
          />
        )}
      </View>
      {cutout.status === 'working' && !locked && (
        <Body accessibilityLiveRegion="polite">{t('removingBackground')}</Body>
      )}
      {cutout.status === 'unavailable' && !locked && (
        <>
          <Body accessibilityLiveRegion="polite">{t('noCutout')}</Body>
          <Button variant="link" label={t('retryCutout')} onPress={onRetryCutout} />
        </>
      )}
    </>
  );
}

export function PhotoCapture({ onUploaded }: { onUploaded?: (photos: UploadedPhotos) => void }) {
  const colors = useThemeColors();
  const { capture, error, preparing, start, retryCutout, clear } = useCapture();
  const { state, upload, reset } = useUpload(onUploaded);
  const [useOriginal, setUseOriginal] = useState(false);
  const [submitted, setSubmitted] = useState<Capture | null>(null);
  const uploading = state.status === 'uploading';
  const shown = submitted ?? capture;

  const forgetUpload = () => {
    reset();
    setSubmitted(null);
    setUseOriginal(false);
  };

  const startOver = () => {
    clear();
    forgetUpload();
  };

  const pick = (source: PhotoSource) => void start(source, forgetUpload);

  const send = (photos: Capture) =>
    void upload({
      originalUri: photos.originalUri,
      cutoutUri: useOriginal ? null : readyCutout(photos),
    });

  const submit = (photos: Capture) => {
    setSubmitted(photos);
    send(photos);
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      {state.status === 'done' ? (
        <>
          <Title>{t('photoUploaded')}</Title>
          <Button label={t('addAnotherPhoto')} onPress={startOver} />
        </>
      ) : (
        <>
          <Button
            label={t('takePhoto')}
            disabled={preparing || uploading}
            onPress={() => pick('camera')}
          />
          <Button
            label={t('choosePhoto')}
            disabled={preparing || uploading}
            onPress={() => pick('library')}
          />
          {preparing && <Body>{t('preparingPhoto')}</Body>}
          {error && <ErrorMessage message={t(error)} />}
          {error === 'errorCameraDenied' && (
            <Button
              variant="link"
              label={t('openSettings')}
              onPress={() => void Linking.openSettings()}
            />
          )}
          {shown && (
            <Preview
              capture={shown}
              useOriginal={useOriginal}
              locked={submitted !== null}
              onChoose={setUseOriginal}
              onRetryCutout={retryCutout}
            />
          )}
          {uploading && <UploadProgress fraction={state.fraction} />}
          {state.status === 'failed' && (
            <>
              <ErrorMessage message={t('errorUpload')} />
              <Button label={t('retry')} onPress={() => send(submitted!)} />
            </>
          )}
          {capture && !submitted && (
            <Button
              label={t(readyCutout(capture) ? 'usePhoto' : 'useOriginal')}
              onPress={() => submit(capture)}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.medium, padding: spacing.medium },
  row: { flexDirection: 'row', gap: spacing.small },
});
