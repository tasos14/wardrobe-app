import type { Item, WearSource } from '@wardrobe/shared';
import {
  date,
  doublePrecision,
  numeric,
  pgSchema,
  pgTable,
  text,
  time,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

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

export const items = pgTable('items', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull(),
  category: text('category').$type<Item['category']>().notNull(),
  color: text('color').$type<Item['color']>().notNull(),
  warmth: text('warmth').$type<Item['warmth']>().notNull(),
  occasions: text('occasions').array().$type<Item['occasions']>().notNull(),
  brand: text('brand'),
  price: numeric('price', { precision: 12, scale: 2, mode: 'number' }),
  purchaseDate: date('purchase_date'),
  notes: text('notes'),
  originalPhotoPath: text('original_photo_path').notNull(),
  cutoutPhotoPath: text('cutout_photo_path'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  requestId: uuid('request_id'),
});

export const outfits = pgTable('outfits', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull(),
  name: text('name'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const outfitItems = pgTable('outfit_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  outfitId: uuid('outfit_id').notNull(),
  itemId: uuid('item_id').notNull(),
});

export const wearLogs = pgTable('wear_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull(),
  wornOn: date('worn_on').notNull(),
  outfitId: uuid('outfit_id'),
  source: text('source').$type<WearSource>().notNull(),
});

export const wearLogItems = pgTable('wear_log_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  wearLogId: uuid('wear_log_id').notNull(),
  itemId: uuid('item_id').notNull(),
});

export const suggestionFeedback = pgTable('suggestion_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  userId: uuid('user_id').notNull(),
  itemIds: uuid('item_ids').array().notNull(),
  action: text('action', { enum: ['worn', 'saved', 'skipped'] }).notNull(),
  occasion: text('occasion').$type<Item['occasions'][number]>().notNull(),
});

export const storageObjects = pgSchema('storage').table('objects', {
  bucketId: text('bucket_id').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }),
});
