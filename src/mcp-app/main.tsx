import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PlacidMcpApp } from './PlacidMcpApp';
import '../viewer/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlacidMcpApp />
  </StrictMode>
);
