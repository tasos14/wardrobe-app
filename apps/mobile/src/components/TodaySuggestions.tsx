import type { Category, Occasion, WearLog } from '@wardrobe/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { combinationOf } from '../suggestions/cards';
import { useSuggestions } from '../suggestions/queries';
import { spacing } from '../theme';
import { today } from '../wearLogs/days';
import { useTodaysSuggestionLogs, useWearLogChanges } from '../wearLogs/queries';
import { useCurrentDay } from '../wearLogs/useDayCheck';
import type { TodayConditions } from '../weather/useTodayConditions';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';
import { LoggedOutfit } from './LoggedOutfit';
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

interface SuggestionsProps extends TodaySuggestionsProps {
  logs: WearLog[];
  checkingLogs: boolean;
  undo: (log: WearLog) => Promise<void>;
}

function Suggestions(props: SuggestionsProps) {
  const { conditions, occasion, logs, checkingLogs, undo } = props;
  const { band, source, locate, waiting, weather } = conditions;
  const { query, change, skip, save } = useSuggestions({ occasion, band, source, locate });
  const { data, isError, isFetching } = query;
  const retry = () => void query.refetch();
  const shown = new Set(data?.cards.map(({ items }) => combinationOf(items)));
  const elsewhere = logs.filter(({ items }) => !shown.has(combinationOf(items)));
  const logged = elsewhere.map((log, index) => (
    <LoggedOutfit key={log.id} number={index + 1} log={log} undo={undo} />
  ));

  if (!band) {
    const description = waiting ? t('todayEmptyDescription') : t('todayNeedsBand');
    return (
      <>
        {logged}
        <EmptyState title={t('todayEmptyTitle')} description={description} />
      </>
    );
  }
  if (!data || !occasion) {
    return (
      <>
        {logged}
        {isError && !isFetching ? (
          <ErrorState message={t('errorLoadSuggestions')} onRetry={retry} />
        ) : (
          <LoadingState />
        )}
      </>
    );
  }

  return (
    <>
      {isError && !isFetching && <SavedNotice message="showingSavedSuggestions" onRetry={retry} />}
      {logged}
      {data.cards.map((card, index) => (
        <SuggestionCard
          key={card.id}
          number={index + 1}
          card={card}
          occasion={occasion}
          band={data.band}
          feelsLike={weather.data?.feelsLike}
          log={logs.find(({ items }) => combinationOf(items) === combinationOf(card.items))}
          checkingLog={checkingLogs}
          undo={undo}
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

export function TodaySuggestions({ conditions, occasion }: TodaySuggestionsProps) {
  const { day, refresh } = useCurrentDay();
  const logs = useTodaysSuggestionLogs(day);
  const { remove } = useWearLogChanges();

  const undo = async ({ id, wornOn }: WearLog) => {
    if (wornOn !== today()) return refresh();
    await remove(id);
  };

  return (
    <Suggestions
      conditions={conditions}
      occasion={occasion}
      logs={logs.data ?? []}
      checkingLogs={logs.isLoading}
      undo={undo}
    />
  );
}

const styles = StyleSheet.create({
  missing: { gap: spacing.small, padding: spacing.medium },
});
