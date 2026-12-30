export const money = (amount: number, currency: string | undefined) =>
  [amount.toFixed(2), currency].filter(Boolean).join(' ');
