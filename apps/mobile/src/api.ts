import { healthResponseSchema } from '@wardrobe/shared';
import { apiUrl } from './config';

export const checkServer = async () => {
  const response = await fetch(`${apiUrl()}/health`);
  return healthResponseSchema.parse(await response.json());
};
