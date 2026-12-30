import type { Item, Occasion, SuggestionReason, TemperatureBand } from '@wardrobe/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { nameOf } from '../items/details';
import { swapped, withCard, type Card, type Today } from '../suggestions/cards';
import { spacing, useThemeColors } from '../theme';
import { useWearToday } from '../wearLogs/useWearToday';
import { Button } from './Button';
import { ItemPhoto } from './ItemPhoto';
import { SwapPicker } from './SwapPicker';
import { Body, ErrorMessage, Title } from './Text';

const describe = (reason: SuggestionReason) => {
  if (reason.code === 'not_worn') return t('reason.not_worn', { weeks: String(reason.weeks) });
  if (reason.code === 'suits_temperature')
    return t('reason.suits_temperature', { degrees: String(reason.feelsLike) });
  if (reason.code === 'suits_band')
    return t('reason.suits_band', { band: t(`band.${reason.band}`).toLowerCase() });
  return t(`reason.${reason.code}`);
};

const useAttempt = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const attempt = async (action: () => Promise<void>, failure: TranslationKey) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(
        failure === 'errorSave' && cause instanceof ConnectionError ? 'errorSaveOffline' : failure,
      );
    }
    setBusy(false);
  };

  return { busy, error, attempt };
};

interface SuggestionCardProps {
  number: number;
  card: Card;
  occasion: Occasion;
  band: TemperatureBand;
  feelsLike?: number;
  change: (changed: (today: Today) => Today) => void;
  skip: (card: Card) => Promise<void>;
  save: (card: Card) => Promise<void>;
}

export function SuggestionCard(props: SuggestionCardProps) {
  const { number, card, occasion, band, feelsLike, change, skip, save } = props;
  const colors = useThemeColors();
  const wear = useWearToday({
    source: 'suggestion',
    itemIds: card.items.map(({ id }) => id),
    occasion,
  });
  const { busy, error, attempt } = useAttempt();
  const [swapping, setSwapping] = useState<Item | null>(null);
  const working = busy || wear.busy;
  const locked = working || wear.logged !== null;
  const labelFor = (action: string) => t('forSuggestion', { action, number: String(number) });
  const failure = error ?? wear.error;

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
      {wear.logged ? (
        <>
          <Body accessibilityLiveRegion="polite">{t('loggedToday')}</Body>
          <Button
            variant="link"
            label={t('undo')}
            accessibilityLabel={labelFor(t('undo'))}
            disabled={working}
            onPress={() => void wear.undo(wear.logged!)}
          />
        </>
      ) : (
        <Button
          label={t('wearingThis')}
          accessibilityLabel={labelFor(t('wearingThis'))}
          disabled={working}
          onPress={() => void wear.log()}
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
        disabled={working || card.saved}
        onPress={() => void attempt(() => save(card), 'errorSave')}
      />
      {failure && <ErrorMessage message={t(failure)} />}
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
  piece: { width: 100 },
  photo: { width: 100, height: 100, borderRadius: 8 },
});
