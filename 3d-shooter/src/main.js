// 3d-shooter/src/main.js — bootstrap for 3d-shooter/index.html (static ES modules, no build step).
// Default: the Prompt 0 hero showcase viewer (characterViewer.js).
// ?mode=play&node=<N>: direct playable 3D stage (play/playMode.js) with the viewer UI hidden.
import { startViewer } from './viewer/characterViewer.js';
import { startPlay } from './play/playMode.js';

const params = new URLSearchParams(window.location.search);
const isPlay = params.get('mode') === 'play';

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
  if (isPlay) {
    document.title = "Doom's Campaign 3D // Play";
    window.__doom3d = startPlay({ node: params.get('node') });
    window.__doom3d.prompt = 'Play mode — direct 3D stage';
  } else {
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
  }
} catch (err) {
  showError(err && err.stack ? err.stack : String(err));
  throw err;
}
