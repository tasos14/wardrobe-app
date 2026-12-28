import { EmptyState } from '../../components/EmptyState';
import { t } from '../../i18n';

export default function TodayScreen() {
  return <EmptyState title={t('todayEmptyTitle')} description={t('todayEmptyDescription')} />;
}
