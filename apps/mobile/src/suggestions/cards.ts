import {
  suitsBand,
  suitsOccasion,
  type Category,
  type Item,
  type Occasion,
  type Suggestion,
  type SuggestionList,
  type TemperatureBand,
} from '@wardrobe/shared';

export interface Card extends Suggestion {
  id: string;
  saved: boolean;
}

export interface Today {
  band: TemperatureBand;
  cards: Card[];
  missing: Category[];
}

export const combinationOf = (items: Item[]) =>
  items
    .filter(({ category }) => category !== 'accessory')
    .map(({ id }) => id)
    .sort()
    .join();

const toCard = (suggestion: Suggestion): Card => ({
  ...suggestion,
  id: combinationOf(suggestion.items),
  saved: suggestion.reasons.some(({ code }) => code === 'saved_outfit'),
});

export const toToday = ({ band, suggestions, missing }: SuggestionList): Today => ({
  band,
  missing,
  cards: suggestions.map(toCard),
});

const anchorOf = ({ items }: Card) =>
  items.find(({ category }) => category === 'top' || category === 'one_piece')?.id;

export const onScreen = ({ cards }: Today) =>
  cards.flatMap(({ id, items }) => [id.split(','), items.map((item) => item.id)]);

export const withoutSkipped = (today: Today, skipped: Card, fresh: Today | null): Today => {
  const taken = new Set([
    ...today.cards.flatMap(({ id, items }) => [id, combinationOf(items)]),
    skipped.id,
  ]);
  const others = fresh?.cards.filter((card) => !taken.has(card.id)) ?? [];
  const anchors = new Set(today.cards.filter(({ id }) => id !== skipped.id).map(anchorOf));
  const replacement = others.find((card) => !anchors.has(anchorOf(card))) ?? others[0];
  const cards = today.cards.flatMap((card) => {
    if (card.id !== skipped.id) return [card];
    return replacement ? [replacement] : [];
  });
  return { band: today.band, cards, missing: fresh?.missing ?? [] };
};

export const withCard = (today: Today, id: string, change: (card: Card) => Card): Today => ({
  ...today,
  cards: today.cards.map((card) => (card.id === id ? change(card) : card)),
});

export const swapped = (
  card: Card,
  out: Item,
  chosen: Item,
  reason: Suggestion['reasons'][number],
): Card => ({
  ...card,
  items: card.items.map((item) => (item.id === out.id ? chosen : item)),
  reasons: [reason],
  saved: false,
});

export const canReplace = (
  candidate: Item,
  card: Card,
  occasion: Occasion,
  band: TemperatureBand,
) =>
  !candidate.deletedAt &&
  card.items.every(({ id }) => id !== candidate.id) &&
  suitsOccasion(candidate, occasion) &&
  suitsBand(candidate, band) &&
  !(band === 'cold' && candidate.category === 'outer' && candidate.warmth === 'light');
