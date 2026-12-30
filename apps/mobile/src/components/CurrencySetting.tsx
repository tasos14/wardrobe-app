import { profileSchema } from '@wardrobe/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { useProfile, useSaveCurrency } from '../profile/queries';
import { spacing } from '../theme';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';
import { TextField } from './TextField';

function CurrencyForm({ saved }: { saved: string }) {
  const save = useSaveCurrency();
  const [text, setText] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const type = (value: string) => {
    setText(value);
    setDone(false);
    setError(null);
  };

  const submit = () => {
    const currency = profileSchema.shape.currency.safeParse(text.trim().toUpperCase());
    setDone(false);
    if (!currency.success) return setError('errorCurrency');
    setError(null);
    setSaving(true);
    void save(currency.data)
      .then(() => {
        setText(currency.data);
        setDone(true);
      })
      .catch((failure: unknown) =>
        setError(failure instanceof ConnectionError ? 'errorSaveOffline' : 'errorSave'),
      )
      .finally(() => setSaving(false));
  };

  return (
    <>
      <TextField
        label={t('currencyLabel')}
        value={text}
        onChangeText={type}
        onSubmitEditing={submit}
        editable={!saving}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Body>{t('currencyExplanation')}</Body>
      {error && <ErrorMessage message={t(error)} />}
      {done && <Body accessibilityLiveRegion="polite">{t('currencySaved')}</Body>}
      <Button label={t(saving ? 'saving' : 'saveCurrency')} disabled={saving} onPress={submit} />
    </>
  );
}

export function CurrencySetting() {
  const { data, isError, isFetching, refetch } = useProfile();

  return (
    <View style={styles.setting}>
      {data && <CurrencyForm saved={data.currency} />}
      {!data && isError && !isFetching && (
        <>
          <ErrorMessage message={t('errorLoadCurrency')} />
          <Button variant="link" label={t('retryCurrency')} onPress={() => void refetch()} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  setting: { alignSelf: 'stretch', gap: spacing.small },
});
