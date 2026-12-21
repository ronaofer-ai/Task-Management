import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DirectionProvider } from '@radix-ui/react-direction';
import { useTranslation } from 'react-i18next';
import { BrowserRouter } from 'react-router';
import { directionOf, isLocale } from '@taskflow/domain';
import { ApiError } from '../lib/api';
import { ME_KEY } from '../lib/session';
import { ToastProvider } from '../lib/toast';
import { AppRoutes } from './routes';

/** The session ended on the server (for example, the user was disabled): back to the sign-in screen. */
function onSessionEnd(error: unknown) {
  if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') queryClient.setQueryData(ME_KEY, null);
}
const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onSessionEnd }),
  mutationCache: new MutationCache({ onError: onSessionEnd }),
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

function Directional({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const dir = directionOf(isLocale(i18n.language) ? i18n.language : 'he');
  return <DirectionProvider dir={dir}>{children}</DirectionProvider>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Directional>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </Directional>
    </QueryClientProvider>
  );
}
