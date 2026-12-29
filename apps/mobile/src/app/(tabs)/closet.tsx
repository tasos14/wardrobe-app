import { router } from 'expo-router';
import { EmptyState } from '../../components/EmptyState';
import { t } from '../../i18n';

export default function ClosetScreen() {
  return (
    <EmptyState
      title={t('closetEmptyTitle')}
      description={t('closetEmptyDescription')}
      action={{ label: t('addPhoto'), onPress: () => router.push('/add-photo') }}
    />
  );
}
