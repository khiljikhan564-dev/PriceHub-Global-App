import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  if (window.localStorage.getItem('pricehub_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  // Ignore storage access errors
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true);
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    window.setInterval(() => {
      void registration.update().catch(() => {});
    }, 5 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
