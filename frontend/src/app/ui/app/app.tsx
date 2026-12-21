import type { QueryClient } from '@tanstack/react-query';
import { TavernCounterPage } from '@/pages/tavern-counter';
import { QueryProvider } from '../../providers';

export interface AppProps {
  queryClient?: QueryClient;
}

export function App({ queryClient }: AppProps = {}) {
  return (
    <QueryProvider client={queryClient}>
      <TavernCounterPage />
    </QueryProvider>
  );
}

export default App;
