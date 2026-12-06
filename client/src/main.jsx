import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import CreateApp from './CreateApp.jsx';
import PublicApp from './PublicApp.jsx';
import AdminApp from './AdminApp.jsx';
import DeveloperApp from './DeveloperApp.jsx';

const path = window.location.pathname.replace(/\/+$/, '') || '/';
const parts = path.split('/').filter(Boolean).map((part) => {
  try { return decodeURIComponent(part); } catch { return part; }
});

let view;
if (!parts.length) {
  view = <CreateApp />;
} else if (parts[0] === 'developer' || parts[0] === 'admin') {
  view = <DeveloperApp />;
} else if (parts[0] === 'r' && parts[1] && parts[2] === 'admin') {
  view = <AdminApp slug={parts[1]} />;
} else if (parts[0] === 'r' && parts[1]) {
  view = <PublicApp slug={parts[1]} />;
} else {
  view = <NotFound />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {view}
  </StrictMode>
);

function NotFound() {
  return (
    <main className="not-found">
      <p style={{ fontSize: '3rem', margin: 0 }} aria-hidden="true"></p>
      <h1>That page has wandered off</h1>
      <p className="card-note">Check the registry link, or create a new one.</p>
      <a className="btn-primary" href="/" style={{ display: 'inline-block', textDecoration: 'none', marginTop: 14 }}>Go home</a>
    </main>
  );
}
