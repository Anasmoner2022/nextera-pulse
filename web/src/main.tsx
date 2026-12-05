import React from 'react';
import ReactDOM from 'react-dom/client';
import type { Root } from 'react-dom/client';
import App from './App';
// Import order is intentional: shared shell styles load first, followed by
// authentication, profile, and motion-specific overrides.
import './styles.css';
import './extra.css';
import './auth.css';
import './profile.css';
import './motion.css';
import './ui.css';

type Mount = { node: HTMLElement; root: Root };

function mountInto(node: HTMLElement): Mount {
  const root = ReactDOM.createRoot(node);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  return { node, root };
}

let mount = mountInto(document.getElementById('root')!);

function recoverEmptyRoot() {
  if (mount.node.isConnected && mount.node.childElementCount > 0) return;
  const next = document.createElement('div');
  next.id = 'root';
  const host = mount.node.parentNode ?? document.body;
  try {
    mount.root.unmount();
  } catch {
    // Failed Fast Refresh can leave a disposed root on the old node.
  }
  if (mount.node.isConnected) mount.node.replaceWith(next);
  else host.append(next);
  mount = mountInto(next);
}

if (import.meta.hot) {
  import.meta.hot.on('vite:afterUpdate', () => {
    window.setTimeout(recoverEmptyRoot, 50);
  });
}

if (import.meta.env.DEV) {
  window.setInterval(recoverEmptyRoot, 1000);
}
