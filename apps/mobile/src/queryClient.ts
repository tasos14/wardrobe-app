import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient();

queryClient.setQueryDefaults(['items'], { gcTime: Infinity });
queryClient.setQueryDefaults(['outfits'], { gcTime: Infinity });
queryClient.setQueryDefaults(['wear-logs'], { gcTime: Infinity });
queryClient.setQueryDefaults(['insights'], { gcTime: Infinity });
queryClient.setQueryDefaults(['profile'], { gcTime: Infinity });
queryClient.setQueryDefaults(['weather'], { gcTime: Infinity });
queryClient.setQueryDefaults(['suggestions'], { gcTime: Infinity });
