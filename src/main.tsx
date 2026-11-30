import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { MapProvider } from './context/MapReducer';
import './styles.css';
import './grimoire/styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Application root element is missing.');

createRoot(rootElement).render(
  <StrictMode>
    <MapProvider><App /></MapProvider>
  </StrictMode>,
);
