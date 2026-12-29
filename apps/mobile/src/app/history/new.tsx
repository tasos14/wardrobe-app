import { router } from 'expo-router';
import { WearLogForm, type WornDay } from '../../components/WearLogForm';
import { utcOffsetMinutes } from '../../wearLogs/days';
import { useWearLogChanges } from '../../wearLogs/queries';

export default function NewWearLogScreen() {
  const { create } = useWearLogChanges();
  const save = (day: WornDay) =>
    create({ source: 'manual', ...day, utcOffsetMinutes: utcOffsetMinutes() });

  return <WearLogForm save={save} onSaved={() => router.dismissTo('/history')} />;
}
