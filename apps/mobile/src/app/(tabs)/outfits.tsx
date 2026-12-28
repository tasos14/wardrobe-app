import { EmptyState } from '../../components/EmptyState';
import { t } from '../../i18n';

export default function OutfitsScreen() {
  return <EmptyState title={t('outfitsEmptyTitle')} description={t('outfitsEmptyDescription')} />;
}
