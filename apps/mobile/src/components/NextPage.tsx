import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { t, type TranslationKey } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { Button } from './Button';
import { ErrorMessage } from './Text';

interface NextPageProps {
  query: UseInfiniteQueryResult;
  failure: TranslationKey;
}

export function NextPage({ query, failure }: NextPageProps) {
  const colors = useThemeColors();

  if (query.isFetchingNextPage)
    return <ActivityIndicator accessibilityLabel={t('loading')} color={colors.primary} />;
  if (!query.isFetchNextPageError) return null;
  return (
    <View style={styles.notice}>
      <ErrorMessage message={t(failure)} />
      <Button variant="link" label={t('retry')} onPress={() => void query.fetchNextPage()} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignItems: 'center', padding: spacing.small },
});
