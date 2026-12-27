import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Mark app bundle as booted so the inline splash watchdog knows JS loaded cleanly.
(window as unknown as { __tgBooted?: boolean }).__tgBooted = true;

// Recover cleanly if a lazy-loaded chunk hash changed during a new Cloudflare Pages deploy.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'tg_chunk_retry_once';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
