import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { GrimoirePrototypeApp } from './GrimoirePrototypeApp';
import '../../styles.css';
import '../../grimoire/styles.css';

const rootElement = document.getElementById('grimoire-root');

if (!rootElement) {
  throw new Error('Grimoire prototipi için kök HTML öğesi bulunamadı.');
}

document.body.classList.add('grimoire-prototype-body');

createRoot(rootElement).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <GrimoirePrototypeApp />
    </MotionConfig>
  </StrictMode>,
);
