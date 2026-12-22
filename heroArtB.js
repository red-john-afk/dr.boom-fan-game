/* ==========================================================================
   DOOM'S CAMPAIGN — hero art group B: Thor, Scarlet Witch, Reed Richards
   ========================================================================== */

import {
  INK, TAU, rgba, glow, inkFill, seam, shade, halftone, hatch, spec, rim, limb, joint,
  cel, ribbon, ribbonChain, starBurst, lightning, mandala, clamp,
} from './artUtils.js';
import { arm, handFrom, strideLeg, torso, capeFlow, trailRibbons, hexGrid, core } from './heroKit.js';

/* --------------------------------------------------------------------------
   THOR — broad Asgardian tank with six-disc scale mail + rune Mjolnir
   -------------------------------------------------------------------------- */

function drawThor(ctx, a) {
  const { t, ch } = a;
  const steel = '#c4d0de';
  const steelDark = '#687a93';
  const crimson = '#89131f';
  const lining = '#29070c';
  const gold = '#d9a521';
  const cyan = '#6fe9ff';

  capeFlow(ctx, a, { ax: -8, ay: -150, len: 124, width: 82, ribs: 2, outer: crimson, inner: lining, trim: null, flare: 0.12, phase: 0.4 });

  // Legs: dark armor trousers + heavy steel boots.
  strideLeg(ctx, a, -1, { hipY: -78, hipX: 16, thigh: '#1d2636', shin: '#2a3548', boot: '#73859d', bootTrim: gold, w: 18, rim: '#dfe9f5', knee: steel });
  strideLeg(ctx, a, 1, { hipY: -78, hipX: 16, thigh: '#232e40', shin: steelDark, boot: steel, bootTrim: gold, w: 18, rim: '#dfe9f5', knee: steel });

  // Scale-mail torso.
  const bodyPath = torso(ctx, {
    top: -150, bot: -70, sw: 37, hw: 21, fill: '#586982', lw: 3.2,
    shadowFn: (c) => { c.moveTo(6, -154); c.lineTo(42, -144); c.lineTo(24, -70); c.lineTo(4, -70); c.closePath(); },
    rim: '#e8f2ff',
  });
  // Mail scales rows inside torso.
  ctx.save();
  ctx.beginPath();
  bodyPath(ctx);
  ctx.clip();
  ctx.strokeStyle = rgba(INK, 0.5);
  ctx.lineWidth = 1.1;
  for (let row = 0; row < 8; row++) {
    for (let col = -5; col <= 5; col++) {
      const sx = col * 10 + (row % 2 ? 5 : 0);
      const sy = -144 + row * 9.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.2, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Six circular metallic chest discs.
  for (const cx of [-14, 13]) {
    for (let i = 0; i < 3; i++) {
      const cy = -134 + i * 17;
      inkFill(ctx, (c) => { c.arc(cx, cy, 7.4, 0, TAU); }, steel, { lw: 2.4 });
      inkFill(ctx, (c) => { c.arc(cx, cy, 4.6, 0, TAU); }, '#98a9be', { lw: 1.2 });
      seam(ctx, (c) => { c.arc(cx, cy, 5.8, -2.5, -0.4); }, '#ffffff', 1.4, 0.85);
      glow(ctx, cx, cy, 10, cyan, 0.14 + (a.cast > 0 ? 0.3 : 0));
    }
  }
  seam(ctx, (c) => { c.moveTo(-30, -140); c.quadraticCurveTo(0, -128, 30, -140); }, gold, 1.8, 0.7);
  // Ornate belt.
  inkFill(ctx, (c) => { c.moveTo(-30, -78); c.lineTo(30, -78); c.lineTo(28, -66); c.lineTo(-28, -66); c.closePath(); }, '#4e3a18', { lw: 2.6 });
  inkFill(ctx, (c) => { c.arc(0, -72, 7.6, 0, TAU); }, gold, { lw: 2.2 });
  bezelRing(ctx, 0, -72, 3.4, '#00e5ff');
  for (const bx of [-20, -12, 12, 20]) joint(ctx, bx, -72, 2, gold, { ink: 1.3 });
  // Shoulder-pauldrons.
  for (const side of [-1, 1]) {
    const px = side * 38;
    inkFill(ctx, (c) => {
      c.moveTo(px - 14 * side, -154);
      c.quadraticCurveTo(px + 5 * side, -166, px + 19 * side, -148);
      c.quadraticCurveTo(px + 18 * side, -130, px + 6 * side, -128);
      c.quadraticCurveTo(px - 7 * side, -132, px - 12 * side, -142);
      c.closePath();
    }, '#8fa0b6', { lw: 3 });
    seam(ctx, (c) => { c.arc(px + 2 * side, -146, 11.4, side > 0 ? -1.7 : 1.4, side > 0 ? 0.4 : 1.7); }, side > 0 ? '#f0f7ff' : '#d6e4f5', 2.2, 0.85);
    seam(ctx, (c) => { c.moveTo(px - 12 * side, -138); c.quadraticCurveTo(px + 2 * side, -132, px + 14 * side, -140); }, gold, 2.2, 0.9);
    spec(ctx, px + 5 * side, -152, 13, 3.6, side * -0.55, 0.88);
  }

  // Back arm.
  const backHand = handFrom(-34, -140, 2.35 + a.aim * 0.15, 54, a.recoil * 0.2);
  arm(ctx, -34, -140, backHand.x, backHand.y, 19, 14.5, '#414f66', { bend: 0.36, rim: '#dfe9f5', gauntlet: '#6b7d95', glove: '#c4d0de', seamCol: '#243044' });
  seam(ctx, (c) => { c.arc(backHand.x, backHand.y, 9, 0, TAU); }, gold, 2, 0.8);

  // Front arm swinging Mjolnir toward the aim angle.
  const kick = a.recoil;
  const aim = a.aim - 0.06 + Math.sin(t * 3 + ch.phase) * 0.03;
  const hammerHand = handFrom(34, -140, aim, 58, kick);
  arm(ctx, 34, -140, hammerHand.x, hammerHand.y, 20, 15, '#48566e', { bend: 0.3, rim: '#f0f7ff', gauntlet: '#7285a0', glove: '#c4d0de', seamCol: '#243044' });

  // Mjolnir: chamfered stone-steel head, leather-wrapped grip, trailing thong.
  const dirX = Math.cos(aim);
  const dirY = Math.sin(aim);
  const hx = hammerHand.x + dirX * 26;
  const hy = hammerHand.y + dirY * 26;
  ctx.save();
  ctx.translate(hammerHand.x, hammerHand.y);
  ctx.rotate(aim);
  // Wrist thong trailing back.
  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.quadraticCurveTo(-28, 16 - a.m * 8, -40 - a.dashK * 10, 6 + Math.sin(t * 8) * 4);
  ctx.strokeStyle = '#5d3c22';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  // Leather grip.
  inkFill(ctx, (c) => { c.rect(-14, -4.4, 46, 8.8); }, '#6b4526', { lw: 2.6 });
  for (let i = -10; i < 30; i += 7) seam(ctx, (c) => { c.moveTo(i, -4); c.lineTo(i + 3, 4); }, '#2f1c0e', 1.6, 0.9);
  // Head.
  const hd = (c) => {
    c.moveTo(22, -17);
    c.lineTo(46, -17);
    c.lineTo(50, -11);
    c.lineTo(50, 11);
    c.lineTo(46, 17);
    c.lineTo(22, 17);
    c.lineTo(18, 11);
    c.lineTo(18, -11);
    c.closePath();
  };
  inkFill(ctx, hd, '#c9d6e3', { lw: 3.2 });
  shade(ctx, hd, (c) => {
    c.beginPath(); c.moveTo(30, 17); c.lineTo(52, 10); c.lineTo(52, 20); c.lineTo(20, 20); c.closePath();
    c.fillStyle = rgba(INK, 0.42); c.fill();
  });
  hatch(ctx, (c) => { c.rect(34, -16, 16, 16); }, { x: 34, y: -16, w: 16, h: 16 }, { alpha: 0.45, gap: 4, lw: 0.95 });
  seam(ctx, (c) => { c.moveTo(34, -15); c.lineTo(34, 15); }, rgba(INK, 0.75), 1.4);
  // Rune etchings glowing cyan.
  seam(ctx, (c) => { c.moveTo(25, -6); c.lineTo(30, 0); c.lineTo(25, 6); }, '#7fe9ff', 1.8, 0.95);
  seam(ctx, (c) => { c.moveTo(40, -7); c.lineTo(46, 0); c.lineTo(40, 7); }, '#7fe9ff', 1.8, 0.95);
  spec(ctx, 38, -12, 14, 3.2, -0.15, 0.92);
  ctx.restore();
  // Crackling jagged lightning ribbons around Mjolnir head.
  for (let i = 0; i < 3; i++) {
    const ang = t * 6 + i * 2.1;
    const sx0 = hx + Math.cos(ang) * 16;
    const sy0 = hy + Math.sin(ang) * 12;
    const sx1 = hx + Math.cos(ang + 1.3) * (28 + i * 5);
    const sy1 = hy + Math.sin(ang + 1.3) * (22 + i * 4);
    lightning(ctx, sx0, sy0, sx1, sy1, 6, 4, cyan, 1.8, 0.8 + 0.15 * Math.sin(t * 20 + i));
  }
  glow(ctx, hx, hy, 32, cyan, 0.38 + 0.16 * Math.sin(t * 9));
  if (kick > 0.1) starBurst(ctx, hx, hy, 12 * (0.4 + kick), 5, 0.32, t * 7, '#eafcff', INK, 1.6);

  // Head: winged silver-steel helmet, blonde hair and beard.
  ctx.save();
  ctx.translate(2, -170);
  // Flowing blonde hair + beard tails.
  inkFill(ctx, (c) => { c.moveTo(-14, -6); c.quadraticCurveTo(-30, 8, -22 - a.m * 6, 28); c.quadraticCurveTo(-12, 22, -6, 10); c.closePath(); }, '#d9b24a', { lw: 2.6 });
  inkFill(ctx, (c) => { c.moveTo(13, -5); c.quadraticCurveTo(25, 8, 20, 24); c.quadraticCurveTo(11, 20, 6, 8); c.closePath(); }, '#c69e38', { lw: 2.4 });
  // Face.
  const face = (c) => {
    c.moveTo(-13, -6);
    c.quadraticCurveTo(-15, 7, -8, 15);
    c.lineTo(0, 26);
    c.lineTo(9, 15);
    c.quadraticCurveTo(15, 6, 13, -7);
    c.quadraticCurveTo(4, -13, -13, -6);
    c.closePath();
  };
  inkFill(ctx, face, '#e0b48e', { lw: 2.8 });
  // Blonde beard + moustache.
  inkFill(ctx, (c) => {
    c.moveTo(-12, 7); c.quadraticCurveTo(-14, 20, -2, 34);
    c.lineTo(2, 26); c.lineTo(6, 34); c.quadraticCurveTo(15, 18, 12, 6);
    c.quadraticCurveTo(4, 13, -4, 11); c.quadraticCurveTo(-9, 10, -12, 7); c.closePath();
  }, '#e0bd5c', { lw: 2.6 });
  seam(ctx, (c) => { c.moveTo(-8, 15); c.quadraticCurveTo(0, 19, 8, 14); }, '#8e6f1f', 1.4, 0.8);
  for (let i = -1; i <= 1; i++) seam(ctx, (c) => { c.moveTo(i * 4, 20); c.lineTo(i * 3, 31); }, '#8e6f1f', 1.2, 0.7);
  // Helmet dome + brow.
  const helm = (c) => {
    c.moveTo(-16, -4);
    c.bezierCurveTo(-18, -20, -8, -27, 2, -27);
    c.bezierCurveTo(13, -26, 19, -17, 16, -4);
    c.quadraticCurveTo(10, -11, 0, -11);
    c.quadraticCurveTo(-9, -11, -16, -4);
    c.closePath();
  };
  inkFill(ctx, helm, '#c4d0de', { lw: 3 });
  seam(ctx, (c) => { c.moveTo(0, -26); c.lineTo(0, -10); }, rgba(INK, 0.7), 1.4);
  seam(ctx, (c) => { c.moveTo(-13, -18); c.quadraticCurveTo(0, -24, 13, -17); }, '#ffffff', 2, 0.8);
  spec(ctx, -4, -20, 11, 3.2, -0.35, 0.95);
  // Helmet eye guards.
  inkFill(ctx, (c) => { c.moveTo(-15, -6); c.lineTo(-5, -8); c.lineTo(-6, 2); c.lineTo(-14, 1); c.closePath(); }, '#9fb0c4', { lw: 2.2 });
  inkFill(ctx, (c) => { c.moveTo(15, -6); c.lineTo(5, -8); c.lineTo(6, 2); c.lineTo(14, 1); c.closePath(); }, '#9fb0c4', { lw: 2.2 });
  // Winged sides.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 15, -15);
    ctx.rotate(side * -0.28);
    inkFill(ctx, (c) => {
      c.moveTo(0, 2);
      c.quadraticCurveTo(side * 14, -8, side * 21, -22);
      c.quadraticCurveTo(side * 12, -15, side * 6, -14);
      c.quadraticCurveTo(side * 11, -9, side * 3, -8);
      c.quadraticCurveTo(side * 6, -2, 0, 2);
      c.closePath();
    }, '#e8f0fa', { lw: 2.4 });
    seam(ctx, (c) => { c.moveTo(side * 2, -2); c.lineTo(side * 14, -16); }, '#9fb0c4', 1.2, 0.8);
    ctx.restore();
  }
  // Glowing eyes.
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 6 + 0.5, -2.4, 2.2, 1.4, 0, 0, TAU);
    ctx.fillStyle = '#d9fbff';
    ctx.fill();
    glow(ctx, sd * 6 + 0.5, -2.4, 8, '#00e5ff', 0.5);
  }
  ctx.restore();
}

function bezelRing(ctx, x, y, r, color) {
  inkFill(ctx, (c) => { c.arc(x, y, r + 1.2, 0, TAU); }, '#0a1016', { lw: 1.2 });
  inkFill(ctx, (c) => { c.arc(x, y, r, 0, TAU); }, color, { lw: 1 });
  glow(ctx, x, y, r * 4, color, 0.55);
}

/* --------------------------------------------------------------------------
   SCARLET WITCH — floating, crimson tiara, petal coat-tails, chaos runes
   -------------------------------------------------------------------------- */

function drawWanda(ctx, a) {
  const { t, ch } = a;
  const float = -10 + Math.sin(t * 2.5 + ch.phase) * 6;
  const crimson = '#7d1028';
  const crimsonLight = '#b41736';
  const maroon = '#4d0a1c';
  const lining = '#1f0510';
  const gold = '#ffd600';
  const magenta = '#ff2d6f';

  // Sweeping dark-auburn hair ribbons behind.
  for (let i = 0; i < 2; i++) {
    const pts = ribbonChain(-8 - i * 7, -176, -0.82 - i * 0.1, 0.55, 76 + i * 14, 5, t * 1.3, 1.4 + i * 1.7, 1 + a.dashK, 0.25);
    ribbon(ctx, pts, { width: 20 - i * 4, taper: 0.25, outer: i === 0 ? '#4f1d18' : '#3a1310', inner: '#1a0706', trim: null, ink: 2.4, tatter: 2 });
  }

  // Petal coat-tails billowing outward (4 tattered ribbons).
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1;
    const back = i % 2 === 0;
    const ang = side * (0.45 + (back ? 0.3 : 0.05));
    const dx = Math.cos(Math.PI + ang * side * -1) * 0;
    const baseX = side * 8;
    const baseY = -74;
    const pts = ribbonChain(baseX, baseY, side * (0.35 + (back ? 0.6 : 0.25)) + Math.sin(t * 2.4 + i * 1.4) * 0.2, 0.9, 56 + i * 5, 5, t * 1.6, i * 1.3, 1 + a.dashK * 1.4, 0.2 + a.cast * 0.4);
    ribbon(ctx, pts, {
      width: 26 - i * 2, taper: 0.32, outer: back ? maroon : crimsonLight, inner: lining,
      trim: gold, ink: 2.6, tatter: 3, notch: 7, alpha: back ? 0.96 : 1,
    });
  }

  ctx.save();
  ctx.translate(0, float);

  // Floating pointed boots.
  inkFill(ctx, (c) => { c.moveTo(-12, -42); c.lineTo(-3, -44); c.lineTo(-6, -4); c.lineTo(-16, -8); c.closePath(); }, '#1b1424', { lw: 2.6 });
  inkFill(ctx, (c) => { c.moveTo(5, -44); c.lineTo(13, -42); c.lineTo(18, -8); c.lineTo(8, -3); c.closePath(); }, '#241a30', { lw: 2.6 });
  seam(ctx, (c) => { c.moveTo(-12, -14); c.lineTo(-6, -12); c.moveTo(10, -14); c.lineTo(16, -12); }, crimsonLight, 2, 0.9);

  // Layered maroon-crimson corset-coat torso.
  torso(ctx, {
    top: -142, bot: -70, sw: 28, hw: 15, fill: crimsonLight, lw: 3,
    shadowFn: (c) => { c.moveTo(4, -146); c.lineTo(32, -138); c.lineTo(18, -70); c.lineTo(2, -70); c.closePath(); },
    rim: '#ff9ab8',
  });
  // Corset panel + maroon waist.
  inkFill(ctx, (c) => { c.moveTo(-13, -124); c.lineTo(13, -124); c.lineTo(10, -76); c.lineTo(-10, -76); c.closePath(); }, maroon, { lw: 2.2 });
  seam(ctx, (c) => { c.moveTo(0, -122); c.lineTo(0, -78); }, gold, 1.5, 0.8);
  for (let i = 0; i < 3; i++) {
    seam(ctx, (c) => { c.moveTo(-9, -116 + i * 13); c.lineTo(9, -112 + i * 13); }, gold, 1.2, 0.7);
  }
  spec(ctx, -12, -132, 9, 2.8, -0.5, 0.55);
  // Gold-piped shoulders.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 28, -134, 12, 9, side * 0.34, 0, TAU); }, '#8f122c', { lw: 2.6 });
    seam(ctx, (c) => { c.arc(side * 28, -134, 9.2, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, gold, 2, 0.92);
    seam(ctx, (c) => { c.moveTo(side * 24, -128); c.lineTo(side * 34, -126); }, gold, 1.6, 0.8);
  }
  // High collar.
  inkFill(ctx, (c) => { c.moveTo(-16, -140); c.lineTo(-9, -152); c.lineTo(0, -140); c.lineTo(9, -152); c.lineTo(16, -140); c.closePath(); }, crimson, { lw: 2.4 });

  // Back arm.
  const backHand = handFrom(-27, -131, 2.5 + a.aim * 0.1, 46, 0);
  arm(ctx, -27, -131, backHand.x, backHand.y, 13, 9.5, '#1d1626', { bend: 0.36, rim: magenta, gauntlet: '#221a2e', glove: '#2b2038', seamCol: '#0c0813' });
  // Front arm casting chaos.
  const frontHand = handFrom(27, -131, a.aim, 46, a.recoil);
  arm(ctx, 27, -131, frontHand.x, frontHand.y, 13.5, 10, '#221a2e', { bend: 0.36, rim: magenta, gauntlet: '#2a2038', glove: '#d8a0b4', seamCol: '#0c0813' });
  // Fingerless gauntlet bands.
  seam(ctx, (c) => { c.moveTo(frontHand.x - 8, frontHand.y - 4); c.lineTo(frontHand.x + 4, frontHand.y + 6); }, crimsonLight, 2, 0.9);

  // Orbiting chaotic rune wisps + dark smoke tendrils around both hands.
  for (const hand of [frontHand, backHand]) {
    glow(ctx, hand.x, hand.y, 34, magenta, 0.5 + 0.18 * Math.sin(t * 6 + hand.x));
    for (let i = 0; i < 3; i++) {
      const ang = t * (2.6 + i * 0.5) + i * TAU / 3 + hand.x * 0.1;
      const rx = hand.x + Math.cos(ang) * (14 + i * 4);
      const ry = hand.y + Math.sin(ang * 1.3) * (10 + i * 3);
      starBurst(ctx, rx, ry, 4.4 - i * 0.6, 4, 0.36, ang, i === 0 ? '#ffd0e0' : magenta, rgba(INK, 0.8), 1.1);
      glow(ctx, rx, ry, 12, magenta, 0.55);
    }
    // Dark smoke tendril curling away.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hand.x, hand.y);
    ctx.bezierCurveTo(hand.x - 14, hand.y + 10, hand.x - 22 + Math.sin(t * 3) * 6, hand.y - 8, hand.x - 30, hand.y + 6);
    ctx.strokeStyle = rgba('#12060f', 0.75);
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = rgba(magenta, 0.55);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  if (a.recoil > 0.08) {
    starBurst(ctx, frontHand.x + Math.cos(a.aim) * 8, frontHand.y + Math.sin(a.aim) * 8, 11 * (0.4 + a.recoil), 5, 0.34, t * 8, '#ffe0ea', INK, 1.6);
  }

  // Head: pale, intense crimson-glow eyes, curved crimson-burgundy tiara.
  ctx.save();
  ctx.translate(2, -158);
  ctx.rotate(-0.05);
  // Flowing side hair locks.
  inkFill(ctx, (c) => { c.moveTo(-13, -8); c.quadraticCurveTo(-24, 4, -20 + Math.sin(t * 3) * 3, 26); c.quadraticCurveTo(-10, 20, -6, 8); c.closePath(); }, '#4f1d18', { lw: 2.4 });
  inkFill(ctx, (c) => { c.moveTo(13, -8); c.quadraticCurveTo(22, 6, 18 + Math.sin(t * 2.6) * 3, 28); c.quadraticCurveTo(9, 20, 6, 8); c.closePath(); }, '#3f1512', { lw: 2.4 });
  const face = (c) => {
    c.moveTo(-11, -8);
    c.quadraticCurveTo(-13, 4, -7, 12);
    c.quadraticCurveTo(0, 18, 8, 12);
    c.quadraticCurveTo(13, 3, 11, -9);
    c.quadraticCurveTo(4, -15, -8, -14);
    c.closePath();
  };
  inkFill(ctx, face, '#f0c8b4', { lw: 2.7 });
  shade(ctx, face, (c) => {
    c.beginPath(); c.moveTo(3, -14); c.lineTo(14, -6); c.lineTo(10, 14); c.lineTo(2, 14); c.closePath();
    c.fillStyle = rgba('#7a3340', 0.25); c.fill();
  });
  // Hair crown sweep.
  inkFill(ctx, (c) => {
    c.moveTo(-14, -4); c.bezierCurveTo(-18, -22, -8, -30, 3, -29);
    c.bezierCurveTo(14, -28, 19, -19, 15, -5);
    c.quadraticCurveTo(9, -13, 2, -14); c.quadraticCurveTo(-6, -14, -14, -4); c.closePath();
  }, '#5b211b', { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-8, -23); c.quadraticCurveTo(2, -27, 11, -21); }, '#8a3a2c', 1.6, 0.75);
  // Curved crimson-burgundy Tiara crown.
  inkFill(ctx, (c) => {
    c.moveTo(-16, -15);
    c.quadraticCurveTo(-18, -25, -7, -24);
    c.lineTo(-3, -31);
    c.lineTo(2, -25);
    c.lineTo(8, -32);
    c.lineTo(12, -23);
    c.quadraticCurveTo(19, -24, 16, -15);
    c.quadraticCurveTo(4, -21, -16, -15);
    c.closePath();
  }, '#a5122f', { lw: 2.6 });
  seam(ctx, (c) => { c.moveTo(-13, -18); c.quadraticCurveTo(2, -24, 13, -18); }, gold, 1.6, 0.85);
  for (const gx of [-7, 2, 10]) joint(ctx, gx, -22.4, 1.7, '#ff4d6d', { ink: 1.2 });
  glow(ctx, 2, -24, 22, magenta, 0.35);
  // Brows + glowing eyes.
  seam(ctx, (c) => { c.moveTo(-9, -5); c.lineTo(-2, -3.6); c.moveTo(9, -5); c.lineTo(2, -3.8); }, '#3a1512', 1.9, 0.95);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 5 + 0.7, -1, 2.1, 1.3, 0, 0, TAU);
    ctx.fillStyle = '#ff2d6f';
    ctx.fill();
    glow(ctx, sd * 5 + 0.7, -1, 8, '#ff2d6f', 0.55);
  }
  seam(ctx, (c) => { c.moveTo(-4, 7); c.quadraticCurveTo(1, 9, 6, 6.4); }, '#8e3040', 1.8, 0.9);
  ctx.restore();
  ctx.restore();
}

/* --------------------------------------------------------------------------
   REED RICHARDS — lean elastic arms, hex stretch-shield, F4 suit
   -------------------------------------------------------------------------- */

function reedArmElastic(ctx, sx, sy, ang, len, a, { w0 = 13, w1 = 7.5, coil = 1, dir = 1, extended = 0 } = {}) {
  const segs = 9;
  const pts = [];
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const spiral = Math.sin(u * Math.PI * 2.4 + a.t * 4.2 + sx * 0.1) * (8 + 10 * (1 - u)) * coil + Math.sin(u * Math.PI) * 12 * coil * dir;
    pts.push({
      x: sx + Math.cos(ang) * len * u + nx * spiral * (1 - u * 0.45),
      y: sy + Math.sin(ang) * len * u + ny * spiral * (1 - u * 0.45),
    });
  }
  const segLen = len / segs;
  for (let i = 0; i < segs; i++) {
    const u = i / segs;
    const wA = w0 + (w1 - w0) * u;
    const wB = w0 + (w1 - w0) * (u + 1 / segs);
    limb(ctx, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 0, 0, wA, wB, i > segs - 3 ? '#e8eef5' : '#3b5f92', {
      ink: i === segs - 1 || i === 0 ? 2.6 : 0, rimColor: '#b8ddff', rimAlpha: 0.65,
    });
  }
  // Re-ink outer contour + speed lines when extended.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= segs; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = rgba('#bfe4ff', 0.4);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  const tip = pts[segs];
  if (extended > 0.2) {
    ctx.save();
    ctx.strokeStyle = rgba('#d6efff', 0.55 * extended);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const o = (i - 1) * 7;
      ctx.beginPath();
      ctx.moveTo(sx + nx * o - Math.cos(ang) * 12, sy + ny * o - Math.sin(ang) * 12);
      ctx.lineTo(sx + nx * o - Math.cos(ang) * (34 + extended * 26), sy + ny * o - Math.sin(ang) * (34 + extended * 26));
      ctx.stroke();
    }
    ctx.restore();
  }
  // Glove hand.
  joint(ctx, tip.x, tip.y, w1 * 0.92, '#e8eef5', { ink: 2.4 });
  seam(ctx, (c) => { c.moveTo(tip.x - 4, tip.y - 2); c.lineTo(tip.x + 3, tip.y + 3); }, '#9fb2c8', 1.2, 0.8);
  return tip;
}

function drawReed(ctx, a) {
  const { t, ch } = a;
  const slate = '#33527f';
  const slateLight = '#436a9f';
  const white = '#e8eef5';
  const darkPiping = '#16233a';
  const rimC = '#b8ddff';

  strideLeg(ctx, a, -1, { hipY: -76, hipX: 13, thigh: '#2a456c', shin: slate, boot: white, bootTrim: slate, w: 14.5, rim: rimC, knee: '#2a456c' });
  strideLeg(ctx, a, 1, { hipY: -76, hipX: 13, thigh: '#33527f', shin: '#3d5e8f', boot: '#f2f6fb', bootTrim: slate, w: 14.5, rim: rimC, knee: '#33527f' });

  // Torso: slate-blue with crisp off-white side panels.
  torso(ctx, {
    top: -146, bot: -70, sw: 29, hw: 16, fill: slate, lw: 3,
    shadowFn: (c) => { c.moveTo(5, -150); c.lineTo(33, -140); c.lineTo(18, -70); c.lineTo(3, -70); c.closePath(); },
    rim: rimC,
  });
  inkFill(ctx, (c) => { c.moveTo(-27, -140); c.lineTo(-15, -142); c.lineTo(-9, -74); c.lineTo(-16, -72); c.closePath(); }, slateLight, { lw: 1.8 });
  inkFill(ctx, (c) => { c.moveTo(27, -140); c.lineTo(16, -142); c.lineTo(10, -74); c.lineTo(16, -72); c.closePath(); }, '#2a466f', { lw: 1.8 });
  // Dark chest piping + geometric 4 emblem.
  seam(ctx, (c) => { c.moveTo(0, -146); c.lineTo(0, -70); }, darkPiping, 2, 0.95);
  seam(ctx, (c) => { c.moveTo(-22, -126); c.lineTo(22, -126); }, darkPiping, 1.8, 0.85);
  seam(ctx, (c) => { c.moveTo(-18, -106); c.lineTo(18, -106); }, darkPiping, 1.8, 0.8);
  inkFill(ctx, (c) => { c.arc(2, -116, 9.4, 0, TAU); }, darkPiping, { lw: 2 });
  inkFill(ctx, (c) => { c.arc(2, -116, 7.2, 0, TAU); }, '#3f75d6', { lw: 1.4 });
  seam(ctx, (c) => { c.moveTo(-1, -120); c.lineTo(5, -120); c.lineTo(-1, -111); c.moveTo(4, -121); c.lineTo(4, -111); }, white, 2, 0.95);
  spec(ctx, -14, -136, 10, 3, -0.5, 0.5);
  // High collar.
  inkFill(ctx, (c) => { c.moveTo(-17, -144); c.lineTo(-11, -156); c.lineTo(0, -146); c.lineTo(11, -156); c.lineTo(17, -144); c.closePath(); }, white, { lw: 2.4 });
  seam(ctx, (c) => { c.moveTo(-10, -152); c.lineTo(0, -146); c.lineTo(10, -152); }, slate, 1.5, 0.85);
  // Utility belt.
  inkFill(ctx, (c) => { c.moveTo(-20, -80); c.lineTo(20, -80); c.lineTo(19, -70); c.lineTo(-19, -70); c.closePath(); }, darkPiping, { lw: 2.2 });
  inkFill(ctx, (c) => { c.rect(-4, -80, 8, 10); }, '#8fa4c0', { lw: 1.6 });

  // Shoulders.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 28, -137, 11, 8.4, side * 0.3, 0, TAU); }, side > 0 ? '#3d5e8f' : slate, { lw: 2.5 });
    seam(ctx, (c) => { c.arc(side * 28, -137, 8.6, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, rimC, 1.8, 0.75);
  }

  // Back elastic arm: tightly coiled at rest, uncoiling with motion.
  const backExt = Math.min(1, a.m * 0.4 + a.cast * 0.5);
  reedArmElastic(ctx, -27, -134, 2.5 - a.aim * 0.15, 46 + backExt * 26, a, { w0: 12, w1: 7, coil: 0.85 + backExt * 0.3, dir: -1, extended: backExt * 0.5 });

  // Front elastic arm whips toward the aim vector and lengthens on attack/cast.
  const attackExt = Math.max(a.cast, ch.lunge ? 0.9 : 0, a.recoil * 0.8);
  const whip = a.recoil * 0.25;
  const tip = reedArmElastic(ctx, 27, -134, a.aim + whip, 58 + attackExt * 46, a, { w0: 13.5, w1: 8, coil: 1 + attackExt * 0.2, dir: 1, extended: attackExt });

  // Stretch shield wall when blocking.
  if ((ch.guardCharges || 0) > 0 && (ch.spawnT || 0) <= 0) {
    const bx = 54;
    const by = -102;
    ctx.save();
    ctx.globalAlpha = 0.7 + 0.2 * Math.sin(t * 5);
    glow(ctx, bx, by, 44, '#8fd8ff', 0.42);
    hexGrid(ctx, bx, by, 20, 38, { color: '#d6efff', alpha: 0.85, size: 11.5, lw: 1.5, ink: 2.2 });
    ctx.strokeStyle = rgba('#d6efff', 0.8);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(bx, by, 22, 40, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(INK, 0.8);
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.ellipse(bx, by, 23.5, 41.5, 0, -1.1, 1.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(bx, by, 23.5, 41.5, 0, Math.PI - 1.1, Math.PI + 1.1);
    ctx.stroke();
    ctx.restore();
  }
  if (a.recoil > 0.1) {
    starBurst(ctx, tip.x, tip.y, 10 * (0.4 + a.recoil), 5, 0.34, t * 8, '#eaf6ff', INK, 1.5);
  }

  // Head: neat brown hair, silver temples, calm sharp features.
  ctx.save();
  ctx.translate(1, -162);
  inkFill(ctx, (c) => { c.moveTo(-6, 8); c.lineTo(7, 8); c.lineTo(6, 19); c.lineTo(-5, 19); c.closePath(); }, '#c79878', { lw: 2.2 });
  const face = (c) => {
    c.moveTo(-12, -8);
    c.quadraticCurveTo(-14, 4, -8, 12);
    c.quadraticCurveTo(0, 19, 8, 12);
    c.quadraticCurveTo(13, 3, 11, -9);
    c.quadraticCurveTo(4, -17, -9, -15);
    c.closePath();
  };
  inkFill(ctx, face, '#dcb08c', { lw: 2.7 });
  shade(ctx, face, (c) => {
    c.beginPath(); c.moveTo(3, -15); c.lineTo(13, -7); c.lineTo(10, 13); c.lineTo(2, 15); c.closePath();
    c.fillStyle = rgba('#6d4a33', 0.26); c.fill();
  });
  const hair = (c) => {
    c.moveTo(-14, -5);
    c.bezierCurveTo(-18, -22, -9, -31, 3, -30);
    c.bezierCurveTo(15, -29, 20, -19, 16, -5);
    c.quadraticCurveTo(10, -13, 4, -15);
    c.quadraticCurveTo(-4, -18, -11, -11);
    c.closePath();
  };
  inkFill(ctx, hair, '#5a3d2c', { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-8, -24); c.quadraticCurveTo(3, -29, 12, -21); }, '#8a654b', 1.7, 0.7);
  // Silver side-temples.
  for (const sd of [-1, 1]) {
    inkFill(ctx, (c) => { c.moveTo(sd * 15.5, -8); c.lineTo(sd * 11.6, -18); c.lineTo(sd * 9, -11); c.lineTo(sd * 12.6, -3); c.closePath(); }, '#e6edf5', { lw: 1.5 });
  }
  seam(ctx, (c) => { c.moveTo(-9, -4); c.lineTo(-2, -2.6); c.moveTo(9, -4); c.lineTo(2, -2.8); }, '#3a281c', 1.9, 0.95);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 5 + 0.6, -0.8, 1.9, 1.3, 0, 0, TAU);
    ctx.fillStyle = '#101620';
    ctx.fill();
    seam(ctx, (c) => { c.moveTo(sd * 5, -1.8); c.lineTo(sd * 5 + 2.6, -1.4); }, '#ffffff', 0.9, 0.9);
  }
  seam(ctx, (c) => { c.moveTo(0, -3); c.lineTo(-1.6, 4); c.lineTo(1.6, 4.6); }, rgba(INK, 0.55), 1.7);
  seam(ctx, (c) => { c.moveTo(-4.6, 8); c.quadraticCurveTo(0, 10.4, 5, 8); }, rgba(INK, 0.8), 1.9);
  ctx.restore();
}

export const HERO_ART_B = { thor: drawThor, wanda: drawWanda, reed: drawReed };
