import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { queryClient } from '../queryClient';
import { createAuthClient, sessionStorageKey, type AuthClient } from './client';
import { secureStorage } from './secureStorage';

type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

const AuthContext = createContext<{ auth: AuthClient; status: AuthStatus } | null>(null);

const hasStoredSession = async () => {
  try {
    return (await secureStorage.getItem(sessionStorageKey)) !== null;
  } catch {
    return false;
  }
};

const useAuthStatus = (auth: AuthClient) => {
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setStatus('signedOut');
      else if (session) setStatus('signedIn');
    });
    void hasStoredSession().then((stored) =>
      setStatus((current) => {
        if (current !== 'loading') return current;
        return stored ? 'signedIn' : 'signedOut';
      }),
    );
    return () => data.subscription.unsubscribe();
  }, [auth]);

  useEffect(() => {
    if (status === 'signedOut') queryClient.clear();
  }, [status]);

  return status;
};

const useRefreshWhileActive = (auth: AuthClient) => {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      void (state === 'active' ? auth.startAutoRefresh() : auth.stopAutoRefresh());
    });
    return () => {
      subscription.remove();
      void auth.stopAutoRefresh();
    };
  }, [auth]);
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth] = useState(createAuthClient);
  const status = useAuthStatus(auth);
  useRefreshWhileActive(auth);

  return <AuthContext value={{ auth, status }}>{children}</AuthContext>;
}

export const useAuth = () => {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth needs an AuthProvider');
  return context;
};
