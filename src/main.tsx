import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installGlobalReporting } from './lib/notices';
import './styles/index.css';

// Mirror console problems into Notifications before anything (including Firebase) can log.
installGlobalReporting();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
