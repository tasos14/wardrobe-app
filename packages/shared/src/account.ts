import { z } from 'zod';

export const deletionConfirmation = 'DELETE';

export const deleteAccountSchema = z.strictObject({
  confirmation: z.literal(deletionConfirmation),
});

export const exportSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });

export type DataExport = z.infer<typeof exportSchema>;
