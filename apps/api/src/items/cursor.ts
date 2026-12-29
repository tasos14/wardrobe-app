import { calendarDateSchema } from '@wardrobe/shared';
import { sql, type Column } from 'drizzle-orm';
import { z } from 'zod';
import { validationFailed } from '../errors';

const position = {
  createdAt: z.iso.datetime().refine((time) => !time.startsWith('0000')),
  id: z.uuid(),
};

const cursorSchema = z.discriminatedUnion('sort', [
  z.object({ sort: z.literal('newest'), ...position }),
  z.object({
    sort: z.literal('least_recently_worn'),
    lastWorn: z.union([z.literal('-infinity'), calendarDateSchema]),
    ...position,
  }),
  z.object({ sort: z.literal('worn'), wornOn: calendarDateSchema, ...position }),
]);

export type Cursor = z.infer<typeof cursorSchema>;

export type CursorFor<Sort extends Cursor['sort']> = Extract<Cursor, { sort: Sort }>;

export const createdAtKeyOf = (createdAt: Column) =>
  sql<string>`to_char(${createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export const encodeCursor = (cursor: Cursor) =>
  Buffer.from(JSON.stringify(cursor)).toString('base64url');

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const decodeCursor = <Sort extends Cursor['sort']>(
  sort: Sort,
  encoded: string | undefined,
): CursorFor<Sort> | undefined => {
  if (encoded === undefined) return undefined;
  const result = cursorSchema.safeParse(parseJson(Buffer.from(encoded, 'base64url').toString()));
  if (!result.success || result.data.sort !== sort) {
    throw validationFailed({ cursor: 'Invalid cursor' });
  }
  return result.data as CursorFor<Sort>;
};
