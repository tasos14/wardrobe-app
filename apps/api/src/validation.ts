import type { z } from 'zod';
import { validationFailed } from './errors';

const fieldErrors = (issue: z.core.$ZodIssue): [string, string][] => {
  const path = issue.path.map(String);
  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((key) => [[...path, key].join('.'), 'Unknown field']);
  }
  return [[path.join('.') || 'body', issue.message]];
};

export const validate = <Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
): z.output<Schema> => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw validationFailed(Object.fromEntries(result.error.issues.flatMap(fieldErrors)));
};
