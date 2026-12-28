import { EmptyState } from '../../components/EmptyState';
import { t } from '../../i18n';

export default function InsightsScreen() {
  return <EmptyState title={t('insightsEmptyTitle')} description={t('insightsEmptyDescription')} />;
}
