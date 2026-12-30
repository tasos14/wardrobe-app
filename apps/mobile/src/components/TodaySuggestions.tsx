import type { Category, Occasion } from '@wardrobe/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { useSuggestions } from '../suggestions/queries';
import { spacing } from '../theme';
import type { TodayConditions } from '../weather/useTodayConditions';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';
import { SavedNotice } from './SavedNotice';
import { SuggestionCard } from './SuggestionCard';
import { Body, Title } from './Text';

function MissingCategories({ missing, occasion }: { missing: Category[]; occasion: Occasion }) {
  const categories = missing.map((category) => t(`category.${category}`)).join(', ');

  return (
    <View style={styles.missing}>
      <Title>{t('missingTitle')}</Title>
      <Body>{t('missingDescription', { categories })}</Body>
      {missing.map((category) => (
        <Button
          key={category}
          label={t(`add.${category}`)}
          onPress={() => router.push({ pathname: '/add-item', params: { category, occasion } })}
        />
      ))}
    </View>
  );
}

interface TodaySuggestionsProps {
  conditions: TodayConditions;
  occasion: Occasion | undefined;
}

export function TodaySuggestions({ conditions, occasion }: TodaySuggestionsProps) {
  const { band, source, locate, waiting, weather } = conditions;
  const { query, change, skip, save } = useSuggestions({ occasion, band, source, locate });
  const { data, isError, isFetching } = query;
  const retry = () => void query.refetch();

  if (!band) {
    const description = waiting ? t('todayEmptyDescription') : t('todayNeedsBand');
    return <EmptyState title={t('todayEmptyTitle')} description={description} />;
  }
  if (!data || !occasion) {
    if (isError && !isFetching)
      return <ErrorState message={t('errorLoadSuggestions')} onRetry={retry} />;
    return <LoadingState />;
  }

  return (
    <>
      {isError && !isFetching && <SavedNotice message="showingSavedSuggestions" onRetry={retry} />}
      {data.cards.map((card, index) => (
        <SuggestionCard
          key={card.id}
          number={index + 1}
          card={card}
          occasion={occasion}
          band={data.band}
          feelsLike={weather.data?.feelsLike}
          change={change}
          skip={skip}
          save={save}
        />
      ))}
      {data.cards.length === 0 &&
        (data.missing.length > 0 ? (
          <MissingCategories missing={data.missing} occasion={occasion} />
        ) : (
          <EmptyState
            title={t('todayEmptyTitle')}
            description={t('todaySeenAll')}
            action={{ label: t('retry'), onPress: retry }}
          />
        ))}
    </>
  );
}

const styles = StyleSheet.create({
  missing: { gap: spacing.small, padding: spacing.medium },
});
