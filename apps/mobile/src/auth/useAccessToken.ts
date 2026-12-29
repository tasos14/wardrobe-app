import { useAuth } from './AuthProvider';

export const useAccessToken = () => {
  const { auth } = useAuth();

  return async () => {
    const { data } = await auth.getSession();
    if (!data.session) throw new Error('Signed out');
    return data.session.access_token;
  };
};
