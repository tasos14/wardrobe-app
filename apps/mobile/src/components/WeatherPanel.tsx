import { temperatureBandSchema, type Weather } from '@wardrobe/shared';
import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { LocationDenied } from '../weather/deviceLocation';
import { useProfile } from '../profile/queries';
import { useChosenBand, useTodayWeather } from '../weather/queries';
import { Button } from './Button';
import { ChoiceGroup } from './ChoiceGroup';
import { DeviceLocationPrompt } from './DeviceLocationPrompt';
import { Body, Title } from './Text';

const attributionUrl = 'https://open-meteo.com/';

function Reading({ weather, earlier }: { weather: Weather; earlier: boolean }) {
  const { temperature, feelsLike, rainChance, band } = weather;

  return (
    <>
      <Title>{t('feelsLike', { degrees: String(feelsLike), band: t(`band.${band}`) })}</Title>
      <Body>
        {t('temperatureAndRain', { degrees: String(temperature), chance: String(rainChance) })}
      </Body>
      {earlier && <Body accessibilityLiveRegion="polite">{t('showingEarlierWeather')}</Body>}
      <Button
        variant="link"
        label={t('weatherAttribution')}
        onPress={() => void Linking.openURL(attributionUrl)}
      />
    </>
  );
}

function BandQuestion() {
  const { band, choose } = useChosenBand();

  return (
    <ChoiceGroup
      label={t('bandQuestion')}
      values={temperatureBandSchema.options}
      selected={band ? [band] : []}
      nameOf={(value) => t(`band.${value}`)}
      onPress={choose}
    />
  );
}

export function WeatherPanel() {
  const colors = useThemeColors();
  const profile = useProfile();
  const weather = useTodayWeather(profile.data);
  const mode = profile.data?.locationMode;
  const hasPlace = mode === 'device' || (mode === 'city' && profile.data?.city);
  const waiting = profile.isPending || (hasPlace && weather.isPending);
  const needsPermission = mode === 'none' || weather.error instanceof LocationDenied;

  return (
    <View style={[styles.panel, { backgroundColor: colors.surface }]}>
      {weather.data ? (
        <Reading weather={weather.data} earlier={weather.isError} />
      ) : waiting ? (
        <Body>{t('checkingWeather')}</Body>
      ) : (
        <BandQuestion />
      )}
      {needsPermission && <DeviceLocationPrompt />}
      {(weather.isError || profile.isError) && (
        <Button
          variant="link"
          label={t('refreshWeather')}
          onPress={() => void (hasPlace ? weather.refetch() : profile.refetch())}
        />
      )}
      {profile.data && (
        <Button
          variant="link"
          label={t(hasPlace && mode === 'city' ? 'changeCity' : 'chooseCity')}
          onPress={() => router.push('/location')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.small, padding: spacing.medium, margin: spacing.medium, borderRadius: 8 },
});
