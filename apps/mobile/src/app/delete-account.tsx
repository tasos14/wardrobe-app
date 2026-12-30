import { deletionConfirmation } from '@wardrobe/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { deleteAccount } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { useAccessToken } from '../auth/useAccessToken';
import { Button } from '../components/Button';
import { Body, ErrorMessage } from '../components/Text';
import { TextField } from '../components/TextField';
import { useAttempt } from '../components/useAttempt';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';

export default function DeleteAccountScreen() {
  const { auth } = useAuth();
  const accessToken = useAccessToken();
  const colors = useThemeColors();
  const { busy, error, attempt } = useAttempt();
  const [typed, setTyped] = useState('');
  const confirmed = typed.trim() === deletionConfirmation;

  const submit = () =>
    void attempt(async () => {
      await deleteAccount(await accessToken());
      await auth.signOut({ scope: 'local' });
    }, 'errorDeleteAccount');

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Body>{t('deleteAccountWarning')}</Body>
      <TextField
        label={t('deleteConfirmationLabel', { word: deletionConfirmation })}
        value={typed}
        onChangeText={setTyped}
        editable={!busy}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {error && <ErrorMessage message={t(error)} />}
      <Button
        label={t(busy ? 'deletingAccount' : 'deleteAccountConfirm')}
        disabled={busy || !confirmed}
        onPress={submit}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: spacing.medium, padding: spacing.large },
});
