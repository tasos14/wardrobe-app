import type { WearLog } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingState } from '../../../components/LoadingState';
import { WearLogForm, type WornDay } from '../../../components/WearLogForm';
import { t } from '../../../i18n';
import { utcOffsetMinutes } from '../../../wearLogs/days';
import { useWearLogChanges, useWearLogs } from '../../../wearLogs/queries';

function Editor({ wearLog }: { wearLog: WearLog }) {
  const { update } = useWearLogChanges();
  const save = ({ wornOn, itemIds }: WornDay) =>
    update(wearLog.id, {
      itemIds,
      ...(wornOn !== wearLog.wornOn && { wornOn, utcOffsetMinutes: utcOffsetMinutes() }),
    });

  return (
    <WearLogForm
      initialDate={wearLog.wornOn}
      initialPieces={wearLog.items}
      save={save}
      onSaved={() => router.dismissTo('/history')}
    />
  );
}

export default function EditWearLogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError, isFetching, refetch } = useWearLogs();
  const wearLog = data?.pages.flatMap((page) => page.wearLogs).find((found) => found.id === id);

  if (wearLog) return <Editor wearLog={wearLog} />;
  if (isFetching) return <LoadingState />;
  if (isError) return <ErrorState message={t('errorLoadHistory')} onRetry={() => void refetch()} />;
  return <ErrorState message={t('entryGone')} />;
}
