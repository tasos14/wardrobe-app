import { emailSchema, signInCodeLength, signInCodeSchema } from '@wardrobe/shared';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { checkCode, sendCode } from '../auth/signInCodes';
import { Button } from '../components/Button';
import { Body, ErrorMessage, Title } from '../components/Text';
import { TextField } from '../components/TextField';
import { t, type TranslationKey } from '../i18n';
import { spacing, useThemeColors } from '../theme';

interface SentCode {
  email: string;
  sentAt: number;
}

const useRequest = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const run = async (request: () => Promise<TranslationKey | null>) => {
    setBusy(true);
    setError(null);
    const failure = await request();
    setError(failure);
    setBusy(false);
    return !failure;
  };

  return { busy, error, setError, run };
};

function EmailStep({
  email,
  onChangeEmail,
  onSent,
}: {
  email: string;
  onChangeEmail: (email: string) => void;
  onSent: (sent: SentCode) => void;
}) {
  const { auth } = useAuth();
  const { busy, error, setError, run } = useRequest();

  const submit = async () => {
    const address = emailSchema.safeParse(email.trim());
    if (!address.success) return setError('errorInvalidEmail');
    const sentAt = Date.now();
    if (await run(() => sendCode(auth, address.data))) onSent({ email: address.data, sentAt });
  };

  return (
    <>
      <Title>{t('signInTitle')}</Title>
      <Body>{t('signInDescription')}</Body>
      <TextField
        label={t('emailLabel')}
        value={email}
        onChangeText={onChangeEmail}
        onSubmitEditing={() => void submit()}
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        keyboardType="email-address"
      />
      {error && <ErrorMessage message={t(error)} />}
      <Button
        label={t(busy ? 'sendingCode' : 'sendCode')}
        disabled={busy}
        onPress={() => void submit()}
      />
    </>
  );
}

function CodeStep({
  sent,
  onResent,
  onBack,
}: {
  sent: SentCode;
  onResent: (sent: SentCode) => void;
  onBack: () => void;
}) {
  const { auth } = useAuth();
  const { busy, error, setError, run } = useRequest();
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const { email } = sent;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  const submit = async () => {
    setResent(false);
    if (!signInCodeSchema.safeParse(code).success) return setError('errorIncompleteCode');
    await run(() => checkCode(auth, sent, code));
  };

  const resend = async () => {
    setResent(false);
    const sentAt = Date.now();
    if (!(await run(() => sendCode(auth, email)))) return;
    setCode('');
    setResent(true);
    onResent({ email, sentAt });
  };

  return (
    <>
      <Title>{t('signInTitle')}</Title>
      <Body accessibilityLiveRegion="polite">
        {t(resent ? 'codeResent' : 'codeSent', { email })}
      </Body>
      <TextField
        label={t('codeLabel')}
        value={code}
        onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
        onSubmitEditing={() => void submit()}
        autoComplete="one-time-code"
        keyboardType="number-pad"
        maxLength={signInCodeLength}
      />
      {error && <ErrorMessage message={t(error)} />}
      <Button
        label={t(busy ? 'checkingCode' : 'signIn')}
        disabled={busy}
        onPress={() => void submit()}
      />
      <Button
        variant="link"
        label={t('resendCode')}
        disabled={busy}
        onPress={() => void resend()}
      />
      <Button variant="link" label={t('changeEmail')} disabled={busy} onPress={onBack} />
    </>
  );
}

export default function SignInScreen() {
  const colors = useThemeColors();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<SentCode | null>(null);
  const [back] = useState(() => () => setSent(null));

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {sent ? (
            <CodeStep sent={sent} onResent={setSent} onBack={back} />
          ) : (
            <EmailStep email={email} onChangeEmail={setEmail} onSent={setSent} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.medium, padding: spacing.large },
});
