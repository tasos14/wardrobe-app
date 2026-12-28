import { doublePrecision, pgTable, text, time, timestamp, uuid } from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull().unique(),
  currency: text('currency').notNull().default('EUR'),
  locationMode: text('location_mode', { enum: ['device', 'city', 'none'] })
    .notNull()
    .default('none'),
  cityName: text('city_name'),
  cityLat: doublePrecision('city_lat'),
  cityLon: doublePrecision('city_lon'),
  reminderTime: time('reminder_time'),
});
