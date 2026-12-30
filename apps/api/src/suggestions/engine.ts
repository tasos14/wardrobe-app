import {
  outfitProblems,
  type Category,
  type Color,
  type Occasion,
  type SuggestionReason,
  type TemperatureBand,
  type Warmth,
} from '@wardrobe/shared';

export interface Piece {
  id: string;
  category: Category;
  color: Color;
  warmth: Warmth;
  occasions: Occasion[];
  lastWorn: string | null;
}

export interface PastFeedback {
  itemIds: string[];
  action: 'worn' | 'saved' | 'skipped';
  date: string;
}

export interface EngineInput {
  items: Piece[];
  savedOutfits: string[][];
  feedback: PastFeedback[];
  occasion: Occasion;
  band: TemperatureBand;
  feelsLike?: number;
  date: string;
  seed: number;
}

export interface EngineResult {
  suggestions: { itemIds: string[]; score: number; reasons: SuggestionReason[] }[];
  missing: Category[];
}

export const slotLimits = { top: 20, bottom: 20, one_piece: 20, shoes: 10, outer: 8 } as const;

const suggestionCount = 3;
const millisecondsPerDay = 24 * 60 * 60 * 1000;
const restedAfterDays = 30;
const mostRecencyPoints = 40;
const mostColourPoints = 30;
const savedOutfitPoints = 10;
const feedbackPoints = { worn: 10, saved: 10, skipped: -10 };
const mostFeedbackPoints = 20;
const feedbackDays = 60;
const restedWeeksAfterDays = 14;
const neutrals = new Set<Color>(['black', 'white', 'grey', 'beige', 'brown', 'navy']);

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / millisecondsPerDay);

const mix = (value: number) => {
  let mixed = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return (mixed ^ (mixed >>> 16)) >>> 0;
};

const hash = (text: string) => {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 0x01000193);
  }
  return mix(value);
};

type Hashes = (piece: Piece) => number;

const seededHashes = ({ items, seed, date }: EngineInput): Hashes => {
  const hashes = new Map(items.map(({ id }) => [id, hash(`${seed}:${date}:${id}`)]));
  return ({ id }) => hashes.get(id)!;
};

const signatureOf = (pieces: Piece[], hashOf: Hashes) => {
  let sum = 0;
  for (const piece of pieces) {
    if (piece.category !== 'accessory') sum = (sum + hashOf(piece)) | 0;
  }
  return sum;
};

const combinationKey = (pieces: Piece[]) =>
  pieces
    .filter(({ category }) => category !== 'accessory')
    .map(({ id }) => id)
    .sort()
    .join();

const suitsOccasion = (piece: Piece, occasion: Occasion) =>
  piece.category === 'accessory' || piece.occasions.includes(occasion);

const suitsBand = ({ category, warmth }: Piece, band: TemperatureBand) => {
  if (band === 'hot') return warmth !== 'warm' && category !== 'outer';
  if (band === 'mild' || warmth !== 'light') return true;
  return category !== 'bottom' && category !== 'one_piece';
};

const isWarmLayer = ({ category, warmth }: Piece) => category === 'outer' && warmth !== 'light';

type Rest = (piece: Piece) => number;

const restSince = (items: Piece[], date: string): Rest => {
  const days = new Map(
    items.map(({ id, lastWorn }) => [
      id,
      lastWorn === null ? Infinity : Math.max(0, daysBetween(lastWorn, date)),
    ]),
  );
  return ({ id }) => days.get(id)!;
};

const recencyPoints = (days: number) => {
  const share = (days - 1) / (restedAfterDays - 1);
  return mostRecencyPoints * Math.min(1, Math.max(0, share));
};

const recencyScore = (pieces: Piece[], rest: Rest) =>
  pieces.reduce((sum, piece) => sum + recencyPoints(rest(piece)), 0) / pieces.length;

const colourScore = (pieces: Piece[]) => {
  const accents: Color[] = [];
  for (const { color } of pieces) {
    if (!neutrals.has(color) && !accents.includes(color)) accents.push(color);
  }
  if (accents.length <= 1) return mostColourPoints;
  return accents.length === 2 ? mostColourPoints / 2 : 0;
};

const slotsFor = (pieces: Piece[], rest: Rest, hashOf: Hashes) => {
  const rested = (piece: Piece) => Math.min(rest(piece), restedAfterDays);
  const longestUnworn = pieces.toSorted(
    (one, other) =>
      rested(other) - rested(one) || hashOf(one) - hashOf(other) || one.id.localeCompare(other.id),
  );
  return (category: keyof typeof slotLimits) =>
    longestUnworn.filter((piece) => piece.category === category).slice(0, slotLimits[category]);
};

const layersFor = (band: TemperatureBand, outers: Piece[]): Piece[][] => {
  const layered = outers.map((outer) => [outer]);
  if (band === 'hot') return [[]];
  if (band === 'mild') return [[], ...layered];
  const warm = layered.filter(([outer]) => isWarmLayer(outer!));
  return warm.length > 0 ? warm : [[]];
};

const generated = (eligible: Piece[], band: TemperatureBand, rest: Rest, hashOf: Hashes) => {
  const slot = slotsFor(
    eligible.filter((piece) => band !== 'cold' || piece.category !== 'outer' || isWarmLayer(piece)),
    rest,
    hashOf,
  );
  const bottoms = slot('bottom');
  const bodies = [
    ...slot('top').flatMap((top) => bottoms.map((bottom) => [top, bottom])),
    ...slot('one_piece').map((onePiece) => [onePiece]),
  ];
  const layers = layersFor(band, slot('outer'));
  return bodies.flatMap((body) =>
    slot('shoes').flatMap((shoes) => layers.map((layer) => [...body, shoes, ...layer])),
  );
};

const savedCombinations = (eligible: Piece[], { savedOutfits, band }: EngineInput) => {
  const byId = new Map(eligible.map((piece) => [piece.id, piece]));
  const needsWarmLayer = band === 'cold' && eligible.some(isWarmLayer);
  const wearable = savedOutfits.flatMap((itemIds) => {
    const pieces = itemIds.flatMap((id) => byId.get(id) ?? []);
    const passes =
      pieces.length === itemIds.length &&
      outfitProblems(pieces).length === 0 &&
      (!needsWarmLayer || pieces.some(isWarmLayer));
    return passes ? [pieces] : [];
  });
  return new Map(
    wearable
      .sort((one, other) => one.length - other.length)
      .map((pieces) => [combinationKey(pieces), pieces]),
  );
};

const recentFeedback = (input: EngineInput, hashOf: Hashes) => {
  const byId = new Map(input.items.map((piece) => [piece.id, piece]));
  const points = new Map<string, number>();
  const skippedToday = new Set<string>();
  const signatures = new Set<number>();
  for (const { itemIds, action, date } of input.feedback) {
    if (daysBetween(date, input.date) >= feedbackDays) continue;
    const pieces = itemIds.flatMap((id) => byId.get(id) ?? []);
    if (pieces.length !== itemIds.length) continue;
    const key = combinationKey(pieces);
    signatures.add(signatureOf(pieces, hashOf));
    points.set(key, (points.get(key) ?? 0) + feedbackPoints[action]);
    if (action === 'skipped' && date === input.date) skippedToday.add(key);
  }
  return { points, skippedToday, signatures };
};

interface Candidate {
  pieces: Piece[];
  score: number;
  tie: number;
  isSaved: boolean;
}

const bestFirst = (one: Candidate, other: Candidate) =>
  other.score - one.score || one.tie - other.tie;

const anchorOf = ({ pieces }: Candidate) =>
  pieces.find(({ category }) => category === 'top' || category === 'one_piece')!.id;

const keepBestOfAnchor = (best: Map<string, Candidate[]>, candidate: Candidate) => {
  const anchor = anchorOf(candidate);
  const kept = best.get(anchor) ?? [];
  best.set(anchor, kept);
  if (kept.length === suggestionCount && bestFirst(candidate, kept.at(-1)!) >= 0) return;
  kept.push(candidate);
  kept.sort(bestFirst);
  if (kept.length > suggestionCount) kept.pop();
};

const ranked = (eligible: Piece[], input: EngineInput, rest: Rest) => {
  const hashOf = seededHashes(input);
  const { points, skippedToday, signatures } = recentFeedback(input, hashOf);
  const saved = savedCombinations(eligible, input);
  for (const pieces of saved.values()) signatures.add(signatureOf(pieces, hashOf));
  const best = new Map<string, Candidate[]>();

  const consider = (pieces: Piece[], isSaved: boolean) => {
    const signature = signatureOf(pieces, hashOf);
    const key = signatures.has(signature) ? combinationKey(pieces) : undefined;
    if (key !== undefined && (skippedToday.has(key) || (!isSaved && saved.has(key)))) return;
    const feedback = key === undefined ? 0 : (points.get(key) ?? 0);
    const score =
      recencyScore(pieces, rest) +
      colourScore(pieces) +
      Math.max(-mostFeedbackPoints, Math.min(mostFeedbackPoints, feedback)) +
      (isSaved ? savedOutfitPoints : 0);
    keepBestOfAnchor(best, { pieces, score, isSaved, tie: mix(signature) });
  };

  for (const pieces of generated(eligible, input.band, rest, hashOf)) consider(pieces, false);
  for (const pieces of saved.values()) consider(pieces, true);
  return [...best.values()].flat().sort(bestFirst);
};

const bestVaried = (candidates: Candidate[]) => {
  const chosen: Candidate[] = [];
  const anchors = new Set<string>();
  const remaining = new Set(candidates);
  while (chosen.length < suggestionCount && remaining.size > 0) {
    const next =
      [...remaining].find((candidate) => !anchors.has(anchorOf(candidate))) ??
      remaining.values().next().value!;
    chosen.push(next);
    anchors.add(anchorOf(next));
    remaining.delete(next);
  }
  return chosen.sort(bestFirst);
};

const weatherReason = ({ band, feelsLike }: EngineInput): SuggestionReason =>
  feelsLike === undefined
    ? { code: 'suits_band', band }
    : { code: 'suits_temperature', feelsLike: Math.round(feelsLike) };

const restReasons = (pieces: Piece[], rest: Rest): SuggestionReason[] => {
  const days = Math.min(...pieces.map(rest));
  if (days === Infinity) return [{ code: 'never_worn' }];
  if (days < restedWeeksAfterDays) return [];
  return [{ code: 'not_worn', weeks: Math.floor(days / 7) }];
};

const reasonsFor = ({ pieces, isSaved }: Candidate, input: EngineInput, rest: Rest) => {
  const found: SuggestionReason[] = [...restReasons(pieces, rest)];
  if (isSaved) found.push({ code: 'saved_outfit' });
  if (colourScore(pieces) === mostColourPoints) found.push({ code: 'colours_match' });
  if (found.length === 0) found.push(weatherReason(input));
  return found.slice(0, 2);
};

const missingFrom = (eligible: Piece[]): Category[] => {
  const has = (wanted: Category) => eligible.some(({ category }) => category === wanted);
  const hasBody = has('one_piece') || (has('top') && has('bottom'));
  const body = hasBody ? [] : (['top', 'bottom'] as const).filter((category) => !has(category));
  return has('shoes') ? [...body] : [...body, 'shoes'];
};

export const suggest = (input: EngineInput): EngineResult => {
  const eligible = input.items.filter(
    (piece) => suitsOccasion(piece, input.occasion) && suitsBand(piece, input.band),
  );
  const rest = restSince(input.items, input.date);
  const suggestions = bestVaried(ranked(eligible, input, rest)).map((candidate) => ({
    itemIds: candidate.pieces.map(({ id }) => id),
    score: candidate.score,
    reasons: reasonsFor(candidate, input, rest),
  }));
  return { suggestions, missing: suggestions.length > 0 ? [] : missingFrom(eligible) };
};
