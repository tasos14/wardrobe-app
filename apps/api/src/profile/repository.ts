import type { Profile, ProfileUpdate } from '@wardrobe/shared';
import { eq } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { profiles } from '../database/schema';
import { unauthorized } from '../errors';

const foreignKeyViolation = '23503';

const toProfile = (row: typeof profiles.$inferSelect): Profile => ({
  currency: row.currency,
  locationMode: row.locationMode,
  city: row.cityName === null ? null : { name: row.cityName, lat: row.cityLat!, lon: row.cityLon! },
  reminderTime: row.reminderTime?.slice(0, 5) ?? null,
});

const toColumns = ({ city, ...settings }: ProfileUpdate) => ({
  ...settings,
  ...(city !== undefined && {
    cityName: city?.name ?? null,
    cityLat: city?.lat ?? null,
    cityLon: city?.lon ?? null,
  }),
});

const isMissingUser = (error: unknown) =>
  (error as { cause?: { code?: string } }).cause?.code === foreignKeyViolation;

export const ensureProfile = async (database: Database, userId: string) => {
  try {
    await database.insert(profiles).values({ userId }).onConflictDoNothing();
  } catch (error) {
    throw isMissingUser(error) ? unauthorized() : error;
  }
};

export const findProfile = async (database: Database, userId: string) => {
  const [row] = await database.select().from(profiles).where(eq(profiles.userId, userId));
  return toProfile(row!);
};

export const updateProfile = async (database: Database, userId: string, update: ProfileUpdate) => {
  const columns = toColumns(update);
  if (Object.keys(columns).length > 0) {
    await database.update(profiles).set(columns).where(eq(profiles.userId, userId));
  }
  return findProfile(database, userId);
};
