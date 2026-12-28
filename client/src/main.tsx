import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './features/auth/AuthContext';
import { CurrencyProvider } from './features/currency/CurrencyContext';
import App from './App';
import './styles/app.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000) } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <CurrencyProvider>
            <App />
          </CurrencyProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
