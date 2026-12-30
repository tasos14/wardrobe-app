import { profileSchema, type Profile } from '@wardrobe/shared';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { useProfile, useSaveReminderTime } from '../profile/queries';
import { refreshReminders } from '../reminder/schedule';
import { useNotificationPermission } from '../reminder/useNotificationPermission';
import { spacing } from '../theme';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';
import { TextField } from './TextField';

const usualTime = '20:00';

function ReminderForm({ saved }: { saved: Profile['reminderTime'] }) {
  const save = useSaveReminderTime();
  const permission = useNotificationPermission();
  const [text, setText] = useState(saved ?? usualTime);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const blocked = permission.denied || (saved !== null && permission.granted === false);

  const attempt = async (action: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof ConnectionError ? 'errorSaveOffline' : 'errorSave');
    }
    setSaving(false);
  };

  const submit = () => {
    const time = profileSchema.shape.reminderTime.unwrap().safeParse(text.trim());
    if (!time.success) return setError('errorReminderTime');
    void attempt(async () => {
      if (saved === null && !(await permission.request())) return;
      await save(time.data);
      setText(time.data);
    });
  };

  const allow = () =>
    void attempt(async () => {
      if (await permission.request()) await refreshReminders();
    });

  return (
    <>
      <Body accessibilityLiveRegion="polite">
        {saved ? t('reminderOn', { time: saved }) : t('reminderOff')}
      </Body>
      <TextField
        label={t('reminderTimeLabel')}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(null);
        }}
        onSubmitEditing={submit}
        editable={!saving}
        maxLength={5}
        keyboardType="numbers-and-punctuation"
      />
      {error && <ErrorMessage message={t(error)} />}
      {blocked && (
        <>
          <ErrorMessage message={t('errorNotificationsDenied')} />
          {permission.canAskAgain ? (
            <Button
              variant="link"
              label={t('allowNotifications')}
              disabled={saving}
              onPress={allow}
            />
          ) : (
            <Button
              variant="link"
              label={t('openSettings')}
              onPress={() => void Linking.openSettings()}
            />
          )}
        </>
      )}
      <Button
        label={t(saved ? 'saveReminderTime' : 'turnOnReminder')}
        disabled={saving}
        onPress={submit}
      />
      {saved && (
        <Button
          variant="link"
          label={t('turnOffReminder')}
          disabled={saving}
          onPress={() => void attempt(() => save(null))}
        />
      )}
    </>
  );
}

export function ReminderSetting() {
  const { data } = useProfile();

  return data ? (
    <View style={styles.setting}>
      <ReminderForm saved={data.reminderTime} />
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  setting: { alignSelf: 'stretch', gap: spacing.small },
});
