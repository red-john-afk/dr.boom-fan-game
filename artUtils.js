/* ==========================================================================
   DOOM'S CAMPAIGN — Dark Comic Noir procedural art primitives
   Reusable helpers shared by every character, ally, and VFX drawer:
   - pre-baked additive glow stamps (NO per-frame ctx.shadowBlur)
   - Ben-Day halftone clipped fills
   - Mignola-style ink hatching
   - variable-weight ink (outer silhouette vs interior seams)
   - 3-tone cel shading: base, clipped hard shadow, rim arc, specular pills
   - tapered articulated limbs + multi-segment flowing ribbons
   ========================================================================== */

export const INK = '#090a0f';
export const TAU = Math.PI * 2;

export function rgba(hex, alpha) {
  if (hex[0] !== '#') return hex;
  const n = parseInt(hex.slice(1), 16);
  if (hex.length === 4) {
    const r = parseInt(hex[1] + hex[1], 16);
    const g = parseInt(hex[2] + hex[2], 16);
    const b = parseInt(hex[3] + hex[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/* --------------------------------------------------------------------------
   Pre-baked additive glow stamps
   -------------------------------------------------------------------------- */

const GLOW_SIZE = 128;
const glowCache = new Map();

/** Build (once) a 128px soft radial glow stamp for a color. */
export function getGlowStamp(color) {
  let stamp = glowCache.get(color);
  if (stamp) return stamp;
  const c = document.createElement('canvas');
  c.width = GLOW_SIZE;
  c.height = GLOW_SIZE;
  const g = c.getContext('2d');
  const r = GLOW_SIZE / 2;
  const grd = g.createRadialGradient(r, r, 0, r, r, r);
  grd.addColorStop(0, rgba('#ffffff', 0.95));
  grd.addColorStop(0.16, rgba(color, 0.9));
  grd.addColorStop(0.42, rgba(color, 0.42));
  grd.addColorStop(0.72, rgba(color, 0.1));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  glowCache.set(color, c);
  return c;
}

/** Cheap cached additive bloom. radius is the visible halo radius. */
export function glow(ctx, x, y, radius, color, alpha = 1) {
  if (alpha <= 0.004 || radius <= 0) return;
  const stamp = getGlowStamp(color);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

/** Tiny glowing eye / core slits with ink socket. */
export function glowSlit(ctx, x, y, w, h, color, alpha = 1) {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(x, y, w + 1.3, h + 1.1, -0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, -0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.25, y - h * 0.25, w * 0.34, h * 0.34, -0.12, 0, TAU);
  ctx.fill();
  ctx.restore();
  glow(ctx, x, y, Math.max(w, h) * 5.5, color, 0.55 * alpha);
}

/* --------------------------------------------------------------------------
   Variable-weight ink + cel shading
   -------------------------------------------------------------------------- */

/** Fill a shape with a crisp outer ink silhouette. pathFn builds the path. */
export function inkFill(ctx, pathFn, fill, { lw = 2.8, stroke = INK, join = 'round' } = {}) {
  ctx.beginPath();
  pathFn(ctx);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineJoin = join;
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** Interior costume seam / bevel / fold line (thin, never heavier than the silhouette). */
export function seam(ctx, pathFn, color = INK, lw = 1.2, alpha = 0.85) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  pathFn(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Clip to pathFn and let drawShadow paint a hard-edged dark polygon. */
export function shade(ctx, clipFn, drawShadow) {
  ctx.save();
  ctx.beginPath();
  clipFn(ctx);
  ctx.clip();
  drawShadow(ctx);
  ctx.restore();
}

/** Ben-Day halftone dots clipped inside a shape. bounds = {x,y,w,h}. */
export function halftone(ctx, pathFn, bounds, { color = '#04050a', alpha = 0.18, spacing = 5.5, angle = -0.42, minR = 0.28 } = {}) {
  const { x, y, w, h } = bounds;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const ext = Math.hypot(w, h) * 0.5 + spacing;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  ctx.save();
  if (pathFn) {
    ctx.beginPath();
    pathFn(ctx);
    ctx.clip();
  }
  ctx.fillStyle = rgba(color, alpha);
  for (let gy = -ext; gy <= ext; gy += spacing) {
    for (let gx = -ext; gx <= ext; gx += spacing) {
      const px = cx + gx * ca - gy * sa;
      const py = cy + gx * sa + gy * ca;
      if (px < x - spacing || px > x + w + spacing || py < y - spacing || py > y + h + spacing) continue;
      // Dots grow toward the lower-right shadow side.
      const bias = 0.55 + 0.45 * Math.max(0, Math.min(1, ((px - x) / Math.max(1, w)) * 0.6 + ((py - y) / Math.max(1, h)) * 0.6));
      ctx.beginPath();
      ctx.arc(px, py, spacing * minR * bias, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Crisp diagonal comic ink hatch lines clipped inside a shape. */
export function hatch(ctx, pathFn, bounds, { color = '#04050a', alpha = 0.46, gap = 5, lw = 1.1, angle = -0.72 } = {}) {
  const { x, y, w, h } = bounds;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const ext = Math.hypot(w, h) * 0.5 + gap;
  ctx.save();
  ctx.beginPath();
  pathFn(ctx);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let l = -ext; l <= ext; l += gap) {
    ctx.moveTo(-ext, l);
    ctx.lineTo(ext, l);
  }
  ctx.stroke();
  ctx.restore();
}

/** 3-tone cel fill: base + hard clipped core shadow polygon + optional halftone + hatch. */
export function cel(ctx, pathFn, bounds, { base, shadow = '#05060a', shadowAlpha = 0.42, shadowFn = null, dots = true, lines = true, lw = 2.8, ink = INK, dotAlpha = 0.16, hatchAlpha = 0.42 } = {}) {
  inkFill(ctx, pathFn, base, { lw, stroke: ink });
  if (shadowFn || shadowAlpha > 0) {
    shade(ctx, pathFn, (c) => {
      if (shadowFn) {
        c.beginPath();
        shadowFn(c);
        c.fillStyle = rgba(shadow, shadowAlpha);
        c.fill();
      } else {
        // Default hard lower-right wedge.
        c.beginPath();
        c.moveTo(bounds.x, bounds.y + bounds.h * 0.5);
        c.lineTo(bounds.x + bounds.w * 0.55, bounds.y + bounds.h * 0.34);
        c.lineTo(bounds.x + bounds.w, bounds.y + bounds.h * 0.6);
        c.lineTo(bounds.x + bounds.w, bounds.y + bounds.h);
        c.lineTo(bounds.x + bounds.w * 0.25, bounds.y + bounds.h);
        c.closePath();
        c.fillStyle = rgba(shadow, shadowAlpha);
        c.fill();
      }
      if (dots) halftone(c, null, bounds, { alpha: dotAlpha, spacing: Math.max(4.4, Math.min(6.5, bounds.w / 5)) });
    });
  }
  if (lines) {
    shade(ctx, pathFn, (c) => {
      const b = { x: bounds.x + bounds.w * 0.42, y: bounds.y + bounds.h * 0.42, w: bounds.w * 0.6, h: bounds.h * 0.6 };
      c.beginPath();
      c.rect(b.x, b.y, b.w, b.h);
      c.fillStyle = 'rgba(4,5,10,0.0)';
      hatch(c, () => c.rect(b.x, b.y, b.w, b.h), b, { alpha: hatchAlpha });
    });
    // subtle re-ink of the silhouette so the hatch never softens the edge
    seam(ctx, pathFn, ink, lw * 0.92, 1);
  }
}

/** Clipped ink hatch for an arbitrary shadow wedge inside a shape. */
export function hatchWedge(ctx, clipFn, wedgeFn, bounds, opts) {
  shade(ctx, clipFn, (c) => {
    c.beginPath();
    wedgeFn(c);
    c.closePath();
    c.save();
    c.clip();
    hatch(c, () => c.rect(bounds.x, bounds.y, bounds.w, bounds.h), bounds, opts);
    c.restore();
  });
}

/** Specular highlight pill on metal / glass. */
export function spec(ctx, x, y, len, w, rot = -0.5, alpha = 0.85) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = rgba('#ffffff', alpha);
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, -w * 0.5);
  ctx.quadraticCurveTo(0, -w * 0.72, len * 0.5, -w * 0.25);
  ctx.quadraticCurveTo(len * 0.62, 0, len * 0.5, w * 0.25);
  ctx.quadraticCurveTo(0, w * 0.62, -len * 0.5, w * 0.42);
  ctx.quadraticCurveTo(-len * 0.64, 0, -len * 0.5, -w * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Secondary rim-light arc. */
export function rim(ctx, x, y, r, a0, a1, color, lw = 2.2, alpha = 0.85) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

/* --------------------------------------------------------------------------
   Articulated tapered limbs + flowing ribbons + comic stars
   -------------------------------------------------------------------------- */

/**
 * Muscular tapered limb: quadratic spine from (x0,y0) to (x1,y1) with a
 * mid control offset (mx,my). Width tapers w0 -> w1; rounded cap on the far end.
 */
export function limb(ctx, x0, y0, x1, y1, mx, my, w0, w1, fill, { ink = 3, rimColor = null, rimAlpha = 0.55, seamColor = null } = {}) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const cxp = (x0 + x1) * 0.5 + (mx || 0);
  const cyp = (y0 + y1) * 0.5 + (my || 0);
  const midS = 0.5;
  const midX = (1 - midS) * (1 - midS) * x0 + 2 * (1 - midS) * midS * cxp + midS * midS * x1;
  const midY = (1 - midS) * (1 - midS) * y0 + 2 * (1 - midS) * midS * cyp + midS * midS * y1;
  const mw = (w0 + w1) * 0.5 * 1.06;
  const p0a = [x0 + nx * w0 * 0.5, y0 + ny * w0 * 0.5];
  const p1a = [x1 + nx * w1 * 0.5, y1 + ny * w1 * 0.5];
  const p0b = [x0 - nx * w0 * 0.5, y0 - ny * w0 * 0.5];
  const p1b = [x1 - nx * w1 * 0.5, y1 - ny * w1 * 0.5];
  ctx.beginPath();
  ctx.moveTo(p0a[0], p0a[1]);
  ctx.quadraticCurveTo(midX + nx * mw * 0.5, midY + ny * mw * 0.5, p1a[0], p1a[1]);
  ctx.lineTo(p1b[0], p1b[1]);
  ctx.quadraticCurveTo(midX - nx * mw * 0.5, midY - ny * mw * 0.5, p0b[0], p0b[1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (ink > 0) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = ink;
    ctx.stroke();
  }
  if (rimColor) {
    ctx.save();
    ctx.strokeStyle = rimColor;
    ctx.globalAlpha *= rimAlpha;
    ctx.lineWidth = Math.max(1.4, w1 * 0.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + nx * w0 * 0.28 - dx * 0.06, y0 + ny * w0 * 0.28 - dy * 0.06);
    ctx.quadraticCurveTo(midX + nx * mw * 0.3, midY + ny * mw * 0.3, x1 + nx * w1 * 0.26, y1 + ny * w1 * 0.26);
    ctx.stroke();
    ctx.restore();
  }
  if (seamColor) {
    ctx.save();
    ctx.strokeStyle = seamColor;
    ctx.globalAlpha *= 0.65;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 - nx * w0 * 0.16, y0 - ny * w0 * 0.16);
    ctx.quadraticCurveTo(midX - nx * mw * 0.1, midY - ny * mw * 0.1, x1 - nx * w1 * 0.05, y1 - ny * w1 * 0.05);
    ctx.stroke();
    ctx.restore();
  }
}

/** Weighted joints for shoulders / knees / hands. */
export function joint(ctx, x, y, r, fill, { ink = 2.4, gem = null, glowCol = null, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.stroke();
  if (gem) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.45, 0, TAU);
    ctx.fillStyle = gem;
    ctx.fill();
  }
  ctx.restore();
  if (glowCol) glow(ctx, x, y, r * 2.6, glowCol, 0.6 * alpha);
}

/**
 * Multi-node cloth ribbon (capes, coat tails, sash tails, scarves).
 * pts: array of {x,y} from anchor to tip. Renders outer cloth, dark inner
 * lining edge, metallic trim, and tattered hem notches.
 */
export function ribbon(ctx, pts, {
  width = 26, taper = 0.25, outer = '#0d3b2b', inner = '#06161a', trim = null,
  ink = 2.8, tatter = 3, notch = 6, alpha = 1, flowT = 0, flowAmp = 0,
} = {}) {
  const n = pts.length;
  if (n < 2) return;
  const L = [];
  const R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dl = Math.hypot(dx, dy) || 1;
    const nx = -dy / dl;
    const ny = dx / dl;
    const u = i / (n - 1);
    const hw = width * 0.5 * (1 - (1 - taper) * u) * (0.86 + 0.14 * Math.sin(i * 1.7));
    L.push([p.x + nx * hw, p.y + ny * hw]);
    R.push([p.x - nx * hw, p.y - ny * hw]);
  }
  // Tattered hem: alternate notches between the two hem corners.
  const last = pts[n - 1];
  const prev = pts[n - 2];
  const tx = last.x - prev.x;
  const ty = last.y - prev.y;
  const tl = Math.hypot(tx, ty) || 1;
  const ux = tx / tl;
  const uy = ty / tl;
  const hwTip = Math.hypot((L[n - 1][0] - R[n - 1][0]) * 0.5, (L[n - 1][1] - R[n - 1][1]) * 0.5);

  const trace = (c) => {
    c.beginPath();
    c.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) c.lineTo(L[i][0], L[i][1]);
    if (tatter > 0) {
      for (let k = 1; k <= tatter * 2; k++) {
        const u = k / (tatter * 2 + 1);
        const px = L[n - 1][0] + (R[n - 1][0] - L[n - 1][0]) * u;
        const py = L[n - 1][1] + (R[n - 1][1] - L[n - 1][1]) * u;
        const back = k % 2 === 1 ? notch : -notch * 0.35;
        c.lineTo(px + ux * back, py + uy * back);
      }
    }
    for (let i = n - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
    c.closePath();
  };

  ctx.save();
  ctx.globalAlpha *= alpha;
  trace(ctx);
  ctx.fillStyle = outer;
  ctx.fill();

  // Dark inner lining along one edge + folds.
  ctx.save();
  trace(ctx);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(R[0][0], R[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(R[i][0] + (L[i][0] - R[i][0]) * 0.38, R[i][1] + (L[i][1] - R[i][1]) * 0.38);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
  ctx.fillStyle = rgba(inner, 0.92);
  ctx.fill();
  // Fold lines along the spine.
  ctx.strokeStyle = rgba(INK, 0.55);
  ctx.lineWidth = 1.1;
  for (let f = 0; f < 2; f++) {
    const k = f === 0 ? 0.18 : 0.62;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const px = L[i][0] + (R[i][0] - L[i][0]) * k;
      const py = L[i][1] + (R[i][1] - L[i][1]) * k;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Halftone on the shaded half.
  ctx.fillStyle = 'rgba(3,4,8,0.16)';
  for (let i = 1; i < n; i += 2) {
    const p = pts[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.8, hwTip * 0.09), 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  if (trim) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const px = L[i][0] + (R[i][0] - L[i][0]) * (0.08 + 0.84 * 0);
      ctx.beginPath();
      ctx.arc(px, L[i][1], 0.1, 0, TAU);
    }
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const px = L[i][0] * 0.86 + R[i][0] * 0.14;
      const py = L[i][1] * 0.86 + R[i][1] * 0.14;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  trace(ctx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = ink;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Build a flowing node chain with velocity drag + sine whip. */
export function ribbonChain(ax, ay, dirX, dirY, len, segs, t, phase, whip = 1, flare = 0) {
  const pts = [];
  const nx = -dirY;
  const ny = dirX;
  for (let i = 0; i < segs; i++) {
    const u = i / (segs - 1);
    const wave = Math.sin(t * 3.4 + phase - u * 3.2) * whip * 10 * u;
    const lift = flare * 26 * u * u;
    pts.push({
      x: ax + dirX * len * u + nx * wave + dirX * lift,
      y: ay + dirY * len * u + ny * wave + dirY * lift,
    });
  }
  return pts;
}

/** Jagged comic energy star / muzzle flash. */
export function starBurst(ctx, x, y, r, points = 6, inner = 0.36, rot = 0, fill = '#fff7c2', stroke = INK, lw = 2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/** Lightning polyline between two points (cheap, cached-free). */
export function lightning(ctx, x1, y1, x2, y2, jag = 14, segs = 7, color = '#bfe9ff', lw = 2.4, alpha = 1) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segs; i++) {
      const u = i / segs;
      const off = Math.sin(u * Math.PI) * ((i % 2 === 0 ? 1 : -1) * jag * (0.55 + 0.45 * Math.sin(i * 2.7 + u * 9)));
      ctx.lineTo(x1 + dx * u + nx * off, y1 + dy * u + ny * off);
    }
    ctx.lineTo(x2, y2);
  };
  path();
  ctx.strokeStyle = rgba(INK, 0.85);
  ctx.lineWidth = lw + 3.4;
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.8, lw * 0.4);
  ctx.stroke();
  ctx.restore();
}

/** Rotating geometric gold mandala glyph (also used for projectiles and beams). */
export function mandala(ctx, cx, cy, t, dir = 1, size = 30, color = '#ffd600') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.7 * dir);
  const R = size;
  const ink = (fn, lw) => { ctx.beginPath(); fn(); ctx.strokeStyle = rgba(INK, 0.9); ctx.lineWidth = lw + 2.6; ctx.stroke(); };
  const gold = (fn, lw, col = color) => { ctx.beginPath(); fn(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); };
  const circle = (r) => () => ctx.arc(0, 0, r, 0, TAU);
  ink(circle(R), 2.2); gold(circle(R), 2.2);
  ctx.save();
  ctx.rotate(-t * 1.5 * dir);
  ink(circle(R * 0.72), 1.8); gold(circle(R * 0.72), 1.8);
  ctx.setLineDash([R * 0.14, R * 0.12]);
  gold(circle(R * 0.56), 1.6);
  ctx.setLineDash([]);
  ctx.restore();
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2 + t * 0.35 * dir);
    const sq = R * 0.74;
    ink(() => { ctx.rect(-sq, -sq, sq * 2, sq * 2); }, 1.6);
    gold(() => { ctx.rect(-sq, -sq, sq * 2, sq * 2); }, 1.6);
    ctx.restore();
  }
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate(i * TAU / 8);
    ink(() => { ctx.ellipse(0, -R * 0.86, R * 0.07, R * 0.15, 0, 0, TAU); }, 1.2);
    gold(() => { ctx.ellipse(0, -R * 0.86, R * 0.07, R * 0.15, 0, 0, TAU); }, 1.2);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.2, 0, TAU);
  ctx.fillStyle = rgba(color, 0.85);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
