import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ShopProvider } from './context/ShopContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import './index.css';

// Global resilience handler: Auto-recovers from stale chunk 404s after new deployments
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => {
    const message = (e.message || '').toLowerCase();
    if (
      message.includes('dynamically imported module') ||
      message.includes('loading chunk') ||
      message.includes('unexpected token')
    ) {
      if (!sessionStorage.getItem('uniqdrop_chunk_retry')) {
        sessionStorage.setItem('uniqdrop_chunk_retry', 'true');
        window.location.reload();
      }
    }
  });

  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e.reason?.message || e.reason?.toString() || '').toLowerCase();
    if (
      reason.includes('dynamically imported module') ||
      reason.includes('loading chunk') ||
      reason.includes('failed to fetch')
    ) {
      if (!sessionStorage.getItem('uniqdrop_chunk_retry')) {
        sessionStorage.setItem('uniqdrop_chunk_retry', 'true');
        window.location.reload();
      }
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ShopProvider>
        <App />
      </ShopProvider>
    </ErrorBoundary>
  </StrictMode>,
);
