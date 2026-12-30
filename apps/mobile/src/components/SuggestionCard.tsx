import type { Item, Occasion, SuggestionReason, TemperatureBand, WearLog } from '@wardrobe/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { swapped, withCard, type Card, type Today } from '../suggestions/cards';
import { spacing, useThemeColors } from '../theme';
import { today, utcOffsetMinutes } from '../wearLogs/days';
import { useWearLogChanges } from '../wearLogs/queries';
import { Button } from './Button';
import { ItemPhoto } from './ItemPhoto';
import { LoggedToday } from './LoggedToday';
import { SwapPicker } from './SwapPicker';
import { Body, ErrorMessage, Title } from './Text';
import { useAttempt } from './useAttempt';

const describe = (reason: SuggestionReason) => {
  if (reason.code === 'not_worn') return t('reason.not_worn', { weeks: String(reason.weeks) });
  if (reason.code === 'suits_temperature')
    return t('reason.suits_temperature', { degrees: String(reason.feelsLike) });
  if (reason.code === 'suits_band')
    return t('reason.suits_band', { band: t(`band.${reason.band}`).toLowerCase() });
  return t(`reason.${reason.code}`);
};

interface SuggestionCardProps {
  number: number;
  card: Card;
  occasion: Occasion;
  band: TemperatureBand;
  feelsLike?: number;
  log: WearLog | undefined;
  checkingLog: boolean;
  undo: (log: WearLog) => Promise<void>;
  change: (changed: (today: Today) => Today) => void;
  skip: (card: Card) => Promise<void>;
  save: (card: Card) => Promise<void>;
}

export function SuggestionCard(props: SuggestionCardProps) {
  const { number, card, occasion, band, feelsLike, change, skip, save } = props;
  const { log, checkingLog, undo } = props;
  const colors = useThemeColors();
  const { create } = useWearLogChanges();
  const { busy, error, attempt } = useAttempt();
  const [swapping, setSwapping] = useState<Item | null>(null);
  const locked = busy || log !== undefined;
  const labelFor = (action: string) => t('forSuggestion', { action, number: String(number) });

  const wear = () =>
    attempt(async () => {
      await create({
        source: 'suggestion',
        itemIds: card.items.map(({ id }) => id),
        occasion,
        wornOn: today(),
        utcOffsetMinutes: utcOffsetMinutes(),
      });
    }, 'errorSave');

  const swap = (chosen: Item) => {
    const reason: SuggestionReason =
      feelsLike === undefined
        ? { code: 'suits_band', band }
        : { code: 'suits_temperature', feelsLike: Math.round(feelsLike) };
    change((today) =>
      withCard(today, card.id, (current) => swapped(current, swapping!, chosen, reason)),
    );
    setSwapping(null);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Title>{t('suggestionTitle', { number: String(number) })}</Title>
      <View style={styles.pieces}>
        {card.items.map((item) => (
          <View key={item.id} style={styles.piece}>
            <View style={[styles.photo, { backgroundColor: colors.background }]}>
              <ItemPhoto item={item} label={nameOf(item)} />
            </View>
            <Button
              variant="link"
              label={t('swap')}
              accessibilityLabel={labelFor(t('swapPiece', { name: nameOf(item) }))}
              disabled={locked}
              onPress={() => setSwapping(item)}
            />
          </View>
        ))}
      </View>
      {card.reasons.map((reason) => (
        <Body key={reason.code}>{describe(reason)}</Body>
      ))}
      {log ? (
        <LoggedToday
          undoLabel={labelFor(t('undo'))}
          disabled={busy}
          onUndo={() => void attempt(() => undo(log), 'errorUndo')}
        />
      ) : (
        <Button
          label={t('wearingThis')}
          accessibilityLabel={labelFor(t('wearingThis'))}
          disabled={busy || checkingLog}
          onPress={() => void wear()}
        />
      )}
      <Button
        variant="link"
        label={t('skip')}
        accessibilityLabel={labelFor(t('skip'))}
        disabled={locked}
        onPress={() => void attempt(() => skip(card), 'errorSkip')}
      />
      {card.saved && <Body accessibilityLiveRegion="polite">{t('savedOutfit')}</Body>}
      <Button
        variant="link"
        label={t('saveOutfit')}
        accessibilityLabel={labelFor(t('saveOutfit'))}
        disabled={busy || card.saved}
        onPress={() => void attempt(() => save(card), 'errorSave')}
      />
      {error && <ErrorMessage message={t(error)} />}
      {swapping && (
        <SwapPicker
          piece={swapping}
          card={card}
          occasion={occasion}
          band={band}
          onPick={swap}
          onClose={() => setSwapping(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.small,
    padding: spacing.medium,
    marginHorizontal: spacing.medium,
    borderRadius: 8,
  },
  pieces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.small },
  piece: { minWidth: 100, alignItems: 'center' },
  photo: { width: 100, height: 100, borderRadius: 8 },
});
