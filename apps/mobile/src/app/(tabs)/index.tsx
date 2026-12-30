import { ScrollView, StyleSheet } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { WeatherPanel } from '../../components/WeatherPanel';
import { t } from '../../i18n';
import { useThemeColors } from '../../theme';

export default function TodayScreen() {
  const colors = useThemeColors();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <WeatherPanel />
      <EmptyState title={t('todayEmptyTitle')} description={t('todayEmptyDescription')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
});
