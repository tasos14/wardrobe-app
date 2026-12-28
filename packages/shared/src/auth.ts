import { z } from 'zod';

export const signInCodeLength = 6;
export const signInCodeLifetimeSeconds = 600;

export const emailSchema = z.email();
export const signInCodeSchema = z.string().regex(new RegExp(`^\\d{${signInCodeLength}}$`));
