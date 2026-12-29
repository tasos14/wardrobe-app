import { z } from 'zod';
import { notFound } from './errors';

export type RecordRoute = { Params: { id: string } };

export const recordId = ({ id }: RecordRoute['Params']) => {
  const result = z.uuid().safeParse(id);
  if (!result.success) throw notFound();
  return result.data;
};
