import { occasionSchema, type Occasion } from '@wardrobe/shared';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { TodaySuggestions } from '../../components/TodaySuggestions';
import { WeatherPanel } from '../../components/WeatherPanel';
import { t } from '../../i18n';
import { useLastOccasion } from '../../suggestions/lastOccasion';
import { spacing, useThemeColors } from '../../theme';
import { useTodayConditions } from '../../weather/useTodayConditions';

export default function TodayScreen() {
  const colors = useThemeColors();
  const conditions = useTodayConditions();
  const { occasion, choose } = useLastOccasion();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <WeatherPanel conditions={conditions} />
      <View style={styles.occasions}>
        <ChoiceGroup<Occasion>
          label={t('occasionLabel')}
          values={occasionSchema.options}
          selected={occasion ? [occasion] : []}
          nameOf={(value) => t(`occasion.${value}`)}
          onPress={choose}
        />
      </View>
      <TodaySuggestions conditions={conditions} occasion={occasion} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: spacing.medium, paddingBottom: spacing.medium },
  occasions: { paddingHorizontal: spacing.medium },
});
