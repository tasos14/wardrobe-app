import { healthResponseSchema } from '@wardrobe/shared';

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

export const isApiHealthy = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${apiUrl}/health`);
    return healthResponseSchema.safeParse(await response.json()).success;
  } catch {
    return false;
  }
};
