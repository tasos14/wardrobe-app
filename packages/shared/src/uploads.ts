import { z } from 'zod';

export const photoContentTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);

export const createUploadSchema = z.strictObject({ contentType: photoContentTypeSchema });

export const uploadSchema = z.object({
  path: z.string(),
  url: z.url(),
  expiresAt: z.iso.datetime(),
});

export type PhotoContentType = z.infer<typeof photoContentTypeSchema>;
export type Upload = z.infer<typeof uploadSchema>;
