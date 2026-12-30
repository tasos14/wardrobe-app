import { useState } from 'react';
import { ConnectionError } from '../api';
import type { TranslationKey } from '../i18n';

export const useAttempt = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const attempt = async (action: () => Promise<void>, failure: TranslationKey) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(
        failure === 'errorSave' && cause instanceof ConnectionError ? 'errorSaveOffline' : failure,
      );
    }
    setBusy(false);
  };

  return { busy, error, attempt };
};
