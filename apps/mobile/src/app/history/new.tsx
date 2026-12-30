import { calendarDateSchema } from '@wardrobe/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { WearLogForm, type WornDay } from '../../components/WearLogForm';
import { today, utcOffsetMinutes } from '../../wearLogs/days';
import { useWearLogChanges } from '../../wearLogs/queries';

const askedDay = (date: unknown) => {
  const asked = calendarDateSchema.safeParse(date);
  return asked.success && asked.data <= today() ? asked.data : undefined;
};

export default function NewWearLogScreen() {
  const { date } = useLocalSearchParams();
  const { create } = useWearLogChanges();
  const save = (day: WornDay) =>
    create({ source: 'manual', ...day, utcOffsetMinutes: utcOffsetMinutes() });

  return (
    <WearLogForm
      initialDate={askedDay(date)}
      save={save}
      onSaved={() => router.dismissTo('/history')}
    />
  );
}
