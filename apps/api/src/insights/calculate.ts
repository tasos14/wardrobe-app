import { dateAtOffset, unusedAfterDays, type Insights, type Item } from '@wardrobe/shared';

export interface Moment {
  today: string;
  utcOffsetMinutes: number;
}

const millisecondsPerDay = 24 * 60 * 60 * 1000;
const listLength = 5;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / millisecondsPerDay);

const longestOwned = (first: Item, second: Item) =>
  first.createdAt.localeCompare(second.createdAt) || first.id.localeCompare(second.id);

const byLastWorn = (first: Item, second: Item) =>
  (first.lastWorn ?? '').localeCompare(second.lastWorn ?? '');

const mostWornFirst = (first: Item, second: Item) =>
  second.timesWorn - first.timesWorn || byLastWorn(second, first) || longestOwned(first, second);

const leastWornFirst = (first: Item, second: Item) =>
  first.timesWorn - second.timesWorn || byLastWorn(first, second) || longestOwned(first, second);

const unusedSince = ({ lastWorn, createdAt }: Item, { utcOffsetMinutes }: Moment) =>
  lastWorn ?? dateAtOffset(new Date(createdAt), utcOffsetMinutes);

const unusedItems = (items: Item[], moment: Moment) =>
  items
    .map((item) => ({ item, since: unusedSince(item, moment) }))
    .filter(({ since }) => daysBetween(since, moment.today) >= unusedAfterDays)
    .toSorted(
      (first, second) =>
        first.since.localeCompare(second.since) || longestOwned(first.item, second.item),
    )
    .map(({ item }) => item);

const toTwoDecimals = (value: number) => Math.round(value * 100) / 100;

const costsPerWear = (items: Item[]) =>
  items
    .flatMap((item) =>
      item.price === null || item.timesWorn === 0
        ? []
        : [{ item, cost: toTwoDecimals(item.price / item.timesWorn) }],
    )
    .toSorted((first, second) => second.cost - first.cost || longestOwned(first.item, second.item));

const leftOutOf = (items: Item[]) => ({
  withoutPrice: items.filter(({ price }) => price === null).length,
  withoutWears: items.filter(({ price, timesWorn }) => price !== null && timesWorn === 0).length,
});

export const calculateInsights = (items: Item[], moment: Moment): Insights => {
  const closet = items.filter(({ deletedAt }) => deletedAt === null);
  return {
    mostWorn: closet
      .filter(({ timesWorn }) => timesWorn > 0)
      .toSorted(mostWornFirst)
      .slice(0, listLength),
    leastWorn: closet.toSorted(leastWornFirst).slice(0, listLength),
    unused: unusedItems(closet, moment),
    costPerWear: costsPerWear(closet),
    leftOut: leftOutOf(closet),
  };
};
