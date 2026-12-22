/* ==========================================================================
   DOOM'S CAMPAIGN — hero art group A: Dr. Doom, Spider-Man, Dr. Strange
   All drawers receive (ctx, a) in local feet-origin space (+x = facing).
   ========================================================================== */

import {
  INK, TAU, rgba, glow, inkFill, seam, shade, halftone, hatch, spec, rim, limb, joint,
  cel, ribbon, ribbonChain, starBurst, lightning, mandala,
} from './artUtils.js';
import { arm, handFrom, strideLeg, torso, capeFlow, trailRibbons, core } from './heroKit.js';

/* --------------------------------------------------------------------------
   DR. DOOM — flagship centrepiece
   -------------------------------------------------------------------------- */

function drawDoom(ctx, a) {
  const { ch, t } = a;
  const siphon = a.siphon;
  const troph = ch.trophies || {};
  const steel = '#b7c5d8';
  const steelDark = '#687a93';
  const steelDeep = '#2c3849';
  const emerald = '#12633f';
  const emeraldLight = '#1d8c5c';
  const lining = '#04181a';
  const gold = '#d9a521';
  const glowCol = siphon ? '#ffd600' : '#00e676';
  const pulse = 0.75 + 0.25 * Math.sin(t * (siphon ? 12 : 6) + a.ch.phase);

  // 1. Layered emerald cloak (3 overlapping ribbon layers) behind the body.
  capeFlow(ctx, a, { ax: -10, ay: -150, len: 122, width: 76, ribs: 3, outer: emerald, inner: lining, trim: gold, flare: 0.2, phase: ch.phase });

  // 2. Legs, knee-capped greaves and riveted boots.
  strideLeg(ctx, a, -1, { hipY: -76, hipX: 15, thigh: '#1a2332', shin: steelDark, boot: steelDeep, knee: steel, bootTrim: gold, w: 16, rim: '#dfe9f5' });
  strideLeg(ctx, a, 1, { hipY: -76, hipX: 15, thigh: '#1e2838', shin: '#7e90a8', boot: '#35445a', knee: steel, bootTrim: gold, w: 16, rim: '#dfe9f5' });

  // 3. Dark armored battle-skirt (tassets) over emerald tunic folds.
  const tasset = (c) => {
    c.moveTo(-26, -80);
    c.lineTo(26, -80);
    c.lineTo(32, -44);
    c.lineTo(12, -52);
    c.lineTo(4, -40);
    c.lineTo(-8, -50);
    c.lineTo(-24, -42);
    c.closePath();
  };
  inkFill(ctx, tasset, '#132a24', { lw: 3 });
  hatch(ctx, tasset, { x: -26, y: -80, w: 58, h: 42 }, { alpha: 0.4, gap: 4.6, lw: 1 });
  seam(ctx, (c) => { c.moveTo(-20, -78); c.lineTo(-24, -45); c.moveTo(0, -80); c.lineTo(0, -52); c.moveTo(20, -78); c.lineTo(24, -46); }, gold, 1.4, 0.65);
  inkFill(ctx, (c) => { c.moveTo(-6, -78); c.lineTo(14, -78); c.lineTo(10, -46); c.lineTo(-2, -44); c.closePath(); }, emerald, { lw: 2.4 });
  seam(ctx, (c) => { c.moveTo(-2, -76); c.lineTo(2, -48); }, '#5fd39c', 1.1, 0.5);

  // 4. Beveled steel cuirass.
  torso(ctx, {
    top: -150, bot: -72, sw: 34, hw: 19, fill: '#aab9cc', lw: 3.1,
    shadowFn: (c) => { c.moveTo(4, -154); c.lineTo(38, -146); c.lineTo(26, -72); c.lineTo(2, -72); c.closePath(); },
    rim: '#eaf4ff',
  });
  // Cuirass plates + diagonal hatch in core shadow + belt.
  seam(ctx, (c) => { c.moveTo(-24, -134); c.quadraticCurveTo(0, -124, 24, -134); }, INK, 1.3, 0.8);
  seam(ctx, (c) => { c.moveTo(-20, -110); c.quadraticCurveTo(0, -102, 20, -110); }, INK, 1.3, 0.75);
  seam(ctx, (c) => { c.moveTo(0, -148); c.lineTo(0, -76); }, rgba(INK, 0.65), 1.2);
  hatch(ctx, (c) => { c.moveTo(8, -122); c.lineTo(28, -116); c.lineTo(22, -86); c.lineTo(6, -88); c.closePath(); }, { x: 6, y: -122, w: 24, h: 36 }, { alpha: 0.42, gap: 4.4, lw: 1 });
  spec(ctx, -15, -140, 12, 3.4, -0.5, 0.85);
  const belt = (c) => { c.moveTo(-27, -78); c.lineTo(27, -78); c.lineTo(25, -66); c.lineTo(-25, -66); c.closePath(); };
  inkFill(ctx, belt, '#4a3720', { lw: 2.8 });
  for (const bx of [-18, -6, 8, 19]) {
    inkFill(ctx, (c) => { c.arc(bx, -72, 2.3, 0, TAU); }, gold, { lw: 1.5 });
  }
  // Octagonal green-gem buckle.
  inkFill(ctx, (c) => {
    for (let k = 0; k < 8; k++) {
      const ang = k * TAU / 8 + Math.PI / 8;
      const px = Math.cos(ang) * 7.5;
      const py = -72 + Math.sin(ang) * 7.5;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }, gold, { lw: 2.2 });
  bezel(ctx, 0, -72, 4.2, '#00e676');

  // 5. Emerald hooded mantle draped over the shoulders with gold trim.
  const mantle = (c) => {
    c.moveTo(-40, -150);
    c.quadraticCurveTo(-20, -162, 0, -156);
    c.quadraticCurveTo(20, -162, 40, -150);
    c.lineTo(36, -118);
    c.quadraticCurveTo(22, -110, 10, -114);
    c.lineTo(0, -126);
    c.lineTo(-10, -114);
    c.quadraticCurveTo(-22, -110, -36, -118);
    c.closePath();
  };
  inkFill(ctx, mantle, emerald, { lw: 3 });
  halftone(ctx, mantle, { x: 4, y: -158, w: 38, h: 48 }, { alpha: 0.2, spacing: 4.8 });
  seam(ctx, (c) => { c.moveTo(-34, -140); c.quadraticCurveTo(-20, -132, -10, -116); }, '#63d6a0', 1.2, 0.5);
  seam(ctx, (c) => { c.moveTo(33, -143); c.quadraticCurveTo(20, -133, 12, -118); }, '#062a1d', 1.2, 0.7);
  seam(ctx, (c) => { c.moveTo(-39, -148); c.quadraticCurveTo(-20, -160, 0, -154); c.quadraticCurveTo(20, -160, 39, -148); }, gold, 2, 0.85);
  seam(ctx, (c) => { c.moveTo(-35, -120); c.quadraticCurveTo(-22, -112, -10, -116); }, gold, 1.6, 0.7);
  seam(ctx, (c) => { c.moveTo(35, -120); c.quadraticCurveTo(22, -112, 10, -116); }, gold, 1.6, 0.7);
  // Chained bronze-gold circular cloak clasps.
  for (const side of [-1, 1]) {
    const cx = side * 20 + 1;
    const cy = -128;
    inkFill(ctx, (c) => { c.arc(cx, cy, 7.5, 0, TAU); }, gold, { lw: 2.5 });
    inkFill(ctx, (c) => { c.arc(cx, cy, 4.4, 0, TAU); }, '#5b431b', { lw: 1.4 });
    seam(ctx, (c) => { c.arc(cx, cy, 5.8, -2.4, -0.4); }, '#fff3b0', 1.5, 0.8);
    if (troph[2]) {
      // Trophy: Eye of Agamotto gem inlaid on the clasp.
      inkFill(ctx, (c) => {
        c.ellipse(cx, cy + 0.4, 4.6, 3.2, 0, 0, TAU);
      }, '#ffe57f', { lw: 1.5 });
      bezel(ctx, cx, cy + 0.4, 1.8, '#ffd600');
      glow(ctx, cx, cy, 14, '#ffd600', 0.55 + 0.2 * Math.sin(t * 4));
    }
  }
  for (let i = 0; i < 5; i++) {
    seam(ctx, (c) => { c.moveTo(-13 + i * 6.4, -127); c.lineTo(-9.6 + i * 6.4, -127); }, gold, 2.2, 0.9);
  }

  // 6. Steel shoulder pauldrons with rivets and rim light.
  for (const side of [-1, 1]) {
    const px = side * 36 + 1;
    const path = (c) => {
      c.moveTo(px - 15 * side, -152);
      c.quadraticCurveTo(px + 5 * side, -164, px + 19 * side, -146);
      c.quadraticCurveTo(px + 20 * side, -128, px + 8 * side, -124);
      c.quadraticCurveTo(px - 6 * side, -126, px - 12 * side, -138);
      c.closePath();
    };
    inkFill(ctx, path, '#9fafc4', { lw: 3.1 });
    hatch(ctx, path, { x: Math.min(px - 16, px + 4), y: -160, w: 34, h: 38 }, { alpha: 0.38, gap: 4.4, lw: 1 });
    seam(ctx, (c) => { c.arc(px + 2 * side, -144, 11, side > 0 ? -1.7 : 1.4, side > 0 ? 0.4 : 1.7); }, side > 0 ? '#f0f7ff' : '#d6e4f5', 2.4, 0.85);
    seam(ctx, (c) => { c.moveTo(px - 9 * side, -149); c.quadraticCurveTo(px + 1 * side, -152, px + 10 * side, -142); }, INK, 1.3, 0.8);
    spec(ctx, px + 6 * side, -150, 13, 3.6, side * -0.55, 0.9);
    for (const [rx, ry] of [[-8, -136], [4, -130], [10, -140]]) {
      joint(ctx, px + rx * side, ry, 1.7, '#e3edf9', { ink: 1.2 });
    }
    // Trophy: cyan storm-spark arcs jumping across the steel pauldrons.
    if (troph[5] && Math.sin(t * 23 + side * 2.2) > 0.15) {
      lightning(ctx, px - 12 * side, -146, px + 10 * side, -138, 5, 4, '#8ef0ff', 1.5, 0.9);
      glow(ctx, px, -142, 16, '#00e5ff', 0.3);
    }
  }

  // 7. Back arm (resting guard) + front arm tracking aim with recoil kick.
  const kick = a.recoil;
  const backHand = handFrom(-32, -140, 2.35 + a.aim * 0.18, 52, kick * 0.35);
  arm(ctx, -32, -140, backHand.x, backHand.y, 17, 13, '#8b9cb3', { bend: 0.36, rim: '#dbe7f5', gauntlet: '#6f8199', glove: '#b7c5d8', seamCol: '#314055' });
  core(ctx, backHand.x, backHand.y, 4.6, glowCol, 0.5 * pulse);

  const frontHand = handFrom(32, -140, a.aim, 58, kick);
  arm(ctx, 32, -140, frontHand.x, frontHand.y, 18, 14, '#93a4ba', { bend: 0.3, rim: '#eef6ff', gauntlet: '#7a8da6', glove: '#c3d0e0', seamCol: '#314055' });
  // Vambrace plates + emitter palm.
  const gx = frontHand.x - Math.cos(a.aim) * 12;
  const gy = frontHand.y - Math.sin(a.aim) * 12;
  seam(ctx, (c) => { c.moveTo(gx + Math.cos(a.aim + 1.3) * 6, gy + Math.sin(a.aim + 1.3) * 6); c.lineTo(gx - Math.cos(a.aim + 1.3) * 6, gy - Math.sin(a.aim + 1.3) * 6); }, INK, 1.2, 0.8);
  core(ctx, frontHand.x, frontHand.y, siphon ? 6.4 : 5.6, glowCol, pulse);
  if (troph[12]) {
    // Trophy: pale-cyan Stark Arc micro-core rim ring inside the gauntlet emitter.
    ctx.save();
    ctx.strokeStyle = '#9ff6ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(frontHand.x, frontHand.y, 9.2, 0, TAU);
    ctx.stroke();
    ctx.restore();
    glow(ctx, frontHand.x, frontHand.y, 18, '#9ff6ff', 0.45);
  }
  if (kick > 0.08) {
    // Sharp white-core comic muzzle flash star on recoil.
    const mx = frontHand.x + Math.cos(a.aim) * 10;
    const my = frontHand.y + Math.sin(a.aim) * 10;
    starBurst(ctx, mx, my, 13 * (0.55 + kick), 5, 0.34, a.t * 9, '#eafff2', INK, 1.8);
    starBurst(ctx, mx, my, 6.2 * (0.5 + kick), 4, 0.3, -a.t * 7, '#ffffff', 'rgba(0,0,0,0)', 0);
    glow(ctx, mx, my, 26, glowCol, 0.6 * kick);
  }

  // 8. Hood with peaked brow ridge + recessed face cavity.
  const hood = (c) => {
    c.moveTo(-31, -160);
    c.quadraticCurveTo(-34, -192, -20, -212);
    c.quadraticCurveTo(-8, -226, 3, -231);
    c.quadraticCurveTo(16, -224, 25, -208);
    c.quadraticCurveTo(34, -188, 31, -158);
    c.quadraticCurveTo(18, -166, 2, -166);
    c.quadraticCurveTo(-16, -166, -31, -160);
    c.closePath();
  };
  inkFill(ctx, hood, emerald, { lw: 3.3 });
  halftone(ctx, hood, { x: -34, y: -230, w: 68, h: 70 }, { alpha: 0.2, spacing: 4.8 });
  seam(ctx, (c) => { c.moveTo(-25, -190); c.quadraticCurveTo(-14, -214, 2, -226); }, '#5dd39b', 1.6, 0.55);
  seam(ctx, (c) => { c.moveTo(27, -196); c.quadraticCurveTo(18, -214, 4, -227); }, '#052a1d', 1.6, 0.8);
  seam(ctx, (c) => { c.moveTo(-31, -160); c.quadraticCurveTo(-34, -196, -12, -219); }, gold, 1.8, 0.75);
  // Recessed dark cavity.
  inkFill(ctx, (c) => { c.ellipse(3, -186, 20, 23, 0.04, 0, TAU); }, '#04090c', { lw: 2.8 });

  // Forged brushed-steel faceted mask.
  const mask = (c) => {
    c.moveTo(-13, -205);
    c.lineTo(14, -206);
    c.lineTo(18, -193);
    c.lineTo(16, -186);
    c.lineTo(16, -174);
    c.lineTo(10, -164);
    c.lineTo(2, -159);
    c.lineTo(-7, -163);
    c.lineTo(-14, -173);
    c.lineTo(-17, -186);
    c.lineTo(-15, -196);
    c.closePath();
  };
  inkFill(ctx, mask, steel, { lw: 2.9 });
  shade(ctx, mask, (c) => {
    c.beginPath();
    c.moveTo(3, -206); c.lineTo(19, -196); c.lineTo(17, -164); c.lineTo(2, -160); c.closePath();
    c.fillStyle = rgba('#25344a', 0.34); c.fill();
    halftone(c, null, { x: 2, y: -200, w: 18, h: 42 }, { alpha: 0.2, spacing: 3.6 });
  });
  hatch(ctx, mask, { x: -16, y: -200, w: 16, h: 30 }, { alpha: 0.34, gap: 3.6, lw: 0.9 });
  // Brow bar with rivets.
  inkFill(ctx, (c) => { c.moveTo(-16, -197); c.lineTo(17, -199); c.lineTo(16, -193); c.lineTo(-15, -191); c.closePath(); }, '#d6e2f0', { lw: 2.2 });
  for (const rx of [-13, -6, 7, 15]) joint(ctx, rx, -195.4, 1.5, '#8fa1b8', { ink: 1.1 });
  spec(ctx, -6, -203, 10, 2.8, -0.35, 0.9);
  // Angular eye recesses framing pale-emerald eye slits.
  for (const side of [-1, 1]) {
    const ex = side * 8.4 + 1;
    const pen = (c) => {
      c.moveTo(ex - 6.4, -192);
      c.lineTo(ex + 6.4, -193.4);
      c.lineTo(ex + 5.2, -186.2);
      c.lineTo(ex - 4.8, -185.4);
      c.closePath();
    };
    inkFill(ctx, pen, '#0a1118', { lw: 1.9 });
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - 4.4, -190.4);
    ctx.lineTo(ex + 4.2, -191.4);
    ctx.lineTo(ex + 3.4, -187.6);
    ctx.lineTo(ex - 3.2, -187.2);
    ctx.closePath();
    ctx.fillStyle = '#b9f6ca';
    ctx.fill();
    ctx.restore();
    glow(ctx, ex, -189.2, 15, '#00e676', (0.42 + 0.2 * pulse) * (siphon ? 1.3 : 1));
    seam(ctx, (c) => { c.moveTo(ex - 2.4, -189.8); c.lineTo(ex + 2.6, -190.2); }, '#ffffff', 1.1, 0.9);
    // Cheek bevel.
    seam(ctx, (c) => { c.moveTo(side * 15, -184); c.lineTo(side * 10, -170); }, rgba(INK, 0.75), 1.3);
  }
  // Tapered nose bridge + breather grille slats.
  inkFill(ctx, (c) => { c.moveTo(-2.6, -191); c.lineTo(4.4, -191); c.lineTo(3.4, -176); c.lineTo(-0.6, -174); c.closePath(); }, '#dfe9f5', { lw: 1.6 });
  inkFill(ctx, (c) => { c.moveTo(-8, -172); c.lineTo(10, -172); c.lineTo(8, -162); c.lineTo(-6, -162); c.closePath(); }, '#1a2332', { lw: 2 });
  for (let i = 0; i < 3; i++) seam(ctx, (c) => { c.moveTo(-5 + i * 0.4, -169.8 + i * 3); c.lineTo(7 - i * 0.4, -169.8 + i * 3); }, '#7d92ab', 1.1, 0.8);
  spec(ctx, 8, -179, 7, 2.2, -0.9, 0.7);

  // 9. Trophy: drifting crimson chaos wisps orbiting behind the hood peak.
  if (troph[6]) {
    for (let i = 0; i < 3; i++) {
      const ang = t * 1.8 + i * TAU / 3;
      const wx = Math.cos(ang) * 24 + 2;
      const wy = -222 + Math.sin(ang) * 9;
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.25 * Math.sin(t * 5 + i);
      ctx.beginPath();
      ctx.arc(wx, wy, 3.1, 0, TAU);
      ctx.fillStyle = '#ff1744';
      ctx.fill();
      ctx.restore();
      glow(ctx, wx, wy, 15, '#ff1744', 0.45);
    }
  }
}

function bezel(ctx, x, y, r, color) {
  inkFill(ctx, (c) => { c.arc(x, y, r + 1.4, 0, TAU); }, '#0d1a14', { lw: 1.4 });
  inkFill(ctx, (c) => { c.arc(x, y, r, 0, TAU); }, color, { lw: 1.2 });
  seam(ctx, (c) => { c.arc(x, y, r * 0.55, -2.4, -0.5); }, '#ffffff', 1, 0.85);
  glow(ctx, x, y, r * 4.2, color, 0.6);
}

/* --------------------------------------------------------------------------
   SPIDER-MAN — low acrobatic crouch, fine curved web grid, angular lenses
   -------------------------------------------------------------------------- */

function spiderWeb(ctx, cx, cy, rx, ry, spokes, rings, alpha, lw) {
  ctx.save();
  ctx.strokeStyle = rgba('#05060c', alpha);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 0; i < spokes; i++) {
    const ang = (i * TAU) / spokes;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry);
    ctx.stroke();
  }
  for (let r = 1; r <= rings; r++) {
    const k = r / rings;
    ctx.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const ang = (i * TAU) / spokes;
      const rr = k * (1 - 0.08 * (i % 2));
      const px = cx + Math.cos(ang) * rx * rr;
      const py = cy + Math.sin(ang) * ry * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpider(ctx, a) {
  const { t } = a;
  const red = '#cf1630';
  const redDark = '#8f0c20';
  const navy = '#131d4c';
  const rimC = '#ff8a9a';
  const crouch = 10 + a.m * 4;

  // Trailing silk wisps (flank hops & leaps).
  trailRibbons(ctx, a, { x: -20, y: -112, count: 3, len: 82, color: '#eef4ff', alpha: 0.55, width: 3.4, phase: 1.2 });

  // Crouched legs — wide, predatory.
  strideLeg(ctx, a, -1, { hipY: -64, hipX: 15, thigh: navy, shin: redDark, boot: red, bootTrim: '#0b1233', w: 14.5, rim: rimC, knee: navy });
  strideLeg(ctx, a, 1, { hipY: -64, hipX: 15, thigh: '#18245c', shin: red, boot: red, bootTrim: '#0b1233', w: 14.5, rim: rimC, knee: '#18245c' });
  // Boot web-lines.
  for (const sx of [-1, 1]) {
    seam(ctx, (c) => { c.moveTo(sx * 15 - 7, -12 - crouch * 0.4); c.lineTo(sx * 15 + 8, -8 - crouch * 0.4); c.moveTo(sx * 15 - 2, -14); c.lineTo(sx * 15 + 3, -3); }, rgba(INK, 0.7), 1.2);
  }

  // Torso: twisted athletic V with navy side panels.
  ctx.save();
  ctx.translate(0, crouch * 0.3);
  capeFlow(ctx, a, { ax: -14, ay: -116, len: 60, width: 30, ribs: 1, outer: navy, inner: '#070d26', trim: null, flare: 0.1, phase: 0.6, drop: 0.7, alpha: 0.9 });
  torso(ctx, {
    top: -126, bot: -58, sw: 29, hw: 16, fill: red, lw: 3,
    shadowFn: (c) => { c.moveTo(6, -130); c.lineTo(32, -122); c.lineTo(20, -58); c.lineTo(4, -58); c.closePath(); },
    rim: rimC,
  });
  // Navy side panels + waist band.
  inkFill(ctx, (c) => { c.moveTo(-28, -118); c.lineTo(-14, -114); c.lineTo(-9, -62); c.lineTo(-20, -60); c.closePath(); }, navy, { lw: 1.8 });
  inkFill(ctx, (c) => { c.moveTo(28, -118); c.lineTo(15, -113); c.lineTo(10, -62); c.lineTo(20, -60); c.closePath(); }, '#0d163d', { lw: 1.8 });
  inkFill(ctx, (c) => { c.moveTo(-18, -68); c.lineTo(18, -68); c.lineTo(17, -58); c.lineTo(-17, -58); c.closePath(); }, red, { lw: 2.2 });
  // Web grid across chest.
  spiderWeb(ctx, 1, -94, 25, 32, 7, 4, 0.75, 1.15);
  seam(ctx, (c) => { c.moveTo(-2, -124); c.lineTo(1, -66); }, navy, 2, 0.8);
  // Crisp dark centre spider emblem.
  inkFill(ctx, (c) => { c.ellipse(1, -96, 3.6, 5.2, 0, 0, TAU); }, '#070914', { lw: 0 });
  inkFill(ctx, (c) => { c.ellipse(1, -105, 2.3, 2.6, 0, 0, TAU); }, '#070914', { lw: 0 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      seam(ctx, (c) => {
        c.moveTo(1 + side * 2.4, -101 + i * 3.4);
        c.lineTo(1 + side * 10, -105 + i * 4);
        c.lineTo(1 + side * 12, -100 + i * 5.4);
      }, '#070914', 1.5, 0.95);
    }
  }
  // Pec shadow hatch.
  hatch(ctx, (c) => { c.moveTo(5, -116); c.lineTo(24, -110); c.lineTo(18, -74); c.lineTo(6, -76); c.closePath(); }, { x: 5, y: -116, w: 20, h: 42 }, { alpha: 0.36, gap: 4, lw: 0.95 });
  spec(ctx, -14, -118, 11, 3, -0.45, 0.5);

  // Back arm.
  const backHand = handFrom(-28, -117, 2.45 + a.aim * 0.15, 44, a.recoil * 0.3);
  arm(ctx, -28, -117, backHand.x, backHand.y, 15, 11, navy, { bend: 0.45, rim: rimC, gauntlet: red, glove: '#13204f', seamCol: '#0b1233' });
  // Front web-shooting arm tracking aim.
  const frontHand = handFrom(28, -117, a.aim, 52, a.recoil);
  arm(ctx, 28, -117, frontHand.x, frontHand.y, 15.5, 11.5, red, { bend: 0.34, rim: rimC, gauntlet: red, glove: redDark, seamCol: '#570717' });
  // White web-shooter cuff.
  const wx = frontHand.x - Math.cos(a.aim) * 7;
  const wy = frontHand.y - Math.sin(a.aim) * 7;
  inkFill(ctx, (c) => { c.ellipse(wx, wy, 4.4, 6.4, a.aim, 0, TAU); }, '#eef3fb', { lw: 2 });
  seam(ctx, (c) => { c.moveTo(wx - 2, wy - 3); c.lineTo(wx + 2, wy + 3); }, INK, 1.1, 0.7);
  spurWeb(ctx, frontHand.x + Math.cos(a.aim) * 8, frontHand.y + Math.sin(a.aim) * 8, a.aim, 0.5 + a.recoil * 0.7);

  // Shoulders.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 29, -119, 11, 8.6, side * 0.35, 0, TAU); }, side > 0 ? red : '#b5122a', { lw: 2.6 });
    seam(ctx, (c) => { c.arc(side * 29, -119, 8, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, side > 0 ? '#ffd0d8' : rimC, 1.8, 0.75);
    spiderWeb(ctx, side * 29, -119, 9, 7, 5, 2, 0.55, 0.9);
  }

  // Head: crouched forward with expressive angular white lenses.
  ctx.save();
  ctx.translate(4, -140 - a.bob * 0.25);
  ctx.rotate(0.08 - a.recoil * 0.04);
  const head = (c) => {
    c.moveTo(-16, -4);
    c.bezierCurveTo(-18, -20, -8, -27, 2, -26);
    c.bezierCurveTo(14, -25, 20, -15, 18, -2);
    c.bezierCurveTo(16, 9, 8, 14, -1, 13);
    c.bezierCurveTo(-10, 12, -15, 6, -16, -4);
    c.closePath();
  };
  inkFill(ctx, head, red, { lw: 3 });
  shade(ctx, head, (c) => {
    c.beginPath();
    c.moveTo(4, -28); c.lineTo(20, -14); c.lineTo(16, 14); c.lineTo(2, 14); c.closePath();
    c.fillStyle = rgba('#3b0510', 0.4); c.fill();
    halftone(c, null, { x: 2, y: -20, w: 18, h: 30 }, { alpha: 0.18, spacing: 3.4 });
  });
  spiderWeb(ctx, 1, -6, 20, 22, 8, 3, 0.85, 1.05);
  // Angular white comic eye lenses with thick ink rims + diagonal glass shine.
  inkFill(ctx, (c) => { c.moveTo(-14, -8); c.lineTo(-2, -15); c.lineTo(1, -4); c.lineTo(-7, 2); c.lineTo(-15, 0); c.closePath(); }, '#f6f9ff', { lw: 3.4 });
  inkFill(ctx, (c) => { c.moveTo(5, -16); c.lineTo(17, -11); c.lineTo(18, -1); c.lineTo(10, 3); c.lineTo(3, -3); c.closePath(); }, '#f6f9ff', { lw: 3.4 });
  seam(ctx, (c) => { c.moveTo(-12, -7); c.lineTo(-5, -11); }, '#9fb3cc', 1.5, 0.8);
  seam(ctx, (c) => { c.moveTo(8, -12); c.lineTo(15, -9); }, '#9fb3cc', 1.5, 0.8);
  seam(ctx, (c) => { c.moveTo(-10, 1); c.lineTo(-4, -1); }, rgba(INK, 0.5), 1.2);
  glow(ctx, -7, -6, 9, '#ffdbe2', 0.28);
  ctx.restore();
  ctx.restore();
}

function spurWeb(ctx, x, y, ang, k) {
  if (k <= 0.02) return;
  ctx.save();
  ctx.strokeStyle = rgba('#ffffff', 0.75 * Math.min(1, k));
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a2 = ang + (i - 1) * 0.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a2) * 6, y + Math.sin(a2) * 6);
    ctx.lineTo(x + Math.cos(a2) * (18 + 10 * k), y + Math.sin(a2) * (18 + 10 * k));
    ctx.stroke();
  }
  ctx.restore();
}

/* --------------------------------------------------------------------------
   DR. STRANGE — floating mystic with high flared Cloak of Levitation
   -------------------------------------------------------------------------- */

function drawStrange(ctx, a) {
  const { t, ch } = a;
  const float = -12 + Math.sin(t * 2.1 + ch.phase) * 5;
  const crimson = '#8e1220';
  const crimsonLight = '#c42133';
  const liningV = '#20081f';
  const gold = '#ffd600';
  const indigo = '#1c2866';

  // High flared peaked collar behind the head.
  const collar = (c) => {
    c.moveTo(-34, -136);
    c.quadraticCurveTo(-52, -176, -40, -212);
    c.quadraticCurveTo(-30, -200, -20, -204);
    c.quadraticCurveTo(-24, -180, -14, -160);
    c.lineTo(16, -160);
    c.quadraticCurveTo(26, -180, 22, -206);
    c.quadraticCurveTo(34, -202, 44, -216);
    c.quadraticCurveTo(52, -176, 34, -136);
    c.closePath();
  };
  inkFill(ctx, collar, crimson, { lw: 3.2 });
  halftone(ctx, collar, { x: -50, y: -216, w: 100, h: 80 }, { alpha: 0.22, spacing: 5 });
  hatch(ctx, (c) => { c.moveTo(-46, -180); c.lineTo(-30, -200); c.lineTo(-18, -164); c.lineTo(-34, -146); c.closePath(); }, { x: -46, y: -200, w: 30, h: 56 }, { alpha: 0.42, gap: 4.4, lw: 1 });
  seam(ctx, (c) => { c.moveTo(-39, -210); c.quadraticCurveTo(-50, -176, -33, -139); }, gold, 2.2, 0.9);
  seam(ctx, (c) => { c.moveTo(43, -212); c.quadraticCurveTo(51, -176, 33, -139); }, gold, 2.2, 0.9);
  seam(ctx, (c) => { c.moveTo(-20, -200); c.quadraticCurveTo(-10, -180, -6, -162); }, liningV, 1.6, 0.85);
  seam(ctx, (c) => { c.moveTo(22, -202); c.quadraticCurveTo(12, -180, 8, -162); }, liningV, 1.6, 0.85);

  // Flowing Cloak of Levitation ribbons.
  capeFlow(ctx, a, { ax: -8, ay: -134, len: 126, width: 66, ribs: 2, outer: crimson, inner: liningV, trim: gold, flare: 0.55, phase: 0.9, drop: 0.8 });

  ctx.save();
  ctx.translate(0, float);

  // Swirling violet wind ribbons around the cloak.
  trailRibbons(ctx, a, { x: -24, y: -100, count: 2, len: 66, color: '#b388ff', alpha: 0.36, width: 3, phase: 2.4 });

  // Boots / robe hem (levitating, toes pointed).
  inkFill(ctx, (c) => { c.moveTo(-18, -42); c.lineTo(16, -42); c.lineTo(12, -4); c.lineTo(-6, -2); c.lineTo(-22, -12); c.closePath(); }, indigo, { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-17, -30); c.quadraticCurveTo(0, -24, 14, -30); }, gold, 1.6, 0.7);
  // Inner tunic hang below the waist.
  inkFill(ctx, (c) => { c.moveTo(-19, -72); c.lineTo(19, -72); c.lineTo(24, -34); c.lineTo(4, -26); c.lineTo(-8, -36); c.lineTo(-24, -30); c.closePath(); }, '#172154', { lw: 2.8 });
  hatch(ctx, (c) => { c.moveTo(-22, -66); c.lineTo(-8, -62); c.lineTo(-12, -34); c.lineTo(-24, -32); c.closePath(); }, { x: -24, y: -66, w: 16, h: 34 }, { alpha: 0.4, gap: 4, lw: 0.95 });
  seam(ctx, (c) => { c.moveTo(0, -70); c.lineTo(2, -30); }, rgba(INK, 0.7), 1.2);

  // Layered indigo tunic torso.
  torso(ctx, {
    top: -142, bot: -70, sw: 30, hw: 17, fill: indigo, lw: 3,
    shadowFn: (c) => { c.moveTo(4, -146); c.lineTo(34, -138); c.lineTo(20, -70); c.lineTo(2, -70); c.closePath(); },
    rim: '#8fa4ff',
  });
  // Overlapping cloth V-sashes.
  inkFill(ctx, (c) => { c.moveTo(-26, -136); c.lineTo(-6, -140); c.lineTo(17, -96); c.lineTo(10, -88); c.closePath(); }, '#2a3b8a', { lw: 2.2 });
  inkFill(ctx, (c) => { c.moveTo(26, -136); c.lineTo(7, -140); c.lineTo(-15, -94); c.lineTo(-8, -86); c.closePath(); }, '#233378', { lw: 2.2 });
  seam(ctx, (c) => { c.moveTo(-25, -134); c.lineTo(16, -92); }, gold, 1.7, 0.75);
  seam(ctx, (c) => { c.moveTo(25, -134); c.lineTo(-14, -90); }, gold, 1.7, 0.75);
  spec(ctx, -13, -130, 10, 3, -0.5, 0.5);
  // Carved waist knot belt with hanging tails.
  inkFill(ctx, (c) => { c.moveTo(-22, -78); c.lineTo(22, -78); c.lineTo(21, -68); c.lineTo(-21, -68); c.closePath(); }, '#5c4416', { lw: 2.4 });
  inkFill(ctx, (c) => { c.moveTo(-6, -76); c.lineTo(6, -76); c.lineTo(8, -66); c.lineTo(0, -70); c.lineTo(-8, -66); c.closePath(); }, gold, { lw: 2 });
  inkFill(ctx, (c) => { c.moveTo(-14, -70); c.lineTo(-6, -68); c.lineTo(-12, -38); c.lineTo(-20, -44); c.closePath(); }, crimsonLight, { lw: 2 });
  inkFill(ctx, (c) => { c.moveTo(8, -70); c.lineTo(15, -68); c.lineTo(22, -40); c.lineTo(14, -42); c.closePath(); }, crimson, { lw: 2 });
  seam(ctx, (c) => { c.moveTo(-18, -64); c.lineTo(-15, -42); }, gold, 1.3, 0.8);

  // Arms: both extended, channelling twin counter-rotating gold mandalas.
  const backHand = handFrom(-28, -132, 2.55 - a.aim * 0.2, 50, 0);
  arm(ctx, -28, -132, backHand.x, backHand.y, 14, 10.5, indigo, { bend: -0.3, rim: '#8fa4ff', gauntlet: '#111a45', glove: '#d8a57e', seamCol: '#0c1233' });
  const frontHand = handFrom(28, -132, a.aim * 0.55 - 0.2, 52, a.recoil);
  arm(ctx, 28, -132, frontHand.x, frontHand.y, 14.5, 11, indigo, { bend: 0.3, rim: '#8fa4ff', gauntlet: '#111a45', glove: '#d8a57e', seamCol: '#0c1233' });

  // Glowing Eye of Agamotto amulet.
  inkFill(ctx, (c) => { c.ellipse(2, -132, 8.4, 10.4, 0, 0, TAU); }, '#7a5a17', { lw: 2.2 });
  inkFill(ctx, (c) => { c.ellipse(2, -132, 5.6, 7.4, 0, 0, TAU); }, '#ffe57f', { lw: 1.4 });
  inkFill(ctx, (c) => { c.ellipse(2, -132, 2.2, 3.6, 0, 0, TAU); }, '#2f7a3a', { lw: 1 });
  glow(ctx, 2, -132, 20, '#ffd600', 0.55 + 0.18 * Math.sin(t * 5));

  mandalaShield(ctx, backHand.x - 6, backHand.y - 4, t * 1.5, -1, 17, gold);
  mandalaShield(ctx, frontHand.x + 9, frontHand.y - 5, t * 1.9, 1, 21 + a.cast * 6, gold);

  // Shoulder mantle with gold piping.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 29, -134, 12, 9, side * 0.3, 0, TAU); }, crimsonLight, { lw: 2.6 });
    seam(ctx, (c) => { c.arc(side * 29, -134, 9, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, gold, 2, 0.9);
  }

  // Head with sculpted hair, silver temples and sharp goatee.
  ctx.save();
  ctx.translate(0, -164);
  ctx.rotate(-0.04);
  inkFill(ctx, (c) => { c.moveTo(-6, 8); c.lineTo(7, 8); c.lineTo(6, 20); c.lineTo(-5, 20); c.closePath(); }, '#caa07e', { lw: 2.2 });
  const face = (c) => {
    c.moveTo(-12, -8);
    c.quadraticCurveTo(-14, 4, -8, 12);
    c.quadraticCurveTo(0, 19, 9, 12);
    c.quadraticCurveTo(14, 3, 12, -9);
    c.quadraticCurveTo(6, -16, -8, -15);
    c.closePath();
  };
  inkFill(ctx, face, '#dab08e', { lw: 2.8 });
  hatch(ctx, (c) => { c.moveTo(4, -10); c.lineTo(13, -6); c.lineTo(10, 12); c.lineTo(3, 14); c.closePath(); }, { x: 3, y: -10, w: 10, h: 26 }, { alpha: 0.32, gap: 3.2, lw: 0.8 });
  // Sculpted dark hair with silver temples.
  const hair = (c) => {
    c.moveTo(-15, -6);
    c.bezierCurveTo(-18, -22, -9, -30, 3, -28);
    c.bezierCurveTo(15, -27, 20, -18, 17, -5);
    c.quadraticCurveTo(11, -12, 5, -14);
    c.quadraticCurveTo(-4, -18, -11, -11);
    c.closePath();
  };
  inkFill(ctx, hair, '#1d1826', { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-10, -22); c.quadraticCurveTo(0, -27, 10, -22); }, '#3d3552', 1.6, 0.7);
  for (const sd of [-1, 1]) {
    inkFill(ctx, (c) => { c.moveTo(sd * 15, -9); c.lineTo(sd * 11, -17); c.lineTo(sd * 8.4, -10); c.lineTo(sd * 12, -3); c.closePath(); }, '#dbe4ee', { lw: 1.4 });
  }
  // Stern brows, eyes, moustache + goatee.
  seam(ctx, (c) => { c.moveTo(-9, -4); c.lineTo(-2, -2.4); c.moveTo(9, -4); c.lineTo(2, -2.6); }, '#1d1826', 1.9, 0.95);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 5 + 0.6, -0.6, 1.9, 1.3, 0, 0, TAU);
    ctx.fillStyle = '#0b0d14';
    ctx.fill();
    seam(ctx, (c) => { c.moveTo(sd * 5 + 0.2, -1.4); c.lineTo(sd * 5 + 2.6, -1.2); }, '#ffffff', 0.9, 0.9);
  }
  // Silver goatee.
  inkFill(ctx, (c) => { c.moveTo(-6, 9); c.lineTo(8, 9); c.lineTo(5, 16); c.lineTo(1, 23); c.lineTo(-3, 16); c.closePath(); }, '#c8ced8', { lw: 2 });
  seam(ctx, (c) => { c.moveTo(-4, 11); c.lineTo(6, 11); }, '#7d8694', 1.1, 0.8);
  ctx.restore();
  ctx.restore();
}

function mandalaShield(ctx, x, y, angle, dir, size, color) {
  glow(ctx, x, y, size * 1.9, color, 0.42);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.94);
  mandala(ctx, 0, 0, angle, dir, size, color);
  ctx.restore();
}

export const HERO_ART_A = { doom: drawDoom, spider: drawSpider, strange: drawStrange };
