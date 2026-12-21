import { QueryClient } from '@tanstack/react-query';

export function createTavernQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        staleTime: 0,
        gcTime: 5 * 60_000,
        structuralSharing: true,
      },
    },
  });
}
