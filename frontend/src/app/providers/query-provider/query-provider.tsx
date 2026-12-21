import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { createTavernQueryClient } from '@/shared/api';

export { createTavernQueryClient };

export interface QueryProviderProps {
  client?: QueryClient;
  children: ReactNode;
}

export function QueryProvider({ client, children }: QueryProviderProps) {
  const [internalClient] = useState<QueryClient>(() =>
    client ?? createTavernQueryClient(),
  );

  return (
    <QueryClientProvider client={client ?? internalClient}>
      {children}
    </QueryClientProvider>
  );
}
