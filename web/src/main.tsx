import React from 'react';
import ReactDOM from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import App from './App';
import { isStandaloneApp } from './platform';
import './theme.css';

setupIonicReact({
  mode: 'md',
});

// 字号严格统一为 8 / 12 / 16 / 24 四档像素阶梯，由 theme.css 令牌提供，避免不同页面出现杂乱字号。
function setFontScale() {
  const r = document.documentElement.style;
  r.setProperty('--fs-8', '8px');
  r.setProperty('--fs-12', '12px');
  r.setProperty('--fs-16', '16px');
  r.setProperty('--fs-24', '24px');
  r.setProperty('--fs-xs', '12px');
  r.setProperty('--fs-s', '12px');
  r.setProperty('--fs-m', '16px');
  r.setProperty('--fs-l', '16px');
  r.setProperty('--fs-xl', '24px');
  r.setProperty('--fs-xxl', '24px');
}
setFontScale();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD && !isStandaloneApp()) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
