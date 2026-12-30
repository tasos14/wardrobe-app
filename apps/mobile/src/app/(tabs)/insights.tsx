import { unusedAfterDays, type Insights, type Item } from '@wardrobe/shared';
import { router } from 'expo-router';
import { SectionList, StyleSheet, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { InsightRow } from '../../components/InsightRow';
import { LoadingState } from '../../components/LoadingState';
import { Body, ErrorMessage, Title } from '../../components/Text';
import { t } from '../../i18n';
import { useInsights } from '../../insights/queries';
import { money } from '../../profile/money';
import { useProfile } from '../../profile/queries';
import { spacing, useThemeColors } from '../../theme';

interface Row {
  item: Item;
  detail: string;
}

interface Section {
  title: string;
  empty: string;
  notes: string[];
  data: Row[];
}

const openItem = (id: string) => router.push({ pathname: '/items/[id]', params: { id } });

const timesWorn = (item: Item) => ({
  item,
  detail: t('timesWornCount', { count: String(item.timesWorn) }),
});

const lastWorn = (item: Item) => ({
  item,
  detail: item.lastWorn ? t('lastWornOn', { date: item.lastWorn }) : t('neverWornYet'),
});

const costNotes = ({ withoutPrice, withoutWears }: Insights['leftOut']) => [
  t('costPerWearExplanation'),
  ...(withoutPrice > 0 ? [t('leftOutWithoutPrice', { count: String(withoutPrice) })] : []),
  ...(withoutWears > 0 ? [t('leftOutWithoutWears', { count: String(withoutWears) })] : []),
];

const sectionsOf = (insights: Insights, currency: string | undefined): Section[] => {
  const days = String(unusedAfterDays);
  return [
    {
      title: t('mostWorn'),
      empty: t('noWornItems'),
      notes: [],
      data: insights.mostWorn.map(timesWorn),
    },
    {
      title: t('leastWorn'),
      empty: '',
      notes: [],
      data: insights.leastWorn.map(timesWorn),
    },
    {
      title: t('unusedItems', { days }),
      empty: t('noUnusedItems', { days }),
      notes: [],
      data: insights.unused.map(lastWorn),
    },
    {
      title: t('costPerWear'),
      empty: t('noCostPerWear'),
      notes: costNotes(insights.leftOut),
      data: insights.costPerWear.map(({ item, cost }) => ({
        item,
        detail: t('costEachWear', { cost: money(cost, currency) }),
      })),
    },
  ];
};

function Figures({ insights, stale }: { insights: Insights; stale: boolean }) {
  const colors = useThemeColors();
  const currency = useProfile().data?.currency;

  return (
    <SectionList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      sections={sectionsOf(insights, currency)}
      keyExtractor={({ item }) => item.id}
      stickySectionHeadersEnabled={false}
      initialNumToRender={20}
      ListHeaderComponent={stale ? <ErrorMessage message={t('showingSavedInsights')} /> : undefined}
      renderSectionHeader={({ section }) => (
        <View style={styles.header}>
          <Title>{section.title}</Title>
          {section.notes.map((note) => (
            <Body key={note}>{note}</Body>
          ))}
          {section.data.length === 0 && <Body>{section.empty}</Body>}
        </View>
      )}
      renderItem={({ item: { item, detail } }) => (
        <InsightRow item={item} detail={detail} onPress={openItem} />
      )}
    />
  );
}

export default function InsightsScreen() {
  const { data, isError, isFetching, refetch } = useInsights();

  if (data) {
    if (data.leastWorn.length === 0) {
      return (
        <EmptyState title={t('insightsEmptyTitle')} description={t('insightsEmptyDescription')} />
      );
    }
    return <Figures insights={data} stale={isError} />;
  }
  if (isError && !isFetching)
    return <ErrorState message={t('errorLoadInsights')} onRetry={() => void refetch()} />;
  return <LoadingState />;
}

const styles = StyleSheet.create({
  content: { gap: spacing.small, padding: spacing.medium },
  header: { gap: spacing.small, paddingTop: spacing.medium },
});
