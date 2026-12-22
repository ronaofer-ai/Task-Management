import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DirectionProvider } from '@radix-ui/react-direction';
import { useTranslation } from 'react-i18next';
import { BrowserRouter } from 'react-router';
import { directionOf, isLocale } from '@taskflow/domain';
import { ToastProvider } from '../lib/toast';
import { AppRoutes } from './routes';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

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
