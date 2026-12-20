import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/standard.css'; // weight + width + optical size
import '@fontsource/dancing-script/700.css'; // handwriting for messages in the stars
import '@fontsource-variable/fraunces/standard-italic.css'; // display italic (with optical size) for the wordmark
import '@fontsource-variable/fraunces/soft.css'; // soft upright for panel titles
import './styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Dev-only handle for poking at the scene from the console. Stripped from production builds.
if (import.meta.env.DEV) {
  Promise.all([import('./state/store.js'), import('./state/env.js')]).then(([s, e]) => {
    window.__eb = { useStore: s.useStore, env: e.env };
  });
}
