import { getCurrentWindow } from '@tauri-apps/api/window';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import Overlay from './routes/Overlay';
import Settings from './routes/Settings';

const label = getCurrentWindow().label;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {label === 'overlay' ? <Overlay /> : <Settings />}
  </StrictMode>,
);
