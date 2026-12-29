import { Linking, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import type { PhotoSource } from '../photos/pickPhoto';
import type { Capture, useCapture } from '../photos/useCapture';
import { spacing } from '../theme';
import { Button } from './Button';
import { PhotoChoice } from './PhotoChoice';
import { Body, ErrorMessage } from './Text';

export const readyCutout = ({ cutout }: Capture) => (cutout.status === 'ready' ? cutout.uri : null);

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

interface PhotoCaptureProps {
  camera: ReturnType<typeof useCapture>;
  useOriginal: boolean;
  locked: boolean;
  onPick: (source: PhotoSource) => void;
  onChoose: (useOriginal: boolean) => void;
}

export function PhotoCapture({ camera, useOriginal, locked, onPick, onChoose }: PhotoCaptureProps) {
  const { capture, error, preparing, retryCutout } = camera;

  return (
    <>
      <Button
        label={t('takePhoto')}
        disabled={preparing || locked}
        onPress={() => onPick('camera')}
      />
      <Button
        label={t('choosePhoto')}
        disabled={preparing || locked}
        onPress={() => onPick('library')}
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
      {capture && (
        <Preview
          capture={capture}
          useOriginal={useOriginal}
          locked={locked}
          onChoose={onChoose}
          onRetryCutout={retryCutout}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.small },
});
