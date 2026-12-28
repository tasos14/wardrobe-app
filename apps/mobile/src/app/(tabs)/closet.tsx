import { EmptyState } from '../../components/EmptyState';
import { t } from '../../i18n';

export default function ClosetScreen() {
  return <EmptyState title={t('closetEmptyTitle')} description={t('closetEmptyDescription')} />;
}
