import { healthResponseSchema, uploadSchema, type PhotoContentType } from '@wardrobe/shared';
import { apiUrl } from './config';

export const checkServer = async () => {
  const response = await fetch(`${apiUrl()}/health`);
  return healthResponseSchema.parse(await response.json());
};

export const createUpload = async (accessToken: string, contentType: PhotoContentType) => {
  const response = await fetch(`${apiUrl()}/v1/uploads`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ contentType }),
  });
  if (!response.ok) throw new Error(`Upload link refused: ${response.status}`);
  return uploadSchema.parse(await response.json());
};
