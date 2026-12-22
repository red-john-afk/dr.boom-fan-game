/* ==========================================================================
   DOOM'S ARENA — stylized vector roster
   Every character is built from layered vector silhouettes, thick ink
   outlines, gradients and small procedural animations. No image assets.
   ========================================================================== */

const TAU = Math.PI * 2;
const INK = '#090a0f';
const FONT_HUD = '"Archivo Black", "Arial Black", Arial, sans-serif';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Unified combat-actor scale. Every sprite AND its gameplay metrics use 0.83. */
export const CHARACTER_SCALE = 0.83;

/** Visual/local scale for a hero: world scale times the shared actor factor. */
const actorScale = (ch) => ch.s * CHARACTER_SCALE;

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/* --------------------------------------------------------------------------
   Roster specs + layout
   -------------------------------------------------------------------------- */

export const ROSTER_SPECS = [
  { id: 'doom',    name: 'DR. DOOM',      height: 224, shadowW: 64, accent: '#00e676', phase: 0.20 },
  { id: 'spider',  name: 'SPIDER-MAN',    height: 168, shadowW: 60, accent: '#ff1744', phase: 1.35 },
  { id: 'strange', name: 'DR. STRANGE',   height: 212, shadowW: 52, accent: '#ffd600', phase: 2.40 },
  { id: 'thor',    name: 'THOR',          height: 220, shadowW: 72, accent: '#00e5ff', phase: 3.10 },
  { id: 'wanda',   name: 'SCARLET WITCH', height: 188, shadowW: 62, accent: '#ff2d6f', phase: 4.05 },
  { id: 'reed',    name: 'REED RICHARDS', height: 198, shadowW: 44, accent: '#e8f0ff', phase: 5.20 },
];

export function createRoster() {
  return ROSTER_SPECS.map((spec) => ({
    ...spec,
    x: 0, y: 0, homeX: 0, homeY: 0, s: 1,
    facing: 1, vx: 0, vy: 0, walkPhase: 0, moving: 0,
    cape: null,
  }));
}

/** Create a single hero object for gameplay (player or enemy). */
export function createHero(id, x, y, s, phase = 0) {
  const spec = ROSTER_SPECS.find((r) => r.id === id) || ROSTER_SPECS[0];
  return {
    ...spec,
    x, y, homeX: x, homeY: y, s,
    facing: 1, vx: 0, vy: 0, walkPhase: 0, moving: 0,
    phase, cape: null, siphonOn: false,
  };
}

/**
 * Place the six characters in a showcase formation.
 * Desktop: Doom in the middle, two flankers behind, Reed in front.
 * Portrait: a compact two-column grid so every character stays visible.
 */
export function layoutRoster(chars, w, h) {
  const aspect = w / h;
  let s;
  let pos;

  if (aspect < 0.85) {
    // Three stacked rows. The scale is solved so each row clears the
    // previous row's nameplate and the last nameplate clears the HUD.
    const topPad = Math.max(86, h * 0.125);
    const bottomHud = clamp(h * 0.10, 70, 110);
    s = clamp(Math.min(w / 560, (h - bottomHud - topPad - 160) / 658, 0.92), 0.38, 0.92);
    const g1 = topPad + 218 * s;
    const g3 = h - bottomHud - 48;
    const g2 = (g1 + g3) / 2;
    pos = {
      thor: [0.25, g1 / h], strange: [0.75, g1 / h],
      spider: [0.25, g2 / h], wanda: [0.75, g2 / h],
      doom: [0.29, g3 / h], reed: [0.71, g3 / h],
    };
  } else {
    s = clamp(Math.min(w / 1280, h / 800), 0.5, 1.18);
    const narrow = w < 820;
    pos = narrow
      ? {
          spider: [0.25, 0.455], strange: [0.75, 0.455],
          thor: [0.125, 0.665], wanda: [0.875, 0.665],
          doom: [0.5, 0.555], reed: [0.5, 0.875],
        }
      : {
          spider: [0.24, 0.455], strange: [0.76, 0.455],
          thor: [0.105, 0.665], wanda: [0.895, 0.665],
          doom: [0.5, 0.555], reed: [0.5, 0.875],
        };
  }

  for (const c of chars) {
    const p = pos[c.id] || [0.5, 0.5];
    c.s = s;
    c.x = c.homeX = w * p[0];
    c.y = c.homeY = h * p[1];
    c.vx = 0;
    c.vy = 0;
    c.moving = 0;
    c.walkPhase = 0;
    if (c.id === 'doom') {
      c.facing = 1;
      resetDoomCape(c);
    }
  }
  return { scale: s };
}

/* --------------------------------------------------------------------------
   Shared drawing helpers
   -------------------------------------------------------------------------- */

function polyPath(ctx, pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function fillPath(ctx, fill, lw = 4, stroke = INK) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function fillPoly(ctx, pts, fill, lw = 4, stroke = INK) {
  polyPath(ctx, pts);
  fillPath(ctx, fill, lw, stroke);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function strokeLine(ctx, pts, color, width, cap = 'round') {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function inkLine(ctx, pts, color, width, outline = 2.2) {
  strokeLine(ctx, pts, INK, width + outline * 2);
  strokeLine(ctx, pts, color, width);
}

function strokeBezier(ctx, p0, c1, c2, p1, color, width, cap = 'round') {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0[0], p0[1]);
  ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Draw several limbs with one shared ink silhouette, then colored cores. */
function inkLimbGroup(ctx, limbs, outline = 4) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const limb of limbs) {
    ctx.beginPath();
    for (let i = 0; i < limb.pts.length; i++) {
      if (i === 0) ctx.moveTo(limb.pts[i][0], limb.pts[i][1]);
      else ctx.lineTo(limb.pts[i][0], limb.pts[i][1]);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = limb.width + outline * 2;
    ctx.stroke();
  }
  for (const limb of limbs) {
    ctx.beginPath();
    for (let i = 0; i < limb.pts.length; i++) {
      if (i === 0) ctx.moveTo(limb.pts[i][0], limb.pts[i][1]);
      else ctx.lineTo(limb.pts[i][0], limb.pts[i][1]);
    }
    ctx.strokeStyle = limb.color;
    ctx.lineWidth = limb.width;
    ctx.stroke();
  }
  ctx.restore();
}

/** Additive radial bloom. Always restores the previous blend mode. */
function drawGlow(ctx, x, y, radius, color, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.35, rgba(color, alpha * 0.48));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawWeb(ctx, cx, cy, radii, spokes, alpha = 0.55, lineWidth = 1.4) {
  ctx.save();
  ctx.strokeStyle = rgba(INK, alpha);
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  const maxR = radii[radii.length - 1];
  for (let s = 0; s < spokes; s++) {
    const a = s * TAU / spokes + 0.16;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    ctx.stroke();
  }
  for (const r of radii) {
    ctx.beginPath();
    for (let s = 0; s <= spokes; s++) {
      const a = s * TAU / spokes + 0.16;
      const rr = r * (1 + 0.055 * Math.sin(s * 2.3 + r));
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/* --------------------------------------------------------------------------
   Dr. Doom cape physics (multi-node Verlet chain, world-space)
   -------------------------------------------------------------------------- */

const CAPE_NODES = 8;
const CAPE_SEGMENT = 23.5; // local units

function capeAnchor(ch) {
  const ds = actorScale(ch);
  const bob = Math.sin(ch.walkPhase) * 2.2 * ch.moving;
  return {
    x: ch.x - ch.facing * 22 * ds,
    y: ch.y - 172 * ds + bob * ds,
  };
}

export function resetDoomCape(ch) {
  const s = actorScale(ch);
  const a = capeAnchor(ch);
  const len = CAPE_SEGMENT * s;
  const nodes = [];
  const prev = [];
  for (let i = 0; i < CAPE_NODES; i++) {
    const x = a.x - ch.facing * (i * 6.2 * s) + Math.sin(i * 0.8 + ch.phase) * 2.5 * s;
    const y = Math.min(ch.y - 5 * s, a.y + i * len * 0.98);
    nodes.push({ x, y });
    prev.push({ x, y });
  }
  ch.cape = { nodes, prev, len };
}

export function updateDoomCape(ch, dt, t) {
  if (!ch.cape) resetDoomCape(ch);
  const s = actorScale(ch);
  const { nodes, prev, len } = ch.cape;
  const a = capeAnchor(ch);
  const steps = 2;
  const h = Math.min(dt, 0.034) / steps;
  const floorY = ch.y - 5 * s;

  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < nodes.length; i++) {
      // Wind pushes the cape toward Doom's back and makes it ripple.
      const ax = (-ch.facing * (220 + 45 * Math.sin(t * 1.6))
        + Math.sin(t * 2.3 + i * 0.6) * 90
        + Math.sin(t * 3.7 + i * 1.1) * 28) * s;
      const ay = 620 * s;
      const nx = nodes[i].x + (nodes[i].x - prev[i].x) * 0.985 + ax * h * h;
      const ny = nodes[i].y + (nodes[i].y - prev[i].y) * 0.985 + ay * h * h;
      prev[i].x = nodes[i].x;
      prev[i].y = nodes[i].y;
      nodes[i].x = nx;
      nodes[i].y = ny;
    }

    for (let iter = 0; iter < 4; iter++) {
      nodes[0].x = a.x;
      nodes[0].y = a.y;
      for (let i = 1; i < nodes.length; i++) {
        const dx = nodes[i].x - nodes[i - 1].x;
        const dy = nodes[i].y - nodes[i - 1].y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - len) / dist;
        if (i === 1) {
          nodes[i].x -= dx * diff;
          nodes[i].y -= dy * diff;
        } else {
          nodes[i].x -= dx * diff * 0.5;
          nodes[i].y -= dy * diff * 0.5;
          nodes[i - 1].x += dx * diff * 0.5;
          nodes[i - 1].y += dy * diff * 0.5;
        }
      }
      for (let i = 1; i < nodes.length; i++) {
        if (nodes[i].y > floorY) nodes[i].y = floorY;
      }
    }
    nodes[0].x = a.x;
    nodes[0].y = a.y;
  }
}

function drawDoomCape(ctx, ch, t) {
  if (!ch.cape) return;
  const s = actorScale(ch);
  const pts = ch.cape.nodes.map((n) => ({ x: (n.x - ch.x) / s, y: (n.y - ch.y) / s }));
  const N = pts.length;
  const half = [32, 36, 35, 32, 27, 21, 14, 6];
  const A = [];
  const B = [];
  const tangents = [];

  for (let i = 0; i < N; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[Math.min(N - 1, i + 1)];
    let tx = p1.x - p0.x;
    let ty = p1.y - p0.y;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    tangents.push({ x: tx, y: ty });
    const nx = -ty;
    const ny = tx;
    A.push({ x: pts[i].x + nx * half[i], y: pts[i].y + ny * half[i] });
    B.push({ x: pts[i].x - nx * half[i], y: pts[i].y - ny * half[i] });
  }

  // Ragged tail fringe behind the last segment.
  const lastT = tangents[N - 1];
  const lastN = { x: -lastT.y, y: lastT.x };
  const side = ch.facing === 1 ? 1 : -1;
  const tip = {
    x: pts[N - 1].x + lastT.x * (17 + 3 * Math.sin(t * 4.2)) + lastN.x * side * 4,
    y: pts[N - 1].y + lastT.y * (17 + 3 * Math.sin(t * 4.2)) + lastN.y * side * 4,
  };
  const siphon = !!ch.siphonOn;
  fillPoly(ctx, [[A[N - 1].x, A[N - 1].y], [tip.x, tip.y], [B[N - 1].x, B[N - 1].y]], siphon ? '#ffb300' : '#006b3b', 3.6);

  // Segmented cloth panels. Siphon Mode flares the cape bright gold/emerald.
  const colors = siphon
    ? ['#ffe57f', '#ffd600', '#ffb300', '#ffd600', '#ffc400', '#ff9d00', '#ffb300']
    : ['#00b862', '#00a859', '#00964f', '#00a859', '#008f4c', '#007a42', '#006b3b'];
  for (let i = 0; i < N - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(A[i].x, A[i].y);
    ctx.lineTo(A[i + 1].x, A[i + 1].y);
    ctx.lineTo(B[i + 1].x, B[i + 1].y);
    ctx.lineTo(B[i].x, B[i].y);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.strokeStyle = rgba(INK, 0.9);
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Fold seams across the ribbon.
  for (let i = 1; i < N - 1; i++) {
    const ctrl = {
      x: pts[i].x + tangents[i].x * 7,
      y: pts[i].y + tangents[i].y * 7,
    };
    ctx.beginPath();
    ctx.moveTo(A[i].x, A[i].y);
    ctx.quadraticCurveTo(ctrl.x, ctrl.y, B[i].x, B[i].y);
    ctx.strokeStyle = rgba(INK, 0.9);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Soft emerald sheen on the outer edge and along the folds.
  const outer = ch.facing === 1 ? A : B;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const px = outer[i].x + (pts[i].x - outer[i].x) * 0.24;
    const py = outer[i].y + (pts[i].y - outer[i].y) * 0.24;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = rgba(siphon ? '#fff7c2' : '#b9f6ca', siphon ? 0.6 : 0.3);
  ctx.lineWidth = siphon ? 3.4 : 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  for (let i = 1; i < N - 2; i++) {
    const o0 = outer[i];
    const o1 = outer[i + 1];
    ctx.beginPath();
    ctx.moveTo(o0.x + (pts[i].x - o0.x) * 0.5, o0.y + (pts[i].y - o0.y) * 0.5);
    ctx.lineTo(o1.x + (pts[i + 1].x - o1.x) * 0.5, o1.y + (pts[i + 1].y - o1.y) * 0.5);
    ctx.strokeStyle = rgba('#b9f6ca', 0.16);
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Thick ink outline around the whole cape.
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    if (i === 0) ctx.moveTo(A[i].x, A[i].y);
    else ctx.lineTo(A[i].x, A[i].y);
  }
  for (let i = N - 1; i >= 0; i--) ctx.lineTo(B[i].x, B[i].y);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/* --------------------------------------------------------------------------
   1. DR. DOOM — player
   -------------------------------------------------------------------------- */

function drawDoom(ctx, ch, t) {
  const f = ch.facing;
  const stride = Math.sin(ch.walkPhase) * ch.moving;
  const bob = Math.sin(ch.walkPhase * 2) * 1.7 * ch.moving;
  const lean = clamp(ch.vx / 2600, -0.055, 0.055) + Math.sin(t * 2.1 + ch.phase) * 0.004;

  drawDoomCape(ctx, ch, t);

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(lean);

  // --- Legs ---------------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-18, -78], [-20 + stride * 2, -50], [-22 + stride * 6, -24]], width: 23, color: '#2a3345' },
    { pts: [[18, -78], [20 - stride * 2, -50], [22 - stride * 6, -24]], width: 23, color: '#2a3345' },
    { pts: [[-22 + stride * 6, -26], [-24 + stride * 9, -10]], width: 24, color: '#3a475e' },
    { pts: [[22 - stride * 6, -26], [24 - stride * 9, -10]], width: 24, color: '#3a475e' },
  ], 4.2);

  strokeLine(ctx, [[-25 + stride * 6, -44], [-26 + stride * 8, -22]], rgba('#8fa3c0', 0.35), 3.2);
  strokeLine(ctx, [[25 - stride * 6, -44], [26 - stride * 8, -22]], rgba('#8fa3c0', 0.35), 3.2);

  for (const sd of [-1, 1]) {
    const kx = sd * 20 - sd * stride * 2;
    const kg = ctx.createLinearGradient(kx - 8, -60, kx + 8, -42);
    kg.addColorStop(0, '#8ea2bd');
    kg.addColorStop(0.5, '#4e5e78');
    kg.addColorStop(1, '#252e3e');
    ctx.beginPath();
    ctx.ellipse(kx, -50, 10.5, 9, 0, 0, TAU);
    fillPath(ctx, kg, 3.2);
    strokeLine(ctx, [[kx - 5, -53], [kx + 3, -55]], rgba('#dbe7f5', 0.4), 2.0);
  }

  for (const sd of [-1, 1]) {
    const bx = sd * 24 - sd * stride * 9;
    const bg = ctx.createLinearGradient(bx - 12, -14, bx + 12, 2);
    bg.addColorStop(0, '#5b6c88');
    bg.addColorStop(0.5, '#354157');
    bg.addColorStop(1, '#1a202c');
    fillPoly(ctx, [[bx - 15, -13], [bx + 8, -13], [bx + 19, -3], [bx + 17, 1.5], [bx - 15, 1.5]], bg, 4.2);
    strokeLine(ctx, [[bx + 4, -11], [bx + 10, -4]], INK, 2.2);
    strokeLine(ctx, [[bx - 12, -9], [bx + 2, -9]], rgba('#9fb2cc', 0.35), 2.2);
  }

  // --- Torso armour -------------------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-35, -151);
  ctx.quadraticCurveTo(-41, -128, -31, -102);
  ctx.lineTo(-27, -80);
  ctx.lineTo(27, -80);
  ctx.lineTo(31, -102);
  ctx.quadraticCurveTo(41, -128, 35, -151);
  ctx.quadraticCurveTo(0, -160, -35, -151);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-30, -154, 28, -82);
  tg.addColorStop(0, '#52617b');
  tg.addColorStop(0.42, '#344054');
  tg.addColorStop(1, '#1b212d');
  fillPath(ctx, tg, 4.3);

  fillPoly(ctx, [[-28, -146], [-8, -151], [-12, -120], [-26, -118]], rgba('#dbe7f5', 0.1), 0);
  inkLine(ctx, [[-25, -147], [-7, -128], [0, -122], [7, -128], [25, -147]], '#7f91ab', 2.2, 2.0);
  strokeLine(ctx, [[-25, -108], [25, -108]], rgba(INK, 0.75), 2.4);
  strokeLine(ctx, [[-24, -96], [24, -96]], rgba(INK, 0.75), 2.4);
  strokeLine(ctx, [[-23, -104], [23, -104]], rgba('#8fa3c0', 0.22), 1.5);
  strokeLine(ctx, [[-22, -92], [22, -92]], rgba('#8fa3c0', 0.22), 1.5);

  // Emerald chest sigil.
  const eg = ctx.createLinearGradient(0, -146, 0, -126);
  eg.addColorStop(0, '#7dffb8');
  eg.addColorStop(0.45, '#00e676');
  eg.addColorStop(1, '#008f4c');
  fillPoly(ctx, [[0, -146], [10, -136], [0, -126], [-10, -136]], eg, 3.2);
  fillPoly(ctx, [[0, -142], [5, -136], [0, -130], [-5, -136]], '#d8ffe8', 1.8);

  // Belt + metallic clasp.
  const beltG = ctx.createLinearGradient(0, -88, 0, -73);
  beltG.addColorStop(0, '#3a465b');
  beltG.addColorStop(1, '#1c2330');
  fillPoly(ctx, [[-31, -88], [31, -88], [29, -73], [-29, -73]], beltG, 4.0);
  strokeLine(ctx, [[-27, -85], [27, -85]], rgba('#b6c8df', 0.28), 2.0);

  const claspPts = [];
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + Math.PI / 8;
    claspPts.push([Math.cos(a) * 11.5, -80.5 + Math.sin(a) * 11.5]);
  }
  const claspG = ctx.createLinearGradient(-8, -90, 8, -72);
  claspG.addColorStop(0, '#eef4fa');
  claspG.addColorStop(0.5, '#8fa0b8');
  claspG.addColorStop(1, '#3d4a5f');
  fillPoly(ctx, claspPts, claspG, 3.2);
  fillPoly(ctx, [[0, -86], [5, -80.5], [0, -75], [-5, -80.5]], '#00e676', 2.0);

  // --- Arms, pauldrons, gauntlets ----------------------------------------
  const armSway = Math.sin(t * 2.1 + ch.phase) * 1.6 + stride * 2.0;
  inkLimbGroup(ctx, [
    { pts: [[-39, -146], [-55 - armSway * 0.4, -118], [-54 - armSway * 0.2, -92]], width: 19, color: '#344054' },
    { pts: [[39, -146], [55 + armSway * 0.4, -118], [54 + armSway * 0.2, -92]], width: 19, color: '#344054' },
  ], 4.2);
  strokeLine(ctx, [[-45, -140], [-55 - armSway * 0.3, -116]], rgba('#9fb2cc', 0.35), 2.8);
  strokeLine(ctx, [[45, -140], [55 + armSway * 0.3, -116]], rgba('#9fb2cc', 0.35), 2.8);

  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-66, -140);
    ctx.quadraticCurveTo(-68, -160, -50, -166);
    ctx.quadraticCurveTo(-32, -169, -23, -154);
    ctx.quadraticCurveTo(-28, -141, -44, -136);
    ctx.closePath();
    const pg = ctx.createLinearGradient(-62, -166, -28, -138);
    pg.addColorStop(0, '#8ea2bd');
    pg.addColorStop(0.45, '#4e5e78');
    pg.addColorStop(1, '#252e3e');
    fillPath(ctx, pg, 4.3);
    inkLine(ctx, [[-60, -152], [-48, -160], [-34, -158]], '#a9bcd4', 2.0, 1.8);
    ctx.beginPath();
    ctx.arc(-48, -148, 2.6, 0, TAU);
    fillPath(ctx, '#dbe7f5', 1.6);
    ctx.restore();
  }

  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    const gx = -54 - armSway * 0.2;
    ctx.translate(gx, -82);
    const gg = ctx.createLinearGradient(-12, -14, 12, 14);
    gg.addColorStop(0, '#7dffb8');
    gg.addColorStop(0.28, '#00e676');
    gg.addColorStop(0.65, '#00a859');
    gg.addColorStop(1, '#005c33');
    fillPoly(ctx, [[-13, -15], [12, -15], [15, -4], [10, 10], [2, 15], [-9, 13], [-15, 3]], gg, 4.0);
    strokeLine(ctx, [[-9, -11], [-11, 0], [-7, 8]], rgba('#eafff2', 0.55), 2.4);
    strokeLine(ctx, [[-8, 3], [9, 3]], rgba(INK, 0.8), 2.2);
    strokeLine(ctx, [[-6, 8], [7, 8]], rgba(INK, 0.65), 1.8);
    for (let j = -1; j <= 1; j++) {
      roundRectPath(ctx, j * 7 - 3.5, 12, 6, 10, 2.5);
      fillPath(ctx, '#008f4c', 2.8);
    }
    ctx.restore();
  }

  // Additive gauntlet bloom + drifting motes.
  const glowPulse = 0.85 + 0.15 * Math.sin(t * 4.2);
  const siphonGlow = !!ch.siphonOn;
  const glowColor = siphonGlow ? '#ffd600' : '#00e676';
  drawGlow(ctx, -54 - armSway * 0.2, -82, siphonGlow ? 58 : 44, glowColor, 0.34 * glowPulse);
  drawGlow(ctx, 54 + armSway * 0.2, -82, siphonGlow ? 58 : 44, glowColor, 0.34 * glowPulse);
  if (siphonGlow) {
    drawGlow(ctx, 0, -80, 96, '#00e676', 0.16 * glowPulse);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const sd of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const a = t * 2.2 + j * 2.1 + (sd > 0 ? 1.3 : 0);
      const rr = 25 + 5 * Math.sin(t * 3 + j);
      const px = sd * (54 + armSway * 0.2) + Math.cos(a) * rr;
      const py = -82 + Math.sin(a) * rr * 0.7;
      ctx.fillStyle = rgba(siphonGlow ? '#fff3b0' : '#b9f6ca', 0.55 + 0.3 * Math.sin(t * 5 + j));
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // --- Neck guard + hood --------------------------------------------------
  fillPoly(ctx, [[-15, -160], [15, -160], [11, -148], [-11, -148]], '#222b3a', 3.4);

  ctx.beginPath();
  ctx.moveTo(-30, -160);
  ctx.bezierCurveTo(-37, -176, -35, -200, -24, -214);
  ctx.bezierCurveTo(-16, -228, 14, -228, 25, -214);
  ctx.bezierCurveTo(36, -200, 38, -176, 30, -160);
  ctx.bezierCurveTo(22, -152, -22, -152, -30, -160);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-26, -222, 26, -156);
  hg.addColorStop(0, '#00d873');
  hg.addColorStop(0.5, '#00a859');
  hg.addColorStop(1, '#006b3b');
  fillPath(ctx, hg, 4.4);

  // Inner cowl shadow.
  ctx.beginPath();
  ctx.moveTo(-25, -197);
  ctx.bezierCurveTo(-27, -178, -20, -163, -8, -158);
  ctx.lineTo(8, -158);
  ctx.bezierCurveTo(20, -163, 27, -178, 25, -197);
  ctx.bezierCurveTo(15, -208, -15, -208, -25, -197);
  ctx.closePath();
  fillPath(ctx, '#0c141d', 3.2);

  // Brushed steel faceplate.
  ctx.beginPath();
  ctx.moveTo(-21, -202);
  ctx.quadraticCurveTo(-27, -190, -23, -177);
  ctx.quadraticCurveTo(-17, -164, -5, -158);
  ctx.quadraticCurveTo(0, -157, 5, -158);
  ctx.quadraticCurveTo(17, -164, 23, -177);
  ctx.quadraticCurveTo(27, -190, 21, -202);
  ctx.quadraticCurveTo(10, -208, 0, -208);
  ctx.quadraticCurveTo(-10, -208, -21, -202);
  ctx.closePath();
  const mg = ctx.createLinearGradient(-18, -206, 20, -162);
  mg.addColorStop(0, '#eef3f7');
  mg.addColorStop(0.35, '#b3c0d0');
  mg.addColorStop(0.7, '#7c8ca3');
  mg.addColorStop(1, '#4b586d');
  fillPath(ctx, mg, 4.0);

  // Brushed-metal hatching clipped to the mask.
  ctx.save();
  ctx.clip();
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 4 - 3, -210);
    ctx.lineTo(i * 4 + 3, -156);
    ctx.strokeStyle = i % 2 === 0 ? rgba('#ffffff', 0.1) : rgba('#1c2635', 0.16);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  const sheen = ctx.createLinearGradient(-20, -205, 18, -162);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.7, 'rgba(10,15,25,0.12)');
  sheen.addColorStop(1, 'rgba(10,15,25,0.3)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-30, -212, 60, 60);
  ctx.restore();

  inkLine(ctx, [[0, -206], [0, -172]], '#c7d3e2', 1.8, 2.2);
  strokeLine(ctx, [[-23, -183], [-15, -179]], INK, 2.2);
  strokeLine(ctx, [[23, -183], [15, -179]], INK, 2.2);

  // Eye sockets + glowing emerald slits.
  fillPoly(ctx, [[-20, -195], [-3, -189], [-4, -181], [-20, -185]], '#0b1119', 2.4);
  fillPoly(ctx, [[20, -195], [3, -189], [4, -181], [20, -185]], '#0b1119', 2.4);
  fillPoly(ctx, [[-17, -192], [-6, -188], [-7, -184], [-17, -187]], '#b9f6ca', 2.0);
  fillPoly(ctx, [[17, -192], [6, -188], [7, -184], [17, -187]], '#b9f6ca', 2.0);
  strokeLine(ctx, [[-15, -189.5], [-8, -186.8]], rgba('#ffffff', 0.85), 1.2);
  strokeLine(ctx, [[15, -189.5], [8, -186.8]], rgba('#ffffff', 0.85), 1.2);
  strokeLine(ctx, [[-25, -198], [-4, -192]], INK, 3.0);
  strokeLine(ctx, [[25, -198], [4, -192]], INK, 3.0);

  // Mouth vents + rivets.
  for (const x of [-8, 0, 8]) strokeLine(ctx, [[x, -169], [x, -163]], rgba(INK, 0.85), 2.2);
  for (const [rx, ry] of [[-19, -199], [19, -199], [-18, -174], [18, -174]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.7, 0, TAU);
    fillPath(ctx, '#eef4fa', 1.2);
  }

  // Hood folds + highlights.
  strokeBezier(ctx, [-31, -203], [-35, -186], [-31, -170], [-24, -161], rgba(INK, 0.65), 2.6);
  strokeBezier(ctx, [31, -203], [35, -186], [31, -170], [24, -161], rgba(INK, 0.65), 2.6);
  strokeBezier(ctx, [-24, -218], [-14, -224], [-4, -224], [4, -222], rgba('#b9f6ca', 0.38), 3.0);
  strokeBezier(ctx, [-33, -190], [-35, -180], [-32, -170], [-28, -164], rgba('#b9f6ca', 0.2), 2.4);

  // Cloak clasp under the chin.
  const cg = ctx.createLinearGradient(-8, -162, 8, -148);
  cg.addColorStop(0, '#eef4fa');
  cg.addColorStop(1, '#5e6f88');
  fillPoly(ctx, [[0, -162], [8, -155], [0, -148], [-8, -155]], cg, 2.8);
  ctx.beginPath();
  ctx.arc(0, -155, 2.5, 0, TAU);
  fillPath(ctx, '#00e676', 1.2);

  // Eye bloom.
  const eyePulse = 0.8 + 0.2 * Math.sin(t * 3.5);
  drawGlow(ctx, -11, -188, 15, '#00e676', 0.45 * eyePulse);
  drawGlow(ctx, 11, -188, 15, '#00e676', 0.45 * eyePulse);

  ctx.restore();
}

/* --------------------------------------------------------------------------
   2. SPIDER-MAN — lean, crouched, crimson + navy
   -------------------------------------------------------------------------- */

function spideyTorsoPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-25, -121);
  ctx.quadraticCurveTo(-29, -108, -21, -92);
  ctx.lineTo(-19, -78);
  ctx.lineTo(19, -78);
  ctx.quadraticCurveTo(28, -94, 25, -111);
  ctx.quadraticCurveTo(23, -120, 15, -125);
  ctx.quadraticCurveTo(-8, -130, -25, -121);
  ctx.closePath();
}

function spideyHeadPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.bezierCurveTo(-25, -14, -16, -25, -3, -27);
  ctx.bezierCurveTo(10, -29, 22, -19, 24, -5);
  ctx.bezierCurveTo(26, 8, 18, 20, 5, 25);
  ctx.bezierCurveTo(-7, 29, -19, 20, -24, 0);
  ctx.closePath();
}

function drawSpider(ctx, ch, t) {
  // --- Back arm -----------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-22, -115], [-45, -99]], width: 18, color: '#1a237e' },
    { pts: [[-45, -99], [-50, -76]], width: 15, color: '#b71c1c' },
  ], 4.0);
  strokeLine(ctx, [[-30, -112], [-43, -102]], rgba('#5c6bc0', 0.55), 2.6);

  ctx.save();
  ctx.translate(-51, -70);
  ctx.rotate(0.28);
  roundRectPath(ctx, -7, -8, 14, 18, 6);
  const bh = ctx.createLinearGradient(-7, -8, 7, 10);
  bh.addColorStop(0, '#e53935');
  bh.addColorStop(1, '#8e0000');
  fillPath(ctx, bh, 3.6);
  for (const fx of [-4, 0, 4]) strokeLine(ctx, [[fx, 6], [fx - 1, 13]], INK, 2.0);
  ctx.restore();

  // --- Legs ---------------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-12, -76], [-35, -51]], width: 23, color: '#1a237e' },
    { pts: [[-35, -51], [-31, -18]], width: 17, color: '#b71c1c' },
    { pts: [[12, -76], [36, -51]], width: 23, color: '#1a237e' },
    { pts: [[36, -51], [31, -18]], width: 17, color: '#c62828' },
  ], 4.2);

  strokeLine(ctx, [[-17, -70], [-32, -53]], rgba('#5c6bc0', 0.55), 2.6);
  strokeLine(ctx, [[17, -70], [33, -53]], rgba('#5c6bc0', 0.55), 2.6);
  strokeLine(ctx, [[-34, -44], [-32, -24]], rgba('#ff6b6b', 0.45), 2.2);
  strokeLine(ctx, [[35, -44], [32, -24]], rgba('#ff6b6b', 0.45), 2.2);

  // Crouched boots.
  const bootL = ctx.createLinearGradient(-44, -16, -24, 2);
  bootL.addColorStop(0, '#e53935');
  bootL.addColorStop(1, '#8e0000');
  fillPoly(ctx, [[-47, -13], [-27, -16], [-17, -4], [-20, 1.5], [-44, 1.5], [-50, -5]], bootL, 4.0);
  strokeLine(ctx, [[-42, -9], [-30, -11]], INK, 1.8);
  strokeLine(ctx, [[-30, -13], [-24, -3]], INK, 1.8);
  strokeLine(ctx, [[-36, -5], [-22, -9]], INK, 1.6);

  const bootR = ctx.createLinearGradient(22, -16, 44, 2);
  bootR.addColorStop(0, '#ff3333');
  bootR.addColorStop(1, '#b71c1c');
  fillPoly(ctx, [[21, -14], [39, -17], [53, -4], [50, 1.5], [24, 1.5], [18, -5]], bootR, 4.0);
  strokeLine(ctx, [[28, -10], [43, -11]], INK, 1.8);
  strokeLine(ctx, [[36, -14], [44, -3]], INK, 1.8);
  strokeLine(ctx, [[30, -4], [46, -8]], INK, 1.6);

  // --- Pelvis + torso -----------------------------------------------------
  const pv = ctx.createLinearGradient(0, -90, 0, -64);
  pv.addColorStop(0, '#303f9f');
  pv.addColorStop(0.55, '#1a237e');
  pv.addColorStop(1, '#10164d');
  fillPoly(ctx, [[-23, -88], [23, -88], [26, -73], [0, -64], [-26, -73]], pv, 4.2);
  inkLine(ctx, [[-22, -84], [0, -74], [22, -84]], '#d50000', 4.2, 1.8);

  const tg = ctx.createLinearGradient(-22, -126, 22, -78);
  tg.addColorStop(0, '#ff3333');
  tg.addColorStop(0.45, '#d50000');
  tg.addColorStop(1, '#8e0000');
  spideyTorsoPath(ctx);
  fillPath(ctx, tg, 4.3);

  // Ink web pattern clipped to the crimson torso.
  ctx.save();
  spideyTorsoPath(ctx);
  ctx.clip();
  drawWeb(ctx, 2, -106, [11, 21, 33, 47], 10, 0.52, 1.4);
  ctx.restore();

  // Navy side panels.
  fillPoly(ctx, [[-24, -113], [-20, -95], [-18, -79], [-9, -79], [-13, -99], [-16, -119]], '#1a237e', 2.8);
  fillPoly(ctx, [[24, -112], [20, -94], [18, -79], [12, -79], [16, -99], [18, -118]], '#1a237e', 2.8);
  strokeLine(ctx, [[-19, -112], [-16, -92]], rgba('#5c6bc0', 0.6), 2.0);
  strokeLine(ctx, [[20, -110], [17, -92]], rgba('#5c6bc0', 0.6), 2.0);

  // Small black spider emblem.
  ctx.beginPath();
  ctx.ellipse(2, -108, 3.3, 6, 0, 0, TAU);
  fillPath(ctx, INK, 0);
  ctx.beginPath();
  ctx.arc(2, -115.5, 2.2, 0, TAU);
  fillPath(ctx, INK, 0);
  const legPairs = [[-9, -117, -6, -112], [9, -117, 6, -112], [-11, -111, -6, -109], [11, -111, 6, -109], [-11, -104, -6, -105], [11, -104, 6, -105], [-8, -98, -5, -102], [8, -98, 5, -102]];
  for (const [x1, y1, x2, y2] of legPairs) strokeLine(ctx, [[2, y1 < -112 ? -113 : -106], [x2 + 2, y2], [x1 + 2, y1]], INK, 2.0);

  // --- Front arm (clawed hand) -------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[23, -114], [46, -96]], width: 18, color: '#1a237e' },
    { pts: [[46, -96], [47, -66]], width: 15, color: '#c62828' },
  ], 4.0);
  strokeLine(ctx, [[30, -112], [44, -99]], rgba('#5c6bc0', 0.65), 2.6);
  strokeLine(ctx, [[46, -88], [47, -72]], rgba('#ff6b6b', 0.5), 2.2);

  ctx.save();
  ctx.translate(46, -57);
  ctx.rotate(-0.1);
  const fh = ctx.createLinearGradient(-8, -9, 8, 8);
  fh.addColorStop(0, '#e53935');
  fh.addColorStop(1, '#9a0000');
  roundRectPath(ctx, -8, -9, 16, 17, 6);
  fillPath(ctx, fh, 3.8);
  inkLimbGroup(ctx, [
    { pts: [[-5, 4], [-9, 15], [-12, 22]], width: 5, color: '#c62828' },
    { pts: [[0, 6], [0, 18], [1, 26]], width: 5.2, color: '#d50000' },
    { pts: [[5, 4], [9, 14], [13, 20]], width: 5, color: '#c62828' },
  ], 2.6);
  ctx.restore();

  // --- Neck + masked head -------------------------------------------------
  fillPoly(ctx, [[-6, -128], [8, -128], [10, -119], [-4, -119]], '#7f0000', 3.2);

  ctx.save();
  ctx.translate(6, -141);
  ctx.rotate(-0.12 + Math.sin(t * 1.6 + ch.phase) * 0.02);

  const hg = ctx.createLinearGradient(-18, -26, 16, 24);
  hg.addColorStop(0, '#ff3333');
  hg.addColorStop(0.45, '#d50000');
  hg.addColorStop(1, '#8e0000');
  spideyHeadPath(ctx);
  fillPath(ctx, hg, 4.4);

  ctx.save();
  spideyHeadPath(ctx);
  ctx.clip();
  drawWeb(ctx, -2, -4, [11, 22, 34, 48], 9, 0.55, 1.5);
  ctx.restore();

  // Crisp white angular lenses.
  const lens = ctx.createLinearGradient(0, -18, 0, 12);
  lens.addColorStop(0, '#ffffff');
  lens.addColorStop(1, '#cfdcea');
  fillPoly(ctx, [[-18, -9], [-6, -16], [-2, 3], [-13, 9], [-20, 2]], lens, 3.2);
  fillPoly(ctx, [[5, -17], [20, -11], [22, 3], [11, 10], [3, 3]], lens, 3.2);
  strokeLine(ctx, [[-15, -7], [-8, -11]], rgba('#9fb3c8', 0.6), 1.6);
  strokeLine(ctx, [[9, -12], [17, -8]], rgba('#9fb3c8', 0.6), 1.6);

  ctx.restore();
}

/* --------------------------------------------------------------------------
   3. DR. STRANGE — high collar, crimson cloak, golden mandalas
   -------------------------------------------------------------------------- */

export function drawMandala(ctx, cx, cy, t, dir, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.25);
  glow.addColorStop(0, rgba('#ffd600', 0.22));
  glow.addColorStop(0.55, rgba('#ffd600', 0.08));
  glow.addColorStop(1, rgba('#ffd600', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.25, 0, TAU);
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';

  // Outer broken ring + gear ticks + square.
  ctx.save();
  ctx.rotate(t * 0.55 * dir);
  ctx.strokeStyle = rgba('#ffd600', 0.95);
  ctx.lineWidth = 2.6;
  for (let k = 0; k < 6; k++) {
    const a0 = k * TAU / 6 + 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, size, a0, a0 + TAU / 6 - 0.16);
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * size * 0.82, Math.sin(a) * size * 0.82);
    ctx.lineTo(Math.cos(a) * size * 0.92, Math.sin(a) * size * 0.92);
    ctx.stroke();
  }
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-size * 0.56, -size * 0.56, size * 1.12, size * 1.12);
  ctx.restore();
  ctx.restore();

  // Inner ring rotating the other way + triangle + nodes.
  ctx.save();
  ctx.rotate(-t * 0.9 * dir + 0.3);
  ctx.strokeStyle = rgba('#ffe57f', 0.9);
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.7, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 - Math.PI / 2;
    const x = Math.cos(a) * size * 0.62;
    const y = Math.sin(a) * size * 0.62;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = rgba('#fff3b0', 0.95);
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * size * 0.62, Math.sin(a) * size * 0.62, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = rgba('#ffd600', 0.85);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.28, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawStrange(ctx, ch, t) {
  const sway = Math.sin(t * 1.25 + ch.phase);
  const sway2 = Math.sin(t * 1.25 + ch.phase + 0.95);

  // --- Cloak of Levitation (behind everything) ----------------------------
  ctx.beginPath();
  ctx.moveTo(-18, -156);
  ctx.bezierCurveTo(-52, -164 + sway * 2, -80 + sway * 4, -122, -68 + sway * 6, -66);
  ctx.bezierCurveTo(-58 + sway * 7, -36, -74 + sway * 9, -18, -54 + sway * 10, -6);
  ctx.bezierCurveTo(-40 + sway * 7, -18, -42 + sway * 4, -42, -30, -72);
  ctx.lineTo(30, -72);
  ctx.bezierCurveTo(42 + sway2 * 4, -42, 40 + sway2 * 7, -18, 56 + sway2 * 10, -5);
  ctx.bezierCurveTo(76 + sway2 * 9, -18, 60 + sway2 * 7, -38, 68 + sway2 * 6, -68);
  ctx.bezierCurveTo(82 + sway2 * 4, -124, 52 - sway2 * 2, -164, 18, -156);
  ctx.closePath();
  const cg = ctx.createLinearGradient(-66, -160, 58, -8);
  cg.addColorStop(0, '#d32f2f');
  cg.addColorStop(0.45, '#b71c1c');
  cg.addColorStop(1, '#6f0b10');
  fillPath(ctx, cg, 4.5);

  // Inner shadow at the lower hem.
  ctx.beginPath();
  ctx.moveTo(-30, -72);
  ctx.bezierCurveTo(-42 + sway * 4, -42, -40 + sway * 7, -18, -54 + sway * 10, -6);
  ctx.bezierCurveTo(-44 + sway * 6, -24, -34 + sway * 3, -48, -22, -72);
  ctx.closePath();
  ctx.fillStyle = rgba('#3d0609', 0.5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, -72);
  ctx.bezierCurveTo(42 + sway2 * 4, -42, 40 + sway2 * 7, -18, 56 + sway2 * 10, -5);
  ctx.bezierCurveTo(46 + sway2 * 6, -24, 36 + sway2 * 3, -48, 22, -72);
  ctx.closePath();
  ctx.fillStyle = rgba('#3d0609', 0.5);
  ctx.fill();

  strokeBezier(ctx, [-36, -148], [-58 + sway * 2, -124], [-58 + sway * 4, -84], [-46 + sway * 8, -38], rgba('#5e080d', 0.9), 4.2);
  strokeBezier(ctx, [40, -146], [58 + sway2 * 2, -122], [60 + sway2 * 4, -84], [46 + sway2 * 8, -36], rgba('#5e080d', 0.9), 4.2);
  strokeBezier(ctx, [-52 + sway * 3, -138], [-68 + sway * 5, -112], [-66 + sway * 7, -82], [-58 + sway * 8, -58], rgba('#ff6b6b', 0.35), 2.6);
  strokeBezier(ctx, [54 + sway2 * 3, -136], [68 + sway2 * 5, -112], [66 + sway2 * 7, -82], [58 + sway2 * 8, -56], rgba('#ff6b6b', 0.35), 2.6);

  // High collar wings behind the head.
  for (const sd of [-1, 1]) {
    const cs = sd === 1 ? sway : sway2;
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-22, -158);
    ctx.bezierCurveTo(-34, -176, -40, -200, -43 + cs * 2, -222);
    ctx.bezierCurveTo(-28, -217, -15, -201, -7, -182);
    ctx.lineTo(-4, -160);
    ctx.closePath();
    const colG = ctx.createLinearGradient(-42, -220, -8, -160);
    colG.addColorStop(0, '#ef5350');
    colG.addColorStop(0.45, '#c62828');
    colG.addColorStop(1, '#7f0d12');
    fillPath(ctx, colG, 4.3);
    strokeBezier(ctx, [-34, -208], [-28, -196], [-22, -184], [-15, -170], rgba('#7f0d12', 0.8), 2.8);
    strokeBezier(ctx, [-39 + cs * 2, -217], [-30, -209], [-23, -199], [-18, -190], rgba('#ff8a80', 0.4), 2.2);
    ctx.restore();
  }

  // --- Legs + boots -------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-12, -94], [-15, -52]], width: 23, color: '#1a237e' },
    { pts: [[12, -94], [15, -52]], width: 23, color: '#1a237e' },
    { pts: [[-15, -54], [-18, -12]], width: 21, color: '#151b2e' },
    { pts: [[15, -54], [18, -12]], width: 21, color: '#151b2e' },
  ], 4.2);
  strokeLine(ctx, [[-16, -88], [-19, -58]], rgba('#3949ab', 0.55), 2.8);
  strokeLine(ctx, [[16, -88], [19, -58]], rgba('#3949ab', 0.55), 2.8);

  for (const sd of [-1, 1]) {
    const bx = sd * 19;
    const bg = ctx.createLinearGradient(bx - 12, -14, bx + 12, 2);
    bg.addColorStop(0, '#27345c');
    bg.addColorStop(1, '#0c1122');
    fillPoly(ctx, [[bx - 12, -13], [bx + 8, -13], [bx + 16, -3], [bx + 14, 1.5], [bx - 12, 1.5]], bg, 4.0);
    strokeLine(ctx, [[bx - 10, -8], [bx + 6, -8]], '#ffd600', 2.4);
  }

  // --- Navy tunic ---------------------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-33, -150);
  ctx.quadraticCurveTo(-38, -128, -26, -98);
  ctx.lineTo(-29, -80);
  ctx.lineTo(-9, -72);
  ctx.lineTo(0, -86);
  ctx.lineTo(9, -72);
  ctx.lineTo(29, -80);
  ctx.lineTo(26, -98);
  ctx.quadraticCurveTo(38, -128, 33, -150);
  ctx.quadraticCurveTo(0, -160, -33, -150);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-30, -152, 28, -74);
  tg.addColorStop(0, '#3346b5');
  tg.addColorStop(0.5, '#1a237e');
  tg.addColorStop(1, '#0f1850');
  fillPath(ctx, tg, 4.3);

  inkLine(ctx, [[-28, -80], [-9, -73], [0, -86], [9, -73], [28, -80]], '#ffd600', 2.6, 2.0);
  inkLine(ctx, [[-23, -148], [-2, -116], [0, -112], [2, -116], [23, -148]], '#ffd600', 2.4, 2.2);
  strokeLine(ctx, [[-30, -122], [-21, -112]], rgba('#7f9bff', 0.35), 2.2);
  strokeLine(ctx, [[30, -122], [21, -112]], rgba('#7f9bff', 0.35), 2.2);

  // Sash tails + belt.
  const tailL = ctx.createLinearGradient(-28, -86, -14, -58);
  tailL.addColorStop(0, '#ffe14d');
  tailL.addColorStop(1, '#c7a500');
  fillPoly(ctx, [[-22, -86], [-29, -62], [-17, -58], [-10, -86]], tailL, 3.2);
  fillPoly(ctx, [[10, -86], [15, -66], [24, -64], [22, -86]], '#e6bf00', 3.2);

  const sashG = ctx.createLinearGradient(0, -98, 0, -85);
  sashG.addColorStop(0, '#ffe14d');
  sashG.addColorStop(0.55, '#ffd600');
  sashG.addColorStop(1, '#c7a500');
  fillPoly(ctx, [[-27, -98], [27, -98], [28, -85], [-28, -85]], sashG, 3.8);
  strokeLine(ctx, [[-23, -94], [23, -94]], rgba(INK, 0.5), 2.0);
  strokeLine(ctx, [[-19, -89], [19, -89]], rgba('#fff3b0', 0.55), 1.8);

  // --- Arms + hands -------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-28, -144], [-46, -122]], width: 19, color: '#26379c' },
    { pts: [[28, -144], [46, -122]], width: 19, color: '#26379c' },
    { pts: [[-46, -122], [-58, -101]], width: 16, color: '#1a237e' },
    { pts: [[46, -122], [58, -101]], width: 16, color: '#1a237e' },
  ], 4.2);
  strokeLine(ctx, [[-33, -140], [-44, -123]], rgba('#7f9bff', 0.45), 2.4);
  strokeLine(ctx, [[33, -140], [44, -123]], rgba('#7f9bff', 0.45), 2.4);
  inkLine(ctx, [[-64, -105], [-52, -99]], '#ffd600', 3.6, 1.8);
  inkLine(ctx, [[64, -105], [52, -99]], '#ffd600', 3.6, 1.8);

  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.translate(-61, -96);
    inkLimbGroup(ctx, [
      { pts: [[-3, -5], [-8, -13]], width: 4.2, color: '#e0ac7e' },
      { pts: [[0, -6], [0, -15]], width: 4.4, color: '#edbb90' },
      { pts: [[4, -5], [7, -12]], width: 4.2, color: '#e0ac7e' },
    ], 2.2);
    const palm = ctx.createLinearGradient(-8, -8, 8, 8);
    palm.addColorStop(0, '#f6d0ab');
    palm.addColorStop(1, '#c78a60');
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 8, 0, 0, TAU);
    fillPath(ctx, palm, 3.6);
    strokeLine(ctx, [[-3, -2], [3, 1]], rgba(INK, 0.55), 1.8);
    ctx.restore();
  }

  // --- Neck + head --------------------------------------------------------
  fillPoly(ctx, [[-7, -160], [7, -160], [9, -149], [-9, -149]], '#b97a52', 3.2);

  ctx.save();
  ctx.translate(0, -176);

  // Ears.
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 18, -1, 3.6, 6, 0, 0, TAU);
    fillPath(ctx, '#d9a278', 2.8);
  }

  // Face.
  ctx.beginPath();
  ctx.moveTo(-17, -19);
  ctx.bezierCurveTo(-20, -8, -17, 4, -9, 13);
  ctx.quadraticCurveTo(0, 21, 9, 13);
  ctx.bezierCurveTo(17, 4, 20, -8, 17, -19);
  ctx.bezierCurveTo(10, -27, -10, -27, -17, -19);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-14, -24, 12, 18);
  fg.addColorStop(0, '#f4cba6');
  fg.addColorStop(0.55, '#e0ac7e');
  fg.addColorStop(1, '#b97a52');
  fillPath(ctx, fg, 4.2);

  // Swept-back dark hair.
  ctx.beginPath();
  ctx.moveTo(-19, -8);
  ctx.bezierCurveTo(-23, -24, -12, -34, 2, -34);
  ctx.bezierCurveTo(16, -34, 25, -24, 21, -7);
  ctx.bezierCurveTo(18, -16, 12, -22, 4, -23);
  ctx.bezierCurveTo(-4, -20, -12, -15, -19, -8);
  ctx.closePath();
  const hairG = ctx.createLinearGradient(-12, -34, 12, -8);
  hairG.addColorStop(0, '#28324a');
  hairG.addColorStop(1, '#0b0e17');
  fillPath(ctx, hairG, 4.0);
  strokeBezier(ctx, [-10, -28], [-2, -31], [8, -30], [15, -24], rgba('#7f8ea8', 0.45), 2.4);

  // Silver temples.
  fillPoly(ctx, [[-20, -10], [-16, -18], [-12, -12], [-16, -4]], '#aab6c6', 1.8);
  fillPoly(ctx, [[20, -10], [16, -18], [12, -12], [16, -4]], '#aab6c6', 1.8);

  // Face details.
  strokeLine(ctx, [[-12, -7], [-4, -9]], INK, 2.6);
  strokeLine(ctx, [[12, -7], [4, -9]], INK, 2.6);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-8, -3, 2.5, 1.6, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(8, -3, 2.5, 1.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-8.7, -3.6, 0.7, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7.3, -3.6, 0.7, 0, TAU);
  ctx.fill();
  strokeLine(ctx, [[0, -4], [-2, 4], [1, 5]], rgba(INK, 0.65), 1.8);

  // Mustache + pointed goatee.
  strokeBezier(ctx, [-7, 8], [-3, 5], [3, 5], [7, 8], INK, 3.0);
  fillPoly(ctx, [[-6, 10], [0, 22], [6, 10], [0, 12]], '#161a24', 2.2);
  strokeLine(ctx, [[-3, 10], [3, 10]], rgba(INK, 0.8), 1.8);

  ctx.restore();

  // --- Eye of Agamotto ----------------------------------------------------
  inkLine(ctx, [[-19, -147], [-7, -137]], '#ffd600', 1.8, 1.6);
  inkLine(ctx, [[19, -147], [7, -137]], '#ffd600', 1.8, 1.6);
  const amuletPulse = 0.85 + 0.15 * Math.sin(t * 3.2);
  drawGlow(ctx, 0, -128, 27, '#ffd600', 0.36 * amuletPulse);

  const ag = ctx.createRadialGradient(-3, -131, 1, 0, -128, 11);
  ag.addColorStop(0, '#fff3b0');
  ag.addColorStop(0.5, '#ffd600');
  ag.addColorStop(1, '#a87800');
  ctx.beginPath();
  ctx.arc(0, -128, 10.5, 0, TAU);
  fillPath(ctx, ag, 3.2);
  ctx.beginPath();
  ctx.moveTo(-6.5, -128);
  ctx.quadraticCurveTo(0, -134, 6.5, -128);
  ctx.quadraticCurveTo(0, -122, -6.5, -128);
  ctx.closePath();
  fillPath(ctx, '#fffbe6', 2.0);
  ctx.beginPath();
  ctx.arc(0, -128, 2.6, 0, TAU);
  fillPath(ctx, '#ffd600', 1.4);
  ctx.beginPath();
  ctx.arc(0, -128, 1.0, 0, TAU);
  fillPath(ctx, INK, 0);

  // --- Rotating golden mandalas around both palms -------------------------
  drawMandala(ctx, -61, -94, t, 1, 35);
  drawMandala(ctx, 61, -94, t, -1, 35);
}

/* --------------------------------------------------------------------------
   4. THOR — heavy dark plate, winged silver helmet, crackling hammer
   -------------------------------------------------------------------------- */

function drawLightning(ctx, x, y, t, seed, len) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let b = 0; b < 3; b++) {
    const base = -0.9 + b * 1.15 + Math.sin(t * 2.3 + seed + b) * 0.25;
    const pts = [[x, y]];
    let px = x;
    let py = y;
    for (let k = 1; k <= 5; k++) {
      const a = base + Math.sin(t * 9 + seed * 1.7 + b * 2.1 + k * 1.9) * 0.55;
      const step = len / 5;
      px += Math.cos(a) * step + Math.sin(t * 13 + seed + k * 3.1) * 3.2;
      py += Math.sin(a) * step + Math.cos(t * 11 + seed * 2 + k * 2.3) * 3.2;
      pts.push([px, py]);
    }
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = rgba('#00e5ff', 0.28);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = rgba('#d9f8ff', 0.95);
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  for (let j = 0; j < 5; j++) {
    const a = t * 2.6 + j * 1.9 + seed;
    const rr = 20 + 8 * Math.sin(t * 4 + j);
    ctx.fillStyle = rgba('#bff4ff', 0.55 + 0.35 * Math.sin(t * 7 + j));
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7, 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawThor(ctx, ch, t) {
  const sway = Math.sin(t * 1.3 + ch.phase) * 5;
  const sway2 = Math.sin(t * 1.3 + ch.phase + 1.1) * 5;

  // --- Billowing red cape --------------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-34, -170);
  ctx.bezierCurveTo(-58, -168, -74 + sway * 0.4, -132, -80 + sway * 0.9, -92);
  ctx.bezierCurveTo(-84 + sway * 1.2, -66, -72 + sway * 1.6, -40, -86 + sway * 1.8, -18);
  ctx.bezierCurveTo(-62 + sway, -24, -56 + sway * 0.8, -38, -46 + sway * 0.4, -52);
  ctx.lineTo(40, -52);
  ctx.bezierCurveTo(54 + sway2 * 0.6, -44, 68 + sway2, -26, 88 + sway2 * 1.6, -16);
  ctx.bezierCurveTo(82 + sway2 * 1.1, -40, 82 + sway2 * 0.9, -74, 70 + sway2 * 0.5, -112);
  ctx.bezierCurveTo(64, -146, 52, -166, 34, -170);
  ctx.closePath();
  const capeG = ctx.createLinearGradient(-70, -150, 70, -20);
  capeG.addColorStop(0, '#e53935');
  capeG.addColorStop(0.45, '#c62828');
  capeG.addColorStop(1, '#7f1010');
  fillPath(ctx, capeG, 4.5);

  strokeBezier(ctx, [-22, -164], [-48 + sway * 0.3, -120], [-54 + sway * 0.8, -70], [-64 + sway * 1.3, -34], rgba('#6d0c0c', 0.9), 4.4);
  strokeBezier(ctx, [30, -162], [56 + sway2 * 0.3, -120], [60 + sway2 * 0.8, -70], [70 + sway2 * 1.2, -34], rgba('#6d0c0c', 0.9), 4.4);
  strokeBezier(ctx, [-58 + sway * 0.5, -140], [-70 + sway * 0.8, -110], [-74 + sway * 1.1, -82], [-72 + sway * 1.3, -60], rgba('#ff6b6b', 0.4), 2.6);
  strokeBezier(ctx, [58 + sway2 * 0.4, -138], [72 + sway2 * 0.8, -108], [76 + sway2 * 1.1, -78], [74 + sway2 * 1.3, -54], rgba('#ff6b6b', 0.4), 2.6);

  // --- Heavy legs ---------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-22, -98], [-26, -56]], width: 31, color: '#262d3b' },
    { pts: [[22, -98], [26, -56]], width: 31, color: '#262d3b' },
    { pts: [[-26, -58], [-28, -18]], width: 25, color: '#343d50' },
    { pts: [[26, -58], [28, -18]], width: 25, color: '#343d50' },
  ], 4.5);
  strokeLine(ctx, [[-26, -92], [-29, -62]], rgba('#5a6a84', 0.45), 4.0);
  strokeLine(ctx, [[26, -92], [29, -62]], rgba('#5a6a84', 0.45), 4.0);
  strokeLine(ctx, [[-30, -50], [-31, -24]], rgba('#8fa3c0', 0.35), 3.2);
  strokeLine(ctx, [[30, -50], [31, -24]], rgba('#8fa3c0', 0.35), 3.2);

  for (const sd of [-1, 1]) {
    const kx = sd * 26;
    const kg = ctx.createRadialGradient(kx - 5, -61, 2, kx, -56, 16);
    kg.addColorStop(0, '#c3d0e0');
    kg.addColorStop(0.45, '#687890');
    kg.addColorStop(1, '#2b3547');
    ctx.beginPath();
    ctx.ellipse(kx, -56, 15, 13, 0, 0, TAU);
    fillPath(ctx, kg, 3.8);
    ctx.beginPath();
    ctx.ellipse(kx, -56, 7, 6, 0, 0, TAU);
    ctx.strokeStyle = rgba(INK, 0.7);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    strokeLine(ctx, [[kx - 8, -61], [kx - 1, -64]], rgba('#ffffff', 0.4), 2.2);
  }

  const bootL = ctx.createLinearGradient(-46, -14, -8, 2);
  bootL.addColorStop(0, '#3a455b');
  bootL.addColorStop(1, '#141a26');
  fillPoly(ctx, [[-49, -14], [-10, -14], [-4, -2], [-8, 1.5], [-46, 1.5], [-53, -5]], bootL, 4.3);
  fillPoly(ctx, [[9, -14], [49, -14], [54, -5], [50, 1.5], [8, 1.5], [4, -2]], bootL, 4.3);
  strokeLine(ctx, [[-41, -9], [-14, -9]], rgba('#9fb2cc', 0.4), 2.6);
  strokeLine(ctx, [[14, -9], [41, -9]], rgba('#9fb2cc', 0.4), 2.6);
  strokeLine(ctx, [[-8, -12], [-1, -3]], INK, 2.4);
  strokeLine(ctx, [[8, -12], [1, -3]], INK, 2.4);

  // --- Broad armoured torso ----------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-52, -166);
  ctx.quadraticCurveTo(-60, -142, -44, -112);
  ctx.lineTo(-36, -88);
  ctx.lineTo(36, -88);
  ctx.lineTo(44, -112);
  ctx.quadraticCurveTo(60, -142, 52, -166);
  ctx.quadraticCurveTo(0, -177, -52, -166);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-45, -170, 40, -88);
  tg.addColorStop(0, '#5a6982');
  tg.addColorStop(0.45, '#333d50');
  tg.addColorStop(1, '#1b212d');
  fillPath(ctx, tg, 4.6);

  fillPoly(ctx, [[-46, -160], [-14, -168], [-18, -136], [-40, -132]], rgba('#e3edf8', 0.08), 0);
  inkLine(ctx, [[0, -170], [0, -112]], '#5c6c86', 2.2, 2.0);
  strokeLine(ctx, [[-34, -108], [34, -108]], rgba(INK, 0.8), 2.6);
  strokeLine(ctx, [[-32, -98], [32, -98]], rgba(INK, 0.8), 2.6);
  strokeLine(ctx, [[-31, -104], [31, -104]], rgba('#9fb2cc', 0.25), 1.8);
  strokeLine(ctx, [[-30, -94], [30, -94]], rgba('#9fb2cc', 0.25), 1.8);

  // Classic discs on the breastplate.
  for (const [dx, dy] of [[-27, -151], [27, -151], [-27, -129], [27, -129]]) {
    const dg = ctx.createRadialGradient(dx - 4, dy - 4, 1, dx, dy, 12.5);
    dg.addColorStop(0, '#d6e0ec');
    dg.addColorStop(0.45, '#7c8ca4');
    dg.addColorStop(1, '#333e52');
    ctx.beginPath();
    ctx.arc(dx, dy, 11.5, 0, TAU);
    fillPath(ctx, dg, 3.4);
    ctx.beginPath();
    ctx.arc(dx, dy, 5.6, 0, TAU);
    ctx.strokeStyle = rgba(INK, 0.68);
    ctx.lineWidth = 2.0;
    ctx.stroke();
    strokeLine(ctx, [[dx - 6, dy - 6], [dx - 1, dy - 8]], rgba('#ffffff', 0.45), 2.0);
  }

  // Belt + buckle.
  const beltG = ctx.createLinearGradient(0, -91, 0, -77);
  beltG.addColorStop(0, '#4a3623');
  beltG.addColorStop(1, '#2a1e13');
  fillPoly(ctx, [[-38, -91], [38, -91], [36, -77], [-36, -77]], beltG, 4.0);
  for (const bx of [-25, 25]) {
    ctx.beginPath();
    ctx.arc(bx, -84, 3.0, 0, TAU);
    fillPath(ctx, '#c7d3e2', 1.8);
  }
  const bkPts = [];
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + Math.PI / 8;
    bkPts.push([Math.cos(a) * 10, -84 + Math.sin(a) * 10]);
  }
  const bkg = ctx.createLinearGradient(-8, -94, 8, -74);
  bkg.addColorStop(0, '#eef4fa');
  bkg.addColorStop(0.5, '#8fa0b8');
  bkg.addColorStop(1, '#3d4a5f');
  fillPoly(ctx, bkPts, bkg, 3.2);
  ctx.beginPath();
  ctx.arc(0, -84, 3.6, 0, TAU);
  fillPath(ctx, '#ffd600', 1.6);

  // --- Arms, bracers, left fist ------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-50, -156], [-67, -124]], width: 25, color: '#2c3545' },
    { pts: [[50, -156], [67, -124]], width: 25, color: '#2c3545' },
    { pts: [[-67, -124], [-64, -96]], width: 22, color: '#d99b6c' },
    { pts: [[67, -124], [66, -96]], width: 22, color: '#d99b6c' },
  ], 4.3);
  strokeLine(ctx, [[-56, -150], [-65, -127]], rgba('#7e90ac', 0.5), 3.0);
  strokeLine(ctx, [[56, -150], [65, -127]], rgba('#7e90ac', 0.5), 3.0);
  strokeLine(ctx, [[-68, -118], [-65, -100]], rgba('#f6c798', 0.55), 3.4);
  strokeLine(ctx, [[68, -118], [67, -100]], rgba('#f6c798', 0.55), 3.4);

  // Leather bracers.
  const brG = ctx.createLinearGradient(0, -112, 0, -92);
  brG.addColorStop(0, '#5a4029');
  brG.addColorStop(1, '#2e1f13');
  fillPoly(ctx, [[-78, -111], [-57, -107], [-55, -94], [-73, -91]], brG, 3.2);
  fillPoly(ctx, [[78, -111], [57, -107], [55, -94], [73, -91]], brG, 3.2);
  strokeLine(ctx, [[-74, -104], [-58, -101]], '#c7d3e2', 2.2);
  strokeLine(ctx, [[74, -104], [58, -101]], '#c7d3e2', 2.2);

  // Left fist.
  const fistG = ctx.createLinearGradient(-74, -95, -54, -74);
  fistG.addColorStop(0, '#f0bd8c');
  fistG.addColorStop(1, '#b97a4d');
  roundRectPath(ctx, -75, -94, 21, 20, 8);
  fillPath(ctx, fistG, 4.0);
  strokeLine(ctx, [[-72, -86], [-58, -84]], rgba(INK, 0.7), 2.0);
  strokeLine(ctx, [[-71, -80], [-59, -78]], rgba(INK, 0.6), 2.0);

  // --- Pauldrons ----------------------------------------------------------
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-74, -150);
    ctx.quadraticCurveTo(-74, -170, -54, -176);
    ctx.quadraticCurveTo(-34, -179, -25, -164);
    ctx.quadraticCurveTo(-30, -150, -46, -143);
    ctx.closePath();
    const pg = ctx.createLinearGradient(-68, -174, -30, -144);
    pg.addColorStop(0, '#b7c5d8');
    pg.addColorStop(0.45, '#64748c');
    pg.addColorStop(1, '#2c3546');
    fillPath(ctx, pg, 4.4);
    ctx.beginPath();
    ctx.moveTo(-64, -154);
    ctx.quadraticCurveTo(-62, -166, -50, -169);
    ctx.quadraticCurveTo(-38, -170, -33, -162);
    ctx.strokeStyle = rgba(INK, 0.7);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-49, -158, 4.5, 0, TAU);
    fillPath(ctx, '#dbe6f2', 2.0);
    ctx.restore();
  }

  // --- Head: winged silver helmet, blond beard ----------------------------
  ctx.save();
  ctx.translate(0, -190);

  // Hair behind the jaw.
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.bezierCurveTo(-28, 2, -30, 16, -26, 30);
    ctx.bezierCurveTo(-20, 24, -14, 18, -10, 8);
    ctx.closePath();
    const hg = ctx.createLinearGradient(-28, 0, -10, 28);
    hg.addColorStop(0, '#d9a441');
    hg.addColorStop(1, '#9a6a1f');
    fillPath(ctx, hg, 3.6);
    ctx.restore();
  }

  // Face.
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.bezierCurveTo(-20, 4, -15, 16, -6, 22);
  ctx.quadraticCurveTo(0, 26, 6, 22);
  ctx.bezierCurveTo(15, 16, 20, 4, 18, -8);
  ctx.bezierCurveTo(10, -18, -10, -18, -18, -8);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-14, -16, 12, 22);
  fg.addColorStop(0, '#f0bf8f');
  fg.addColorStop(0.55, '#d59a66');
  fg.addColorStop(1, '#a86c3e');
  fillPath(ctx, fg, 4.2);

  // Full golden beard.
  ctx.beginPath();
  ctx.moveTo(-19, 2);
  ctx.bezierCurveTo(-22, 14, -12, 28, 0, 33);
  ctx.bezierCurveTo(12, 28, 22, 14, 19, 2);
  ctx.bezierCurveTo(14, 12, 8, 16, 0, 16);
  ctx.bezierCurveTo(-8, 16, -14, 12, -19, 2);
  ctx.closePath();
  const bdG = ctx.createLinearGradient(-12, 2, 10, 32);
  bdG.addColorStop(0, '#e9bb55');
  bdG.addColorStop(1, '#a97725');
  fillPath(ctx, bdG, 3.8);
  strokeLine(ctx, [[-9, 20], [-5, 27]], rgba('#7a5218', 0.8), 2.0);
  strokeLine(ctx, [[4, 20], [2, 28]], rgba('#7a5218', 0.8), 2.0);
  strokeLine(ctx, [[12, 16], [9, 23]], rgba('#7a5218', 0.8), 2.0);

  // Eyes + brows.
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 8, -2, 3.6, 2.3, 0, 0, TAU);
    fillPath(ctx, '#f7fbff', 1.8);
    ctx.beginPath();
    ctx.arc(sd * 7.4, -2, 1.5, 0, TAU);
    fillPath(ctx, '#1c6fa8', 0);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sd * 7.9, -2.6, 0.6, 0, TAU);
    ctx.fill();
  }
  strokeLine(ctx, [[-14, -7], [-4, -5]], '#8a5a1f', 3.0);
  strokeLine(ctx, [[14, -7], [4, -5]], '#8a5a1f', 3.0);
  strokeLine(ctx, [[0, -4], [-2, 5], [1, 6]], rgba(INK, 0.65), 2.0);

  // Mustache + mouth.
  strokeBezier(ctx, [-11, 10], [-5, 6], [5, 6], [11, 10], INK, 7.0);
  strokeBezier(ctx, [-10, 10], [-5, 7], [5, 7], [10, 10], '#d9a441', 3.6);
  strokeLine(ctx, [[-4, 13], [4, 13]], rgba(INK, 0.82), 2.0);

  // Silver helmet dome.
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.bezierCurveTo(-27, -28, -13, -42, 0, -42);
  ctx.bezierCurveTo(13, -42, 27, -28, 24, -8);
  ctx.bezierCurveTo(16, -20, 8, -23, 0, -23);
  ctx.bezierCurveTo(-8, -23, -16, -20, -24, -8);
  ctx.closePath();
  const domeG = ctx.createLinearGradient(-18, -40, 18, -10);
  domeG.addColorStop(0, '#f4f8fb');
  domeG.addColorStop(0.4, '#b9c6d8');
  domeG.addColorStop(0.8, '#6c7c94');
  domeG.addColorStop(1, '#46536a');
  fillPath(ctx, domeG, 4.3);
  inkLine(ctx, [[0, -41], [0, -24]], '#e6eef6', 2.4, 2.2);
  strokeBezier(ctx, [-16, -30], [-10, -38], [-2, -40], [6, -39], rgba('#ffffff', 0.55), 2.6);

  // Cheek guards.
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    const cg = ctx.createLinearGradient(-24, -10, -14, 8);
    cg.addColorStop(0, '#dfe8f2');
    cg.addColorStop(1, '#7a8aa2');
    fillPoly(ctx, [[-24, -10], [-22, 2], [-16, 8], [-14, -4]], cg, 3.2);
    ctx.restore();
  }

  // Nose guard.
  const ng = ctx.createLinearGradient(-4, -26, 4, -4);
  ng.addColorStop(0, '#f4f8fb');
  ng.addColorStop(1, '#7a8aa2');
  fillPoly(ctx, [[-3, -25], [3, -25], [4, -8], [0, -4], [-4, -8]], ng, 3.0);

  // Rivets.
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sd * 17, -14, 2.0, 0, TAU);
    fillPath(ctx, '#f4f8fb', 1.4);
  }

  // Swept silver wings.
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-20, -14);
    ctx.lineTo(-46, -34);
    ctx.lineTo(-38, -18);
    ctx.lineTo(-58, -12);
    ctx.lineTo(-38, -5);
    ctx.lineTo(-48, 8);
    ctx.lineTo(-24, 2);
    ctx.closePath();
    const wg = ctx.createLinearGradient(-50, -30, -24, 0);
    wg.addColorStop(0, '#f4f8fb');
    wg.addColorStop(0.45, '#b9c6d8');
    wg.addColorStop(1, '#6c7c94');
    fillPath(ctx, wg, 4.0);
    strokeLine(ctx, [[-27, -12], [-42, -22]], rgba(INK, 0.55), 2.0);
    strokeLine(ctx, [[-27, -4], [-44, -10]], rgba(INK, 0.55), 2.0);
    strokeLine(ctx, [[-28, 0], [-40, 2]], rgba(INK, 0.55), 2.0);
    ctx.restore();
  }

  ctx.restore();

  // --- Mjolnir ------------------------------------------------------------
  ctx.save();
  ctx.translate(67, -92);
  ctx.rotate(0.36 + Math.sin(t * 1.5 + ch.phase) * 0.02);

  // Strap loop.
  ctx.beginPath();
  ctx.arc(0, 11, 6, 0, TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.2;
  ctx.stroke();
  ctx.strokeStyle = '#7a4b22';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Leather-wrapped handle.
  roundRectPath(ctx, -5.5, -68, 11, 78, 4);
  const hdG = ctx.createLinearGradient(-5, -68, 5, 10);
  hdG.addColorStop(0, '#b07a45');
  hdG.addColorStop(0.55, '#7a4b22');
  hdG.addColorStop(1, '#4a2b12');
  fillPath(ctx, hdG, 4.0);
  for (let y = -58; y <= 0; y += 9) strokeLine(ctx, [[-5, y], [5, y + 3]], rgba(INK, 0.7), 2.0);
  strokeLine(ctx, [[-2, -62], [-2, -4]], rgba('#e0b07a', 0.35), 1.8);

  // Hammer head.
  roundRectPath(ctx, -29, -98, 58, 35, 5);
  const hhG = ctx.createLinearGradient(-24, -96, 24, -64);
  hhG.addColorStop(0, '#f4f8fb');
  hhG.addColorStop(0.35, '#b9c6d8');
  hhG.addColorStop(0.7, '#7c8ca4');
  hhG.addColorStop(1, '#4a586f');
  fillPath(ctx, hhG, 4.6);
  roundRectPath(ctx, -23, -92, 46, 23, 3);
  ctx.strokeStyle = rgba('#2c3648', 0.9);
  ctx.lineWidth = 2.6;
  ctx.stroke();
  strokeLine(ctx, [[-21, -93], [21, -93]], rgba('#ffffff', 0.55), 2.4);
  strokeLine(ctx, [[-23, -95], [-23, -66]], rgba(INK, 0.55), 2.2);
  strokeLine(ctx, [[23, -95], [23, -66]], rgba(INK, 0.55), 2.2);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sd * 17, -80.5, 2.2, 0, TAU);
    fillPath(ctx, '#eef4fa', 1.4);
  }
  fillPoly(ctx, [[0, -87], [6, -80.5], [0, -74], [-6, -80.5]], '#00e5ff', 2.0);

  ctx.restore();

  // Right hand wraps over the handle.
  const rhG = ctx.createLinearGradient(58, -100, 76, -82);
  rhG.addColorStop(0, '#f0bd8c');
  rhG.addColorStop(1, '#b97a4d');
  roundRectPath(ctx, 58, -100, 19, 19, 7);
  fillPath(ctx, rhG, 3.8);
  strokeLine(ctx, [[61, -93], [74, -91]], INK, 2.0);
  strokeLine(ctx, [[61, -86], [74, -84]], INK, 2.0);

  // --- Electric blue sparks around the hammer head -----------------------
  const sparkPulse = 0.8 + 0.2 * Math.sin(t * 11);
  drawGlow(ctx, 95, -167, 46, '#00e5ff', 0.32 * sparkPulse);
  drawGlow(ctx, 67, -92, 22, '#00e5ff', 0.18);
  drawLightning(ctx, 95, -167, t, 1.3, 34);
}

/* --------------------------------------------------------------------------
   5. SCARLET WITCH — flowing cloak, curved tiara, chaos wisps
   -------------------------------------------------------------------------- */

function drawChaosWisp(ctx, cx, cy, t, dir, seed) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';

  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
  glow.addColorStop(0, rgba('#ff4d8d', 0.34));
  glow.addColorStop(0.45, rgba('#ff1744', 0.14));
  glow.addColorStop(1, rgba('#ff1744', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, TAU);
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const steps = 18;

  for (let k = 0; k < 3; k++) {
    const phase = t * 1.9 * dir + k * TAU / 3 + seed;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const ang = phase + u * 3.8 * dir;
      const rad = 7 + u * 26 + Math.sin(t * 3.2 + k * 2 + u * 5) * 3.5;
      pts.push([
        Math.cos(ang) * rad * 1.05,
        Math.sin(ang) * rad * 0.78 + Math.sin(t * 2.4 + k + u * 4) * 4,
      ]);
    }

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = rgba('#ff1744', 0.22);
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = rgba(k === 1 ? '#ff5c9a' : '#ff2d6f', 0.85);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = rgba('#ffd0e0', 0.75);
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Hot spark at the wisp tip.
    const tip = pts[pts.length - 1];
    ctx.fillStyle = rgba('#ffe3ee', 0.9);
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 2.2, 0, TAU);
    ctx.fill();
  }

  for (let j = 0; j < 6; j++) {
    const a = t * 2.4 * dir + j * 1.1 + seed;
    const rr = 16 + 10 * Math.sin(t * 3 + j);
    ctx.fillStyle = rgba(j % 2 === 0 ? '#ff5c9a' : '#ff1744', 0.6 + 0.3 * Math.sin(t * 6 + j));
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.8, 1.6, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

function drawWanda(ctx, ch, t) {
  const sway = Math.sin(t * 1.35 + ch.phase) * 5;
  const sway2 = Math.sin(t * 1.35 + ch.phase + 1.0) * 5;

  // --- Wide dark crimson cloak -------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-18, -150);
  ctx.bezierCurveTo(-48, -158, -74 + sway * 3, -132, -72 + sway * 6, -86);
  ctx.bezierCurveTo(-70 + sway * 8, -56, -80 + sway * 10, -30, -86 + sway * 12, -8);
  ctx.bezierCurveTo(-66 + sway * 9, -16, -58 + sway * 7, -24, -50 + sway * 6, -34);
  ctx.bezierCurveTo(-48 + sway * 7, -18, -52 + sway * 8, -4, -40 + sway * 8, 4);
  ctx.bezierCurveTo(-32 + sway * 5, -10, -30 + sway * 2, -34, -26, -56);
  ctx.lineTo(26, -56);
  ctx.bezierCurveTo(30 + sway2 * 2, -34, 34 + sway2 * 5, -10, 42 + sway2 * 8, 4);
  ctx.bezierCurveTo(54 + sway2 * 8, -4, 50 + sway2 * 7, -18, 52 + sway2 * 6, -34);
  ctx.bezierCurveTo(60 + sway2 * 7, -24, 68 + sway2 * 9, -16, 88 + sway2 * 12, -8);
  ctx.bezierCurveTo(80 + sway2 * 10, -30, 72 + sway2 * 8, -56, 74 + sway2 * 6, -86);
  ctx.bezierCurveTo(76 + sway2 * 3, -132, 48, -158, 18, -150);
  ctx.closePath();
  const cloakG = ctx.createLinearGradient(-70, -140, 70, 10);
  cloakG.addColorStop(0, '#c2183f');
  cloakG.addColorStop(0.45, '#8e0b2c');
  cloakG.addColorStop(1, '#4d0619');
  fillPath(ctx, cloakG, 4.5);

  // Darker inner folds near the ragged tips.
  ctx.fillStyle = rgba('#2c0310', 0.5);
  ctx.beginPath();
  ctx.moveTo(-50 + sway * 6, -34);
  ctx.bezierCurveTo(-48 + sway * 7, -18, -52 + sway * 8, -4, -40 + sway * 8, 4);
  ctx.bezierCurveTo(-35 + sway * 5, -10, -33 + sway * 3, -24, -34, -38);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(52 + sway2 * 6, -34);
  ctx.bezierCurveTo(54 + sway2 * 7, -18, 50 + sway2 * 7, -4, 42 + sway2 * 8, 4);
  ctx.bezierCurveTo(46 + sway2 * 5, -10, 40 + sway2 * 3, -24, 38, -38);
  ctx.closePath();
  ctx.fill();

  strokeBezier(ctx, [-34, -142], [-54 + sway * 3, -112], [-52 + sway * 6, -72], [-44 + sway * 7, -34], rgba('#3d0414', 0.9), 4.2);
  strokeBezier(ctx, [34, -142], [54 + sway2 * 3, -112], [52 + sway2 * 6, -72], [44 + sway2 * 7, -34], rgba('#3d0414', 0.9), 4.2);
  strokeBezier(ctx, [-50 + sway * 2, -132], [-66 + sway * 4, -108], [-68 + sway * 6, -82], [-64 + sway * 8, -58], rgba('#ff6b8a', 0.4), 2.6);
  strokeBezier(ctx, [50 + sway2 * 2, -132], [66 + sway2 * 4, -108], [68 + sway2 * 6, -82], [64 + sway2 * 8, -58], rgba('#ff6b8a', 0.4), 2.6);
  strokeBezier(ctx, [-62 + sway * 6, -60], [-68 + sway * 8, -40], [-72 + sway * 10, -24], [-74 + sway * 11, -16], rgba('#ff6b8a', 0.3), 2.2);
  strokeBezier(ctx, [62 + sway2 * 6, -60], [68 + sway2 * 8, -40], [72 + sway2 * 10, -24], [74 + sway2 * 11, -16], rgba('#ff6b8a', 0.3), 2.2);

  // --- Legs + pointed boots ------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-12, -90], [-14, -50]], width: 21, color: '#2a0b16' },
    { pts: [[12, -90], [14, -50]], width: 21, color: '#2a0b16' },
    { pts: [[-14, -52], [-17, -12]], width: 18, color: '#7e0b26' },
    { pts: [[14, -52], [17, -12]], width: 18, color: '#7e0b26' },
  ], 4.2);
  strokeLine(ctx, [[-17, -46], [-19, -20]], rgba('#ff6b8a', 0.5), 2.6);
  strokeLine(ctx, [[17, -46], [19, -20]], rgba('#ff6b8a', 0.5), 2.6);

  const bootG = ctx.createLinearGradient(0, -14, 0, 2);
  bootG.addColorStop(0, '#a30f2e');
  bootG.addColorStop(1, '#5b0719');
  fillPoly(ctx, [[-26, -12], [-10, -14], [-3, -2], [-7, 1.5], [-24, 1.5], [-29, -4]], bootG, 3.8);
  fillPoly(ctx, [[10, -14], [26, -12], [29, -4], [24, 1.5], [7, 1.5], [3, -2]], bootG, 3.8);

  // --- Bodice, corset + belt ----------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-24, -143);
  ctx.quadraticCurveTo(-31, -126, -20, -104);
  ctx.lineTo(-18, -88);
  ctx.lineTo(18, -88);
  ctx.lineTo(20, -104);
  ctx.quadraticCurveTo(31, -126, 24, -143);
  ctx.quadraticCurveTo(0, -152, -24, -143);
  ctx.closePath();
  const bodG = ctx.createLinearGradient(-22, -148, 20, -88);
  bodG.addColorStop(0, '#e11d48');
  bodG.addColorStop(0.5, '#a30f2e');
  bodG.addColorStop(1, '#4d0619');
  fillPath(ctx, bodG, 4.3);
  strokeLine(ctx, [[-19, -134], [-14, -112]], rgba('#ff6b8a', 0.45), 2.6);
  strokeLine(ctx, [[19, -134], [14, -112]], rgba('#ff6b8a', 0.45), 2.6);

  // Dark laced corset panel.
  const corG = ctx.createLinearGradient(0, -146, 0, -88);
  corG.addColorStop(0, '#3a0a1c');
  corG.addColorStop(1, '#14040a');
  fillPoly(ctx, [[-10, -146], [10, -146], [8, -100], [0, -88], [-8, -100]], corG, 2.8);
  for (const y of [-131, -119, -107]) {
    strokeLine(ctx, [[-5, y], [5, y + 6]], '#ff8fab', 1.8);
    strokeLine(ctx, [[5, y], [-5, y + 6]], '#ff8fab', 1.8);
  }
  for (const [sx, sy] of [[-7, -140], [7, -140], [0, -94]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8, 0, TAU);
    fillPath(ctx, '#ffd0da', 1.2);
  }

  // Waist belt with diamond clasp.
  const wbG = ctx.createLinearGradient(0, -94, 0, -84);
  wbG.addColorStop(0, '#3a0a1a');
  wbG.addColorStop(1, '#1a050d');
  fillPoly(ctx, [[-21, -94], [21, -94], [20, -84], [-20, -84]], wbG, 3.6);
  fillPoly(ctx, [[0, -96], [8, -89], [0, -82], [-8, -89]], '#ff1744', 2.6);
  ctx.beginPath();
  ctx.arc(0, -89, 1.8, 0, TAU);
  fillPath(ctx, '#ffd0da', 1.0);

  // --- Arms + cuffs -------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-25, -144], [-42, -120]], width: 17, color: '#8e0b2c' },
    { pts: [[25, -144], [42, -120]], width: 17, color: '#8e0b2c' },
    { pts: [[-42, -120], [-57, -112]], width: 14, color: '#3a0a1a' },
    { pts: [[42, -120], [57, -112]], width: 14, color: '#3a0a1a' },
  ], 4.0);
  strokeLine(ctx, [[-31, -140], [-41, -122]], rgba('#ff6b8a', 0.45), 2.4);
  strokeLine(ctx, [[31, -140], [41, -122]], rgba('#ff6b8a', 0.45), 2.4);
  inkLine(ctx, [[-58, -117], [-52, -106]], '#c2183f', 3.2, 1.8);
  inkLine(ctx, [[58, -117], [52, -106]], '#c2183f', 3.2, 1.8);

  // Shoulder mantle draped over the arms.
  ctx.beginPath();
  ctx.moveTo(-38, -150);
  ctx.bezierCurveTo(-28, -160, -10, -157, 0, -149);
  ctx.bezierCurveTo(10, -157, 28, -160, 38, -150);
  ctx.lineTo(32, -132);
  ctx.bezierCurveTo(18, -140, 6, -140, 0, -134);
  ctx.bezierCurveTo(-6, -140, -18, -140, -32, -132);
  ctx.closePath();
  const manG = ctx.createLinearGradient(-34, -156, 30, -134);
  manG.addColorStop(0, '#d81b45');
  manG.addColorStop(0.55, '#8e0b2c');
  manG.addColorStop(1, '#5b0719');
  fillPath(ctx, manG, 4.2);
  strokeBezier(ctx, [-30, -147], [-18, -154], [-6, -151], [0, -146], rgba('#ff8fab', 0.4), 2.4);
  strokeBezier(ctx, [30, -147], [18, -154], [6, -151], [0, -146], rgba('#ff8fab', 0.4), 2.4);

  // Raised cloak collar behind the neck.
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.beginPath();
    ctx.moveTo(-18, -148);
    ctx.quadraticCurveTo(-30, -160, -26, -176);
    ctx.quadraticCurveTo(-14, -168, -6, -154);
    ctx.closePath();
    const colG = ctx.createLinearGradient(-28, -176, -8, -150);
    colG.addColorStop(0, '#d81b45');
    colG.addColorStop(1, '#6d0a22');
    fillPath(ctx, colG, 3.8);
    ctx.restore();
  }

  // --- Open hands ---------------------------------------------------------
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.scale(sd, 1);
    ctx.translate(-61, -110);
    inkLimbGroup(ctx, [
      { pts: [[-4, -3], [-12, -10]], width: 4.4, color: '#f1c7b0' },
      { pts: [[-1, -5], [-5, -15]], width: 4.6, color: '#f8d3bd' },
      { pts: [[3, -4], [2, -14]], width: 4.4, color: '#f1c7b0' },
      { pts: [[5, 0], [13, -4]], width: 4.4, color: '#f1c7b0' },
    ], 2.4);
    const palm = ctx.createLinearGradient(-8, -8, 8, 8);
    palm.addColorStop(0, '#fbe0cf');
    palm.addColorStop(1, '#d9a084');
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 7.5, 0, 0, TAU);
    fillPath(ctx, palm, 3.6);
    strokeLine(ctx, [[-4, -1], [2, 2]], rgba(INK, 0.5), 1.8);
    ctx.restore();
  }

  // --- Hair, face, tiara --------------------------------------------------
  // Long dark auburn hair behind the face.
  ctx.beginPath();
  ctx.moveTo(-26, -188);
  ctx.bezierCurveTo(-33, -168, -37, -150, -32, -136);
  ctx.bezierCurveTo(-22, -140, -16, -150, -12, -160);
  ctx.lineTo(12, -160);
  ctx.bezierCurveTo(16, -150, 22, -140, 32, -136);
  ctx.bezierCurveTo(37, -150, 33, -168, 26, -188);
  ctx.bezierCurveTo(18, -203, -18, -203, -26, -188);
  ctx.closePath();
  const hairG = ctx.createLinearGradient(-24, -198, 24, -138);
  hairG.addColorStop(0, '#6d2029');
  hairG.addColorStop(0.55, '#3d0d15');
  hairG.addColorStop(1, '#1f0509');
  fillPath(ctx, hairG, 4.2);
  strokeBezier(ctx, [-22, -184], [-28, -168], [-29, -154], [-27, -144], rgba('#b04a58', 0.5), 2.6);
  strokeBezier(ctx, [22, -184], [28, -168], [29, -154], [27, -144], rgba('#b04a58', 0.5), 2.6);

  // Face.
  ctx.beginPath();
  ctx.moveTo(-17, -187);
  ctx.bezierCurveTo(-19, -173, -15, -162, -7, -155);
  ctx.quadraticCurveTo(0, -150, 7, -155);
  ctx.bezierCurveTo(15, -162, 19, -173, 17, -187);
  ctx.bezierCurveTo(10, -196, -10, -196, -17, -187);
  ctx.closePath();
  const faceG = ctx.createLinearGradient(-12, -192, 12, -152);
  faceG.addColorStop(0, '#fbe0cf');
  faceG.addColorStop(0.55, '#efc0a6');
  faceG.addColorStop(1, '#c98d72');
  fillPath(ctx, faceG, 4.0);

  // Eyes, brows, nose, lips.
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sd * 3, -176);
    ctx.quadraticCurveTo(sd * 7, -180, sd * 11, -176);
    ctx.quadraticCurveTo(sd * 7, -173, sd * 3, -176);
    ctx.closePath();
    fillPath(ctx, '#1a0b0f', 1.8);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sd * 6.4, -177, 0.9, 0, TAU);
    ctx.fill();
    strokeLine(ctx, [[sd * 12, -178], [sd * 16, -181]], INK, 2.0);
    strokeLine(ctx, [[sd * 3, -184], [sd * 11, -182]], '#3d0d15', 2.4);
  }
  strokeLine(ctx, [[0, -177], [-1, -168], [1, -167]], rgba(INK, 0.55), 1.8);
  ctx.beginPath();
  ctx.moveTo(-5, -162);
  ctx.quadraticCurveTo(0, -165, 5, -162);
  ctx.quadraticCurveTo(0, -157, -5, -162);
  ctx.closePath();
  fillPath(ctx, '#c2183f', 1.6);
  strokeLine(ctx, [[-2, -161], [2, -161]], rgba('#ffd0da', 0.6), 1.2);

  // Sharp curved scarlet tiara.
  ctx.beginPath();
  ctx.moveTo(-26, -183);
  ctx.bezierCurveTo(-38, -187, -43, -200, -37, -213);
  ctx.bezierCurveTo(-28, -209, -22, -202, -18, -194);
  ctx.quadraticCurveTo(0, -187, 18, -194);
  ctx.bezierCurveTo(22, -202, 28, -209, 37, -213);
  ctx.bezierCurveTo(43, -200, 38, -187, 26, -183);
  ctx.bezierCurveTo(18, -189, 8, -191, 0, -191);
  ctx.bezierCurveTo(-8, -191, -18, -189, -26, -183);
  ctx.closePath();
  const tiG = ctx.createLinearGradient(-36, -210, 34, -184);
  tiG.addColorStop(0, '#ff6b85');
  tiG.addColorStop(0.4, '#ff1744');
  tiG.addColorStop(1, '#b30f2e');
  fillPath(ctx, tiG, 4.2);
  strokeBezier(ctx, [-34, -207], [-36, -198], [-32, -190], [-26, -186], rgba('#ffd0da', 0.55), 2.2);
  strokeBezier(ctx, [34, -207], [36, -198], [32, -190], [26, -186], rgba('#ffd0da', 0.55), 2.2);
  fillPoly(ctx, [[0, -197], [5, -191], [0, -185], [-5, -191]], '#ffd600', 2.0);
  ctx.beginPath();
  ctx.arc(-1, -192, 1.1, 0, TAU);
  ctx.fillStyle = '#fff7c2';
  ctx.fill();

  // --- Swirling red-magenta chaos wisps around both palms ----------------
  drawChaosWisp(ctx, -61, -110, t, 1, 0.7);
  drawChaosWisp(ctx, 61, -110, t, -1, 2.3);
}

/* --------------------------------------------------------------------------
   6. REED RICHARDS — sleek blue suit, silver temples, elastic arm segments
   -------------------------------------------------------------------------- */

function cubicSample(p0, p1, p2, p3, steps = 14) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const u = 1 - i / steps;
    const a = u * u * u;
    const b = 3 * u * u * (i / steps);
    const c = 3 * u * (i / steps) * (i / steps);
    const d = (i / steps) ** 3;
    pts.push([
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    ]);
  }
  return pts;
}

function strokeSmooth(ctx, pts, color, width, cap = 'round') {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawArmBand(ctx, pts, idx, color, width = 4.6, half = 10.5) {
  const p = pts[idx];
  const q = pts[Math.min(idx + 1, pts.length - 1)];
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  strokeLine(ctx, [[p[0] - nx * half, p[1] - ny * half], [p[0] + nx * half, p[1] + ny * half]], INK, width + 4.2);
  strokeLine(ctx, [[p[0] - nx * half, p[1] - ny * half], [p[0] + nx * half, p[1] + ny * half]], color, width);
}

function drawElasticGlove(ctx, pts) {
  const p = pts[pts.length - 1];
  const q = pts[pts.length - 3];
  const ang = Math.atan2(p[1] - q[1], p[0] - q[0]);
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(ang);

  inkLimbGroup(ctx, [
    { pts: [[12, -6], [24, -8]], width: 5.0, color: '#e8eef7' },
    { pts: [[13, 0], [26, 0]], width: 5.2, color: '#f4f8fc' },
    { pts: [[12, 6], [23, 8]], width: 5.0, color: '#e8eef7' },
    { pts: [[4, -7], [10, -15]], width: 5.0, color: '#e8eef7' },
  ], 2.6);

  const gg = ctx.createLinearGradient(-5, -9, 16, 9);
  gg.addColorStop(0, '#ffffff');
  gg.addColorStop(0.6, '#dbe5f1');
  gg.addColorStop(1, '#a8b8cf');
  roundRectPath(ctx, -5, -9, 21, 18, 7);
  fillPath(ctx, gg, 3.8);
  strokeLine(ctx, [[0, -4], [11, -4]], rgba('#8ea0bb', 0.7), 1.8);
  ctx.restore();
}

function drawReed(ctx, ch, t) {
  // Two arcs per arm, gently springing out of phase.
  const sA = Math.sin(t * 1.8 + ch.phase) * 4.5 + Math.sin(t * 3.1 + ch.phase * 1.7) * 1.8;
  const sB = Math.sin(t * 1.8 + ch.phase + 1.1) * 4.5 + Math.sin(t * 3.1 + ch.phase * 1.7 + 0.8) * 1.8;
  const sC = Math.sin(t * 1.8 + ch.phase + 2.2) * 4.0;
  const sD = Math.sin(t * 1.8 + ch.phase + 3.0) * 4.0;

  const l1 = cubicSample([-27, -152], [-62, -164 + sA], [-100, -136 - sA], [-82, -102 + sB]);
  const l2 = cubicSample([-82, -102 + sB], [-72, -82 - sB], [-102, -62 + sC], [-80 + sC * 0.4, -48 + sD]);
  const leftPts = l1.concat(l2.slice(1));

  const r1 = cubicSample([27, -152], [62, -146 + sB], [100, -112 - sA], [82, -78 + sC]);
  const r2 = cubicSample([82, -78 + sC], [72, -58 - sC], [100, -36 + sD], [80 - sD * 0.4, -34 + sA]);
  const rightPts = r1.concat(r2.slice(1));

  // --- Elastic arms (behind the torso) ------------------------------------
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pts of [leftPts, rightPts]) strokeSmooth(ctx, pts, INK, 19 + 4.2 * 2);
  for (const pts of [leftPts, rightPts]) strokeSmooth(ctx, pts, '#142a7a', 19);
  for (const pts of [leftPts, rightPts]) strokeSmooth(ctx, pts, rgba('#6f8fe8', 0.32), 4.2);
  ctx.restore();

  for (const pts of [leftPts, rightPts]) {
    drawArmBand(ctx, pts, 14, '#e8f0ff', 4.6, 10.5);
    drawArmBand(ctx, pts, pts.length - 4, '#e8f0ff', 4.6, 10.5);
  }
  drawElasticGlove(ctx, leftPts);
  drawElasticGlove(ctx, rightPts);

  // --- Legs + boots -------------------------------------------------------
  inkLimbGroup(ctx, [
    { pts: [[-15, -96], [-18, -54]], width: 24, color: '#142a7a' },
    { pts: [[15, -96], [18, -54]], width: 24, color: '#142a7a' },
    { pts: [[-18, -56], [-20, -16]], width: 20, color: '#1b3a9e' },
    { pts: [[18, -56], [20, -16]], width: 20, color: '#1b3a9e' },
  ], 4.2);
  strokeLine(ctx, [[-24, -92], [-27, -58]], rgba('#e8f0ff', 0.85), 2.8);
  strokeLine(ctx, [[24, -92], [27, -58]], rgba('#e8f0ff', 0.85), 2.8);
  strokeLine(ctx, [[-26, -52], [-27, -22]], rgba('#e8f0ff', 0.85), 2.8);
  strokeLine(ctx, [[26, -52], [27, -22]], rgba('#e8f0ff', 0.85), 2.8);

  const bootG = ctx.createLinearGradient(0, -15, 0, 2);
  bootG.addColorStop(0, '#1b3a9e');
  bootG.addColorStop(1, '#050b22');
  fillPoly(ctx, [[-31, -14], [-10, -14], [-4, -2], [-8, 1.5], [-30, 1.5], [-35, -5]], bootG, 4.0);
  fillPoly(ctx, [[10, -14], [31, -14], [35, -5], [30, 1.5], [8, 1.5], [4, -2]], bootG, 4.0);
  strokeLine(ctx, [[-29, -11], [-11, -11]], '#e8f0ff', 2.6);
  strokeLine(ctx, [[29, -11], [11, -11]], '#e8f0ff', 2.6);
  strokeLine(ctx, [[-8, -12], [-2, -3]], INK, 2.2);
  strokeLine(ctx, [[8, -12], [2, -3]], INK, 2.2);

  // --- Pelvis + white belt ------------------------------------------------
  const pvG = ctx.createLinearGradient(0, -102, 0, -76);
  pvG.addColorStop(0, '#2246b0');
  pvG.addColorStop(0.55, '#142a7a');
  pvG.addColorStop(1, '#0a1540');
  fillPoly(ctx, [[-22, -100], [22, -100], [24, -86], [0, -78], [-24, -86]], pvG, 4.2);
  fillPoly(ctx, [[-23, -97], [23, -97], [22, -88], [-22, -88]], '#e8f0ff', 3.4);
  fillPoly(ctx, [[-5, -96], [5, -96], [5, -89], [-5, -89]], '#142a7a', 2.0);

  // --- Sleek torso --------------------------------------------------------
  ctx.beginPath();
  ctx.moveTo(-28, -155);
  ctx.quadraticCurveTo(-33, -138, -24, -118);
  ctx.lineTo(-20, -98);
  ctx.lineTo(20, -98);
  ctx.lineTo(24, -118);
  ctx.quadraticCurveTo(33, -138, 28, -155);
  ctx.quadraticCurveTo(0, -164, -28, -155);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-24, -158, 24, -98);
  tg.addColorStop(0, '#2b4fc4');
  tg.addColorStop(0.5, '#142a7a');
  tg.addColorStop(1, '#0b1848');
  fillPath(ctx, tg, 4.4);

  fillPoly(ctx, [[-27, -151], [-23, -151], [-17, -100], [-20, -100]], '#e8f0ff', 2.0);
  fillPoly(ctx, [[27, -151], [23, -151], [17, -100], [20, -100]], '#e8f0ff', 2.0);
  strokeLine(ctx, [[-20, -143], [-13, -106]], rgba('#7f9bff', 0.42), 2.4);
  strokeLine(ctx, [[20, -143], [13, -106]], rgba('#7f9bff', 0.42), 2.4);

  inkLine(ctx, [[-22, -153], [-9, -140]], '#e8f0ff', 3.0, 2.0);
  inkLine(ctx, [[22, -153], [9, -140]], '#e8f0ff', 3.0, 2.0);

  // Circular "4" emblem.
  const eg = ctx.createRadialGradient(-4, -135, 2, 0, -131, 14);
  eg.addColorStop(0, '#ffffff');
  eg.addColorStop(1, '#c2d0e2');
  ctx.beginPath();
  ctx.arc(0, -131, 13, 0, TAU);
  fillPath(ctx, eg, 3.4);
  ctx.save();
  ctx.font = `900 18px ${FONT_HUD}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#142a7a';
  ctx.fillText('4', 0, -130);
  ctx.restore();

  // --- Neck + head --------------------------------------------------------
  fillPoly(ctx, [[-7, -162], [7, -162], [8, -152], [-8, -152]], '#c98d72', 3.2);

  ctx.save();
  ctx.translate(0, -176);

  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 17.5, -1, 3.6, 6, 0, 0, TAU);
    fillPath(ctx, '#d9a57f', 2.8);
  }

  ctx.beginPath();
  ctx.moveTo(-16, -18);
  ctx.bezierCurveTo(-19, -6, -16, 6, -8, 14);
  ctx.quadraticCurveTo(0, 20, 8, 14);
  ctx.bezierCurveTo(16, 6, 19, -6, 16, -18);
  ctx.bezierCurveTo(9, -26, -9, -26, -16, -18);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-12, -22, 12, 18);
  fg.addColorStop(0, '#f4cba6');
  fg.addColorStop(0.55, '#d9a57f');
  fg.addColorStop(1, '#b07a55');
  fillPath(ctx, fg, 4.1);

  // Neat brown hair, side part.
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.bezierCurveTo(-22, -24, -12, -34, 2, -34);
  ctx.bezierCurveTo(16, -34, 24, -24, 20, -6);
  ctx.bezierCurveTo(17, -15, 12, -21, 5, -22);
  ctx.bezierCurveTo(-2, -18, -10, -14, -18, -8);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-14, -34, 14, -6);
  hg.addColorStop(0, '#7b5746');
  hg.addColorStop(1, '#3e2a22');
  fillPath(ctx, hg, 4.0);
  strokeBezier(ctx, [-10, -28], [-2, -31], [8, -30], [15, -23], rgba('#c59a7a', 0.5), 2.4);

  // Silver temples + a silver streak at the part.
  for (const sd of [-1, 1]) {
    const sg = ctx.createLinearGradient(sd * 11, -19, sd * 19, -3);
    sg.addColorStop(0, '#eef3f8');
    sg.addColorStop(1, '#9aa7b8');
    fillPoly(ctx, [[sd * 19, -10], [sd * 15, -19], [sd * 11, -12], [sd * 15, -3]], sg, 2.0);
  }
  strokeLine(ctx, [[-6, -29], [-9, -20]], rgba('#dbe4ee', 0.65), 2.4);

  // Face details.
  strokeLine(ctx, [[-11, -7], [-3, -9]], '#3e2a22', 2.6);
  strokeLine(ctx, [[11, -7], [3, -9]], '#3e2a22', 2.6);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 7, -3, 2.5, 1.6, 0, 0, TAU);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sd * 6.3, -3.6, 0.7, 0, TAU);
    ctx.fill();
  }
  strokeLine(ctx, [[0, -4], [-2, 4], [1, 5]], rgba(INK, 0.6), 1.8);
  strokeBezier(ctx, [-5, 9], [-2, 12], [2, 12], [5, 9], rgba(INK, 0.8), 2.0);

  ctx.restore();
}

/* --------------------------------------------------------------------------
   Public character draw + floating labels
   -------------------------------------------------------------------------- */

const DRAWERS = {
  doom: drawDoom,
  spider: drawSpider,
  strange: drawStrange,
  thor: drawThor,
  wanda: drawWanda,
  reed: drawReed,
};

export function drawCharacter(ctx, ch, t, dt) {
  // Gameplay enemies carry a numeric entity id, so fall back to their hero type.
  const draw = DRAWERS[ch.id] || DRAWERS[ch.type] || DRAWERS[ch.heroId];
  if (!draw) return;
  const breathe = Math.sin(t * 2.1 + ch.phase);

  // Unified 0.83x character scale. Line widths inside every drawer scale with
  // the context, so the thick #090a0f comic ink stays crisp and proportional.
  const ds = actorScale(ch);
  ctx.save();
  ctx.translate(ch.x, ch.y);
  ctx.scale(ds, ds);
  // Squash / stretch breathing, anchored at the feet.
  ctx.scale(1 - breathe * 0.011, 1 + breathe * 0.015);
  draw(ctx, ch, t, dt);
  ctx.restore();
}

/** Small skewed nameplate hovering just below each character. */
export function drawCharacterLabel(ctx, ch, t) {
  const vs = actorScale(ch);
  const compact = vs < 0.56;
  const fontSize = compact ? 9.5 : 11;
  const font = `900 ${fontSize}px ${FONT_HUD}`;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tw = ctx.measureText(ch.name).width;
  const extra = ch.id === 'doom' ? 20 : 0;
  const padL = 14;
  const padR = 10;
  const h = compact ? 19 : 22;
  const w = tw + padL + padR + extra;
  const bob = Math.sin(t * 1.7 + ch.phase) * 1.6;
  const y = ch.y + 15 + 9 * vs + bob;

  ctx.translate(ch.x, y);
  ctx.transform(1, 0, -0.105, 1, 0, 0);

  // Hard offset shadow, then ink plate.
  ctx.fillStyle = rgba(INK, 0.95);
  ctx.fillRect(-w / 2 + 3.5, 3.5, w, h);
  ctx.fillStyle = rgba('#11141c', 0.93);
  ctx.fillRect(-w / 2, 0, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-w / 2, 0, w, h);

  // Accent bar + subtle top highlight.
  ctx.fillStyle = ch.accent;
  ctx.fillRect(-w / 2 + 3, 3.5, 4, h - 7);
  ctx.fillStyle = rgba('#ffffff', 0.07);
  ctx.fillRect(-w / 2 + 9.5, 2.2, w - 13, 1.5);

  ctx.fillStyle = '#eef2f7';
  ctx.fillText(ch.name, ch.id === 'doom' ? -8 : 2, h / 2 + 0.5);

  if (ch.id === 'doom') {
    ctx.font = `900 ${fontSize - 1}px ${FONT_HUD}`;
    ctx.fillStyle = ch.accent;
    ctx.fillText('P1', w / 2 - 14, h / 2 + 0.5);
  }

  ctx.restore();
}

