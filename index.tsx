import React from 'react';
import ReactDOM from 'react-dom/client';
import { printing3dShareTokenFromHash } from './services/printing3dSharing';

const App = React.lazy(() => import('./App'));
const Printing3dParentPage = React.lazy(() => import('./components/Printing3dParentPage').then(module => ({ default: module.Printing3dParentPage })));

// Select the parent route before mounting App: no internal data load, login or autosave.
function EntryPoint() {
  const [token, setToken] = React.useState(() => printing3dShareTokenFromHash(window.location.hash));
  React.useEffect(() => {
    const changed = () => setToken(printing3dShareTokenFromHash(window.location.hash));
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  return <React.Suspense fallback={<p style={{ padding: 24 }}>Đang tải…</p>}>
    {token !== null ? <Printing3dParentPage key={token} token={token} /> : <App />}
  </React.Suspense>;
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <EntryPoint />
  </React.StrictMode>
);
