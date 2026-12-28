const en = {
  homeTitle: 'Your wardrobe',
  homeDescription: 'Your clothes will appear here.',
  serverChecking: 'Checking server…',
  serverConnected: 'Server connected',
  serverUnavailable: 'Server unavailable',
} as const;

export type TranslationKey = keyof typeof en;

export const t = (key: TranslationKey): string => en[key];
