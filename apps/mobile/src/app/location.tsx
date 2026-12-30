import { roundCoordinate, type CityMatch, type Profile } from '@wardrobe/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { ConnectionError } from '../api';
import { Button } from '../components/Button';
import { DeviceLocationPrompt } from '../components/DeviceLocationPrompt';
import { Body, ErrorMessage } from '../components/Text';
import { TextField } from '../components/TextField';
import { t, type TranslationKey } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { useProfile } from '../profile/queries';
import { useCitySearch, useSaveLocation } from '../weather/queries';

const shortestSearch = 2;
const longestName = 100;

const fullName = ({ name, region, country }: CityMatch) =>
  [...new Set([name, region, country].filter(Boolean))].join(', ');

const currentChoice = (profile: Profile) => {
  if (profile.locationMode === 'device') return t('usingDeviceLocation');
  if (profile.locationMode === 'city' && profile.city) {
    return t('usingCity', { city: profile.city.name });
  }
  return t('noLocationChosen');
};

function CityResults({ term }: { term: string }) {
  const search = useCitySearch(term);
  const save = useSaveLocation();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<TranslationKey | null>(null);

  const choose = (city: CityMatch) => {
    setSaving(true);
    setSaveError(null);
    void save({
      locationMode: 'city',
      city: {
        name: fullName(city).slice(0, longestName),
        lat: roundCoordinate(city.lat),
        lon: roundCoordinate(city.lon),
      },
    })
      .then(() => router.back())
      .catch((error: unknown) => {
        setSaveError(error instanceof ConnectionError ? 'errorSaveOffline' : 'errorSave');
        setSaving(false);
      });
  };

  if (search.isFetching) return <Body>{t('searchingCities')}</Body>;
  if (search.isError) return <ErrorMessage message={t('errorCitySearch')} />;
  if (search.data?.cities.length === 0) return <Body>{t('noCities')}</Body>;

  return (
    <>
      {saveError && <ErrorMessage message={t(saveError)} />}
      {search.data?.cities.map((city) => (
        <Button
          key={`${city.lat},${city.lon}`}
          variant="link"
          label={fullName(city)}
          disabled={saving}
          onPress={() => choose(city)}
        />
      ))}
    </>
  );
}

function CitySearch() {
  const [text, setText] = useState('');
  const [term, setTerm] = useState<string | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const search = useCitySearch(term);

  const submit = () => {
    const wanted = text.trim();
    const short = wanted.length < shortestSearch;
    setTooShort(short);
    setTerm(short ? null : wanted);
    if (wanted === term && search.isError) void search.refetch();
  };

  return (
    <>
      <TextField
        label={t('cityLabel')}
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        returnKeyType="search"
        maxLength={longestName}
      />
      <Button label={t('search')} onPress={submit} />
      {tooShort && <ErrorMessage message={t('errorCityTooShort')} />}
      {term && <CityResults term={term} />}
    </>
  );
}

export default function LocationScreen() {
  const colors = useThemeColors();
  const profile = useProfile();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {profile.data && <Body>{currentChoice(profile.data)}</Body>}
      <DeviceLocationPrompt onSaved={() => router.back()} />
      <CitySearch />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.medium, padding: spacing.large },
});
