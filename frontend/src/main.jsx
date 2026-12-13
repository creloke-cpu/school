import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .catch((error) => console.error('FirstGear app setup failed:', error));
  });
}

// Light haptic tap on navigation buttons, where supported
document.addEventListener('click', (event) => {
  if (event.target.closest('.bottom-nav button, .floating-nav button') && navigator.vibrate) navigator.vibrate(8);
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
