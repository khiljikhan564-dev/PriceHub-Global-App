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

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
