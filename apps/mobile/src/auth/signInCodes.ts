import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';
import { signInCodeLifetimeSeconds } from '@wardrobe/shared';
import type { TranslationKey } from '../i18n';
import type { AuthClient } from './client';

const failureMessage = (error: AuthError): TranslationKey => {
  if (isAuthRetryableFetchError(error) && !error.status) return 'errorOffline';
  if (error.status === 429) return 'errorTooManyAttempts';
  if (error.code === 'email_address_invalid') return 'errorInvalidEmail';
  return 'errorUnknown';
};

export const sendCode = async (auth: AuthClient, email: string) => {
  const { error } = await auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  return error ? failureMessage(error) : null;
};

const rejectedCodeMessage = (sentAt: number): TranslationKey =>
  Date.now() - sentAt >= signInCodeLifetimeSeconds * 1000 ? 'errorExpiredCode' : 'errorWrongCode';

export const checkCode = async (
  auth: AuthClient,
  { email, sentAt }: { email: string; sentAt: number },
  code: string,
) => {
  const { error } = await auth.verifyOtp({ email, token: code, type: 'email' });
  if (!error) return null;
  return error.code === 'otp_expired' ? rejectedCodeMessage(sentAt) : failureMessage(error);
};
