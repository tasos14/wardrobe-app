import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useOfflineCache } from '../offline/useOfflineCache';
import { createAuthClient, sessionStorageKey, type AuthClient } from './client';
import { secureStorage } from './secureStorage';

type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

const AuthContext = createContext<{ auth: AuthClient; status: AuthStatus } | null>(null);

interface AuthState {
  status: AuthStatus;
  userId: string | null;
}

const signedOut: AuthState = { status: 'signedOut', userId: null };

const signedIn = (userId: string | undefined): AuthState => ({
  status: 'signedIn',
  userId: userId ?? null,
});

const userIdIn = (session: string) => {
  try {
    return (JSON.parse(session) as { user?: { id?: string } }).user?.id;
  } catch {
    return undefined;
  }
};

const storedState = async () => {
  try {
    const session = await secureStorage.getItem(sessionStorageKey);
    return session === null ? signedOut : signedIn(userIdIn(session));
  } catch {
    return signedOut;
  }
};

const useAuthState = (auth: AuthClient) => {
  const [state, setState] = useState<AuthState>({ status: 'loading', userId: null });

  useEffect(() => {
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setState(signedOut);
      else if (session) setState(signedIn(session.user.id));
    });
    void storedState().then((stored) =>
      setState((current) => (current.status === 'loading' ? stored : current)),
    );
    return () => data.subscription.unsubscribe();
  }, [auth]);

  useOfflineCache(state.status === 'signedOut', state.userId);

  return state.status;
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
  const status = useAuthState(auth);
  useRefreshWhileActive(auth);

  return <AuthContext value={{ auth, status }}>{children}</AuthContext>;
}

export const useAuth = () => {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth needs an AuthProvider');
  return context;
};
