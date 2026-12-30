import {
  deletionConfirmation,
  errorResponseSchema,
  exportSchema,
  healthResponseSchema,
  insightsSchema,
  itemListSchema,
  itemSchema,
  outfitListSchema,
  outfitSchema,
  profileSchema,
  citySearchSchema,
  suggestionListSchema,
  type NewSuggestionRequest,
  type SuggestionFeedback,
  weatherSchema,
  type Coordinates,
  type ProfileUpdate,
  uploadSchema,
  wearLogListSchema,
  wearLogSchema,
  type ItemFilters,
  type ItemUpdate,
  type NewItem,
  type NewOutfit,
  type NewWearLog,
  type OutfitUpdate,
  type PhotoContentType,
  type WearLogUpdate,
} from '@wardrobe/shared';
import { apiUrl } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(`Request refused: ${status}`);
  }
}

export class ConnectionError extends Error {}

export const checkServer = async () => {
  const response = await fetch(`${apiUrl()}/health`);
  return healthResponseSchema.parse(await response.json());
};

const fieldsIn = async (response: Response) =>
  errorResponseSchema.safeParse(await response.json().catch(() => null)).data?.error.fields;

const request = async (accessToken: string, path: string, method = 'GET', body?: unknown) => {
  const response = await fetch(`${apiUrl()}/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((error: unknown) => {
    throw new ConnectionError('Request failed', { cause: error });
  });
  if (!response.ok) throw new ApiError(response.status, await fieldsIn(response));
  return response;
};

export const createUpload = async (accessToken: string, contentType: PhotoContentType) => {
  const response = await request(accessToken, '/uploads', 'POST', { contentType });
  return uploadSchema.parse(await response.json());
};

export const listItems = async (
  accessToken: string,
  filters: ItemFilters,
  cursor: string | null,
) => {
  const query = new URLSearchParams({ ...filters, ...(cursor && { cursor }) }).toString();
  const response = await request(accessToken, query ? `/items?${query}` : '/items');
  return itemListSchema.parse(await response.json());
};

export const getItem = async (accessToken: string, id: string) => {
  const response = await request(accessToken, `/items/${id}`);
  return itemSchema.parse(await response.json());
};

export const createItem = async (accessToken: string, item: NewItem) => {
  const response = await request(accessToken, '/items', 'POST', item);
  return itemSchema.parse(await response.json());
};

export const updateItem = async (accessToken: string, id: string, update: ItemUpdate) => {
  const response = await request(accessToken, `/items/${id}`, 'PATCH', update);
  return itemSchema.parse(await response.json());
};

export const deleteItem = async (accessToken: string, id: string) => {
  await request(accessToken, `/items/${id}`, 'DELETE');
};

export const listOutfits = async (accessToken: string, cursor: string | null) => {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : '';
  const response = await request(accessToken, `/outfits${query}`);
  return outfitListSchema.parse(await response.json());
};

export const getOutfit = async (accessToken: string, id: string) => {
  const response = await request(accessToken, `/outfits/${id}`);
  return outfitSchema.parse(await response.json());
};

export const createOutfit = async (accessToken: string, outfit: NewOutfit) => {
  const response = await request(accessToken, '/outfits', 'POST', outfit);
  return outfitSchema.parse(await response.json());
};

export const updateOutfit = async (accessToken: string, id: string, update: OutfitUpdate) => {
  const response = await request(accessToken, `/outfits/${id}`, 'PATCH', update);
  return outfitSchema.parse(await response.json());
};

export const deleteOutfit = async (accessToken: string, id: string) => {
  await request(accessToken, `/outfits/${id}`, 'DELETE');
};

export const listWearLogs = async (accessToken: string, cursor: string | null) => {
  const query = cursor ? `?${new URLSearchParams({ cursor }).toString()}` : '';
  const response = await request(accessToken, `/wear-logs${query}`);
  return wearLogListSchema.parse(await response.json());
};

export const createWearLog = async (accessToken: string, wearLog: NewWearLog) => {
  const response = await request(accessToken, '/wear-logs', 'POST', wearLog);
  return wearLogSchema.parse(await response.json());
};

export const updateWearLog = async (accessToken: string, id: string, update: WearLogUpdate) => {
  const response = await request(accessToken, `/wear-logs/${id}`, 'PATCH', update);
  return wearLogSchema.parse(await response.json());
};

export const deleteWearLog = async (accessToken: string, id: string) => {
  await request(accessToken, `/wear-logs/${id}`, 'DELETE');
};

export const getProfile = async (accessToken: string) => {
  const response = await request(accessToken, '/profile');
  return profileSchema.parse(await response.json());
};

export const updateProfile = async (accessToken: string, update: ProfileUpdate) => {
  const response = await request(accessToken, '/profile', 'PATCH', update);
  return profileSchema.parse(await response.json());
};

export const getWeather = async (accessToken: string, { lat, lon }: Coordinates) => {
  const query = new URLSearchParams({ lat: String(lat), lon: String(lon) }).toString();
  const response = await request(accessToken, `/weather?${query}`);
  return weatherSchema.parse(await response.json());
};

export const searchCities = async (accessToken: string, q: string) => {
  const response = await request(accessToken, `/cities?${new URLSearchParams({ q }).toString()}`);
  return citySearchSchema.parse(await response.json());
};

export const getInsights = async (accessToken: string, utcOffsetMinutes: number) => {
  const query = new URLSearchParams({ utcOffsetMinutes: String(utcOffsetMinutes) }).toString();
  const response = await request(accessToken, `/insights?${query}`);
  return insightsSchema.parse(await response.json());
};

export const getSuggestions = async (accessToken: string, asked: NewSuggestionRequest) => {
  const response = await request(accessToken, '/suggestions', 'POST', asked);
  return suggestionListSchema.parse(await response.json());
};

export const sendFeedback = async (accessToken: string, feedback: SuggestionFeedback) => {
  await request(accessToken, '/suggestions/feedback', 'POST', feedback);
};

export const createExport = async (accessToken: string) => {
  const response = await request(accessToken, '/export', 'POST');
  return exportSchema.parse(await response.json());
};

export const deleteAccount = async (accessToken: string) => {
  await request(accessToken, '/account', 'DELETE', { confirmation: deletionConfirmation });
};
