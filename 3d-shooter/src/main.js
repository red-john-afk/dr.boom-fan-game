// 3d-shooter/src/main.js — bootstrap for the Prompt 0 foundation showcase (static ES modules, no build step).
import { startViewer } from './viewer/characterViewer.js';

function showError(msg) {
  const el = document.getElementById('error-banner');
  if (el) {
    el.style.display = 'block';
    el.textContent = String(msg);
  }
  if (window.__doom3d) window.__doom3d.lastError = String(msg);
}

window.addEventListener('error', (e) => {
  const stack = e.error && e.error.stack ? `\n${e.error.stack}` : '';
  showError(`ERROR: ${e.message}${stack}\n${e.filename || ''}:${e.lineno || ''}:${e.colno || ''}`);
});
window.addEventListener('unhandledrejection', (e) => {
  showError(`UNHANDLED REJECTION: ${e.reason && (e.reason.stack || e.reason.message || e.reason)}`);
});

try {
  const viewer = startViewer();
  window.__doom3d = {
    viewer,
    lastError: null,
    prompt: 'Prompt 0 — shared 3D character foundation',
  };

  // Panel collapse toggles
  for (const [btn, panel] of [['panel-toggle', 'panel'], ['left-toggle', 'left-controls']]) {
    const b = document.getElementById(btn);
    const p = document.getElementById(panel);
    if (b && p) {
      b.addEventListener('click', () => {
        const collapsed = p.classList.toggle('is-collapsed');
        b.textContent = collapsed ? '+' : '–';
      });
    }
  }
} catch (err) {
  showError(err && err.stack ? err.stack : String(err));
  throw err;
}
