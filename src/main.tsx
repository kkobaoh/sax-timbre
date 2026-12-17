import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { composeApp } from './composition/root.ts';
import { App } from './presentation/App.tsx';
import './presentation/global.css';

const deps = composeApp();
const container = document.getElementById('root');
if (!container) throw new Error('#root が見つかりません');

createRoot(container).render(
  <StrictMode>
    <App deps={deps} />
  </StrictMode>,
);
