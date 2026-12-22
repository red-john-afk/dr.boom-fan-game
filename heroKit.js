/* ==========================================================================
   DOOM'S CAMPAIGN — shared articulated anatomy kit for the hero roster
   ========================================================================== */

import { INK, TAU, rgba, limb, joint, ribbon, ribbonChain, glow, inkFill, seam, clamp, halftone, hatchWedge } from './artUtils.js';

/** Animation snapshot passed to every hero drawer. */
export function animState(ch, t) {
  const m = clamp(ch.moving || 0, 0, 1);
  const phase = ch.phase || 0;
  const wp = ch.walkPhase || 0;
  const stride = Math.sin(wp) * m;
  const bob = Math.abs(Math.sin(wp)) * 3.2 * m;
  const breathe = Math.sin(t * 2.2 + phase);
  const hurtK = clamp((ch.hurtT || 0) / 0.3, 0, 1);
  const dashK = ch.dashT > 0 ? 1 : 0;
  const lean = m * 0.055 + stride * 0.02 - hurtK * 0.06;
  const recoil = clamp(ch.recoilT || 0, 0, 1);
  const cast = clamp(ch.castT || 0, 0, 1);
  const facing = ch.facing >= 0 ? 1 : -1;
  // Local aim angle (+x = facing direction).
  let aim = 0.12;
  if (ch.id === 'doom' && Number.isFinite(ch.aimX) && Number.isFinite(ch.aimY)) {
    const dx = (ch.aimX - ch.x) * facing;
    const dy = ch.aimY - (ch.y - 95 * ch.s * 0.83);
    aim = Math.atan2(dy, dx);
  } else if (Number.isFinite(ch.aimAngle)) {
    const a = ch.aimAngle;
    aim = facing >= 0 ? a : Math.PI - a;
  }
  return {
    t, ch, m, stride, bob, breathe, hurtK, dashK, lean, recoil, cast, aim, facing,
    phase2: !!ch.phase2, siphon: !!ch.siphonOn,
    speed: Math.hypot(ch.vx || 0, ch.vy || 0),
    vxL: (ch.vx || 0) * facing, vyL: (ch.vy || 0),
  };
}

/** Two-segment tapered arm. Returns the hand position. */
export function arm(ctx, sx, sy, hx, hy, w0, w1, fill, {
  bend = 0.42, rim = null, ink = 2.8, gauntlet = null, glove = null, seamCol = null, hand = true,
} = {}) {
  const dx = hx - sx;
  const dy = hy - sy;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const sgn = bend >= 0 ? 1 : -1;
  const b = Math.abs(bend) * 0.5;
  const ex = sx + dx * 0.5 + nx * sgn * l * b;
  const ey = sy + dy * 0.5 + ny * sgn * l * b;
  limb(ctx, sx, sy, ex, ey, 0, 0, w0, w1 * 0.84, fill, { ink, rimColor: rim, rimAlpha: 0.5 });
  limb(ctx, ex, ey, hx, hy, 0, 0, w1 * 0.86, w1 * 0.64, gauntlet || fill, { ink, rimColor: rim, rimAlpha: 0.55, seamColor: seamCol });
  joint(ctx, ex, ey, w1 * 0.42, gauntlet || fill, { ink: 2.1 });
  if (hand) {
    joint(ctx, hx, hy, w1 * 0.46, glove || gauntlet || fill, { ink: 2.2 });
  }
  return { x: hx, y: hy, ex, ey };
}

/** Hand position from a shoulder along an angle. */
export function handFrom(sx, sy, ang, len, kick = 0) {
  const d = len * (1 - 0.12 * kick);
  return { x: sx + Math.cos(ang) * d, y: sy + Math.sin(ang) * d };
}

/** One striding leg with knee joint and heavy boot. */
export function strideLeg(ctx, a, side, {
  hipY = -76, hipX = 13, thigh = '#1c2433', shin = '#161c28', boot = '#2b3648',
  bootTrim = null, w = 15, rim = null, knee = null,
} = {}) {
  const st = a.stride * side;
  const lift = Math.max(0, st) * 7 * a.m;
  const fx = hipX * side + st * 20;
  const fy = -2 - lift;
  const kx = (hipX * side + fx) * 0.5 + 3 + Math.max(0, st) * 3;
  const ky = hipY * 0.5 - 3 - lift * 0.45;
  limb(ctx, hipX * side, hipY, kx, ky, 0, 0, w, w * 0.78, thigh, { ink: 2.8, rimColor: rim });
  joint(ctx, kx, ky, (knee ? w * 0.44 : w * 0.34), knee || shin, { ink: 2.2 });
  limb(ctx, kx, ky, fx, fy - 8, 0, 0, w * 0.78, w * 0.62, shin, { ink: 2.8, rimColor: rim });
  inkFill(ctx, (c) => {
    c.moveTo(fx - 10, fy - 13);
    c.lineTo(fx + 15, fy - 13);
    c.quadraticCurveTo(fx + 24, fy - 5, fx + 18, fy);
    c.lineTo(fx - 12, fy);
    c.quadraticCurveTo(fx - 17, fy - 6, fx - 10, fy - 13);
    c.closePath();
  }, boot, { lw: 3 });
  if (bootTrim) seam(ctx, (c) => { c.moveTo(fx - 9, fy - 8); c.lineTo(fx + 16, fy - 8); }, bootTrim, 2.2, 0.9);
  seam(ctx, (c) => { c.moveTo(fx - 4, fy - 12); c.lineTo(fx - 4, fy - 1); }, rgba(INK, 0.6), 1.1);
  return { x: fx, y: fy };
}

/** Heroic V-torso silhouette. */
export function torso(ctx, { top = -150, bot = -72, sw = 34, hw = 18, fill, bounds, shadowFn, halftoneOn = true, hatchOn = true, lw = 3, rim = null, rimSide = 1 } = {}) {
  const path = (c) => {
    c.moveTo(-sw, top + 8);
    c.quadraticCurveTo(-sw * 0.72, top - 8, 0, top - 4);
    c.quadraticCurveTo(sw * 0.72, top - 8, sw, top + 8);
    c.quadraticCurveTo(sw * 0.92, top + 34, hw, bot);
    c.lineTo(-hw, bot);
    c.quadraticCurveTo(-sw * 0.92, top + 34, -sw, top + 8);
    c.closePath();
  };
  inkFill(ctx, path, fill, { lw });
  const b = bounds || { x: -sw, y: top - 8, w: sw * 2, h: bot - top + 8 };
  if (shadowFn) {
    hatchWedge(ctx, path, shadowFn, { ...b, x: 0, y: (top + bot) * 0.5, w: sw, h: (bot - top) * 0.5 }, { alpha: hatchOn ? 0.4 : 0, gap: 4.6, lw: 1 });
  }
  if (halftoneOn) {
    halftone(ctx, (c) => {
      c.moveTo(sw * 0.2, top);
      c.lineTo(sw, top + 8);
      c.quadraticCurveTo(sw * 0.9, top + 40, hw, bot);
      c.lineTo(hw * 0.2, bot);
      c.closePath();
    }, { x: hw * 0.2, y: top, w: sw, h: bot - top }, { alpha: 0.16, spacing: 5 });
  }
  seam(ctx, path, INK, lw * 0.9, 1);
  if (rim) {
    seam(ctx, (c) => {
      c.moveTo(-sw * 0.9 * rimSide, top + 12);
      c.quadraticCurveTo(-sw * 0.7 * rimSide, top + 1, -sw * 0.28 * rimSide, top + 1);
    }, rim, 2.4, 0.75);
  }
  return path;
}

/** Flowing multi-ribbon cape dragged opposite velocity, flaring on dash/cast. */
export function capeFlow(ctx, a, {
  ax = -12, ay = -150, len = 118, width = 62, ribs = 2, outer = '#0d3b2b', inner = '#04161a',
  trim = null, flare = 0, phase = 0, segs = 6, drop = 0.85, alpha = 1,
} = {}) {
  const flareK = Math.min(1.4, flare + a.dashK * 0.75 + a.cast * 0.4);
  // Drag direction in local space: opposite motion, biased down and behind.
  let dx = -0.5 - clamp(a.vxL / 420, -0.9, 0.9) * 0.55;
  let dy = drop + clamp(a.vyL / 520, -0.5, 0.55) * 0.35 - a.speed * 0.00018;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  for (let r = 0; r < ribs; r++) {
    const spread = (r - (ribs - 1) / 2);
    const ang = Math.atan2(dy, dx) + spread * 0.22 + Math.sin(a.t * 2.6 + phase + r) * 0.05;
    const rx = Math.cos(ang);
    const ry = Math.sin(ang);
    const chain = ribbonChain(
      ax + spread * 12, ay + r * 4, rx, ry,
      len * (1 - Math.abs(spread) * 0.14), segs, a.t, phase + r * 1.3,
      1 + flareK * 1.5, flareK * 0.7,
    );
    ribbon(ctx, chain, {
      width: width * (1 - Math.abs(spread) * 0.15), taper: 0.3, outer: r === ribs - 1 ? rgba(inner, 0.98) : outer,
      inner, trim: r === 0 || ribs === 1 ? trim : null, alpha, ink: 2.8, tatter: 3, notch: 6,
    });
  }
}

/** Trailing wind / scarf ribbon behind torso. */
export function trailRibbons(ctx, a, { x = -18, y = -128, count = 2, len = 74, color = '#e8f0ff', alpha = 0.5, width = 5, phase = 0 } = {}) {
  const k = a.m * 0.75 + a.dashK * 0.6 + 0.18;
  for (let i = 0; i < count; i++) {
    const pts = ribbonChain(x, y + i * 9, -1, 0.2 + i * 0.14, len * (0.7 + k), 5, a.t * 1.4, phase + i * 1.8, 0.8 + a.dashK, 0.25);
    ctx.save();
    ctx.globalAlpha *= alpha * (0.55 + k * 0.45);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
    ctx.strokeStyle = rgba(INK, 0.55);
    ctx.lineWidth = width + 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width * (1 - i * 0.22);
    ctx.stroke();
    ctx.restore();
  }
}

/** Hexagonal comic web/shield pattern. */
export function hexGrid(ctx, cx, cy, rx, ry, { color = '#cfe8ff', alpha = 0.7, size = 13, lw = 1.4, ink = 2.4 } = {}) {
  const pts = [];
  const rowH = size * 0.86;
  for (let row = -3; row <= 3; row++) {
    for (let col = -3; col <= 3; col++) {
      const px = cx + col * size * 1.5 + (row % 2 ? size * 0.75 : 0);
      const py = cy + row * rowH;
      if (Math.abs(px - cx) > rx || Math.abs(py - cy) > ry) continue;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = k * TAU / 6 + Math.PI / 6;
        const hx = px + Math.cos(ang) * size * 0.92;
        const hy = py + Math.sin(ang) * size * 0.92;
        if (k === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      if (ink > 0) {
        ctx.strokeStyle = rgba(INK, 0.75);
        ctx.lineWidth = lw + ink;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = lw;
      ctx.stroke();
      pts.push([px, py]);
    }
  }
  return pts;
}

/** Simple glowing energy core with ink socket. */
export function core(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r + 2.2, 0, TAU);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = rgba('#ffffff', 0.9);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  glow(ctx, x, y, r * 5.6, color, 0.7 * alpha);
}

export { INK, TAU, rgba, limb, joint, ribbon, ribbonChain, glow, inkFill, seam, clamp, halftone };
