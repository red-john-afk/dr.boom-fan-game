/* ==========================================================================
   DOOM'S CAMPAIGN — hero art group C: Baron Mordo (Chapter 2), Wong (Chapter 2)
   ========================================================================== */

import {
  INK, TAU, rgba, glow, inkFill, seam, shade, halftone, hatch, spec, rim, limb, joint,
  cel, ribbon, ribbonChain, starBurst, lightning, mandala, clamp,
} from './artUtils.js';
import { arm, handFrom, strideLeg, torso, capeFlow, trailRibbons, hexGrid, core } from './heroKit.js';

/* --------------------------------------------------------------------------
   BARON MORDO — disciplined martial mystic with the Staff of the Living Tribunal
   -------------------------------------------------------------------------- */

function drawMordo(ctx, a) {
  const { t, ch } = a;
  const olive = '#2b4a37';
  const forest = '#1c3529';
  const robeDark = '#0c1813';
  const bronze = '#b98a3a';
  const gold = '#d9a521';
  const coreCol = a.phase2 ? '#fff2a8' : '#8ff0c4';
  const bank = a.m * 0.05;

  // Robe skirt: long split mystic coat-tails.
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const pts = ribbonChain(side * 7, -72, side * (0.35 + a.m * 0.22) + Math.sin(t * 2.2 + i * 1.8) * 0.12, 0.92, 66, 5, t * 1.5, i * 1.6 + ch.phase, 0.8 + a.dashK, 0.18);
    ribbon(ctx, pts, { width: 34, taper: 0.36, outer: i === 0 ? forest : olive, inner: robeDark, trim: bronze, ink: 2.8, tatter: 3, notch: 7 });
  }

  // Legs in a wide martial stance.
  strideLeg(ctx, a, -1, { hipY: -74, hipX: 15, thigh: '#151c1a', shin: '#232d28', boot: '#2f3a33', bootTrim: bronze, w: 15.5, rim: '#8fd8b0', knee: '#1c2622' });
  strideLeg(ctx, a, 1, { hipY: -74, hipX: 15, thigh: '#1a231f', shin: '#2a352f', boot: '#3a463d', bootTrim: bronze, w: 15.5, rim: '#8fd8b0', knee: '#223029' });

  // Layered olive-green hooded robe torso.
  torso(ctx, {
    top: -144, bot: -70, sw: 31, hw: 18, fill: olive, lw: 3,
    shadowFn: (c) => { c.moveTo(5, -148); c.lineTo(35, -139); c.lineTo(20, -70); c.lineTo(3, -70); c.closePath(); },
    rim: '#8fd8b0',
  });
  // Crossed bronze chest sash.
  inkFill(ctx, (c) => { c.moveTo(-26, -140); c.lineTo(-15, -145); c.lineTo(19, -96); c.lineTo(12, -86); c.closePath(); }, bronze, { lw: 2.2 });
  bezelRing(ctx, 15, -102, 3.4, '#ffd600');
  inkFill(ctx, (c) => { c.moveTo(26, -140); c.lineTo(15, -145); c.lineTo(-18, -98); c.lineTo(-11, -88); c.closePath(); }, '#8f6a28', { lw: 2.2 });
  seam(ctx, (c) => { c.moveTo(-22, -138); c.lineTo(14, -91); }, '#ffe08a', 1.3, 0.75);
  seam(ctx, (c) => { c.moveTo(22, -138); c.lineTo(-13, -92); }, '#ffd600', 1.2, 0.5);
  // Robe folds on the skirt + waist cord.
  inkFill(ctx, (c) => { c.moveTo(-20, -80); c.lineTo(20, -80); c.lineTo(24, -50); c.lineTo(4, -58); c.lineTo(-6, -44); c.lineTo(-24, -54); c.closePath(); }, forest, { lw: 2.6 });
  seam(ctx, (c) => { c.moveTo(-22, -54); c.quadraticCurveTo(0, -48, 22, -54); }, bronze, 1.8, 0.8);
  hatch(ctx, (c) => { c.moveTo(6, -78); c.lineTo(22, -78); c.lineTo(24, -52); c.lineTo(8, -54); c.closePath(); }, { x: 6, y: -78, w: 18, h: 26 }, { alpha: 0.4, gap: 4, lw: 0.95 });
  inkFill(ctx, (c) => { c.moveTo(-21, -86); c.lineTo(21, -86); c.lineTo(20, -79); c.lineTo(-20, -79); c.closePath(); }, '#4a3418', { lw: 2 });
  for (const bx of [-12, 0, 12]) joint(ctx, bx, -82.5, 1.8, gold, { ink: 1.2 });

  // Shoulders with bronze trim.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 30, -135, 12.5, 9.2, side * 0.32, 0, TAU); }, side > 0 ? '#355a43' : '#274234', { lw: 2.7 });
    seam(ctx, (c) => { c.arc(side * 30, -135, 9.4, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, bronze, 2, 0.9);
  }

  // Back arm in a guarded martial fist.
  const backHand = handFrom(-29, -132, 2.3 + a.aim * 0.2, 44, 0);
  arm(ctx, -29, -132, backHand.x, backHand.y, 15, 11, '#263f30', { bend: 0.42, rim: '#8fd8b0', gauntlet: '#3a2c1d', glove: '#b98a3a', seamCol: '#1c130a' });
  seam(ctx, (c) => { c.moveTo(backHand.x - 6, backHand.y - 4); c.lineTo(backHand.x + 5, backHand.y + 5); }, '#6e5226', 2, 0.9);

  // Front arm swinging the Staff of the Living Tribunal.
  const swing = Math.sin(t * 2.6 + ch.phase) * 0.08 + a.cast * 0.5 * (ch.lunge && ch.lunge.phase === 'active' ? 1 : 0.3);
  const staffAng = a.aim + 0.22 + swing;
  const handP = handFrom(29, -132, a.aim, 46, a.recoil);
  arm(ctx, 29, -132, handP.x, handP.y, 16, 11.5, '#2c4837', { bend: 0.38, rim: '#a8ecc4', gauntlet: '#4a3822', glove: '#c99a45', seamCol: '#1c130a' });

  // Bronze-gold staff of the Living Tribunal.
  ctx.save();
  ctx.translate(handP.x, handP.y);
  ctx.rotate(staffAng);
  // Ribbon wrap trailing from the shaft.
  const wrap = ribbonChain(-18, 4, -0.85, 0.5 + Math.sin(t * 4) * 0.2, 40, 4, t * 2, ch.phase + 2, 1, 0.2);
  ribbon(ctx, wrap, { width: 9, taper: 0.4, outer: '#2f7a55', inner: '#0c3524', trim: bronze, ink: 2, tatter: 1 });
  // Shaft.
  inkFill(ctx, (c) => { c.rect(-34, -3.6, 88, 7.2); }, '#7d5327', { lw: 2.7 });
  seam(ctx, (c) => { c.moveTo(-32, -1.4); c.lineTo(52, -1.4); }, '#b4834a', 1.4, 0.75);
  for (const bx of [-22, -6, 12, 30]) {
    inkFill(ctx, (c) => { c.rect(bx, -4.6, 5, 9.2); }, bronze, { lw: 1.5 });
  }
  // Split claw head.
  inkFill(ctx, (c) => {
    c.moveTo(52, -5); c.quadraticCurveTo(68, -21, 84, -15);
    c.quadraticCurveTo(76, -9, 78, -2);
    c.lineTo(88, 0); c.lineTo(78, 2);
    c.quadraticCurveTo(76, 9, 84, 15);
    c.quadraticCurveTo(68, 21, 52, 5); c.closePath();
  }, bronze, { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(58, -4); c.quadraticCurveTo(70, -13, 79, -11); }, '#ffe08a', 1.7, 0.8);
  seam(ctx, (c) => { c.moveTo(58, 4); c.quadraticCurveTo(70, 13, 79, 11); }, '#6e4c1c', 1.5, 0.8);
  spec(ctx, 63, -9, 12, 2.8, -0.45, 0.8);
  // Spinning emerald-gold core held in the claws.
  const spin = t * 5;
  for (let i = 0; i < 3; i++) {
    const ang = spin + i * TAU / 3;
    const px = 68 + Math.cos(ang) * 7;
    const py = Math.sin(ang) * 7;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang * 2);
    inkFill(ctx, (c) => { c.rect(-2, -2, 4, 4); }, i === 0 ? '#fff3b0' : '#00e676', { lw: 1.3 });
    ctx.restore();
  }
  core(ctx, 68, 0, 5.6, coreCol, 0.9 + 0.1 * Math.sin(t * 9));
  ctx.restore();

  // Wide swing motion arc on cast / vault.
  if (a.cast > 0.05 || a.recoil > 0.1) {
    ctx.save();
    ctx.strokeStyle = rgba('#ffd600', 0.65 * Math.max(a.cast, a.recoil));
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(handP.x, handP.y, 74, staffAng - 0.7, staffAng + 0.25);
    ctx.stroke();
    ctx.strokeStyle = rgba('#00e676', 0.5 * Math.max(a.cast, a.recoil));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(handP.x, handP.y, 64, staffAng - 0.55, staffAng + 0.15);
    ctx.stroke();
    ctx.restore();
  }

  // Head: high collar, angular goatee, narrow intense eyes.
  ctx.save();
  ctx.translate(1, -160);
  // High hood collar behind.
  inkFill(ctx, (c) => { c.moveTo(-17, 10); c.quadraticCurveTo(-25, -10, -14, -24); c.lineTo(0, -18); c.lineTo(5, -2); c.lineTo(0, 12); c.closePath(); }, forest, { lw: 2.6 });
  inkFill(ctx, (c) => { c.moveTo(15, 10); c.quadraticCurveTo(22, -9, 12, -22); c.lineTo(3, -16); c.lineTo(5, 2); c.closePath(); }, '#162a20', { lw: 2.4 });
  inkFill(ctx, (c) => { c.moveTo(-6, 9); c.lineTo(7, 9); c.lineTo(6, 20); c.lineTo(-5, 20); c.closePath(); }, '#b98a6c', { lw: 2.2 });
  const face = (c) => {
    c.moveTo(-11, -8);
    c.quadraticCurveTo(-13, 4, -7, 12);
    c.quadraticCurveTo(0, 18, 8, 12);
    c.quadraticCurveTo(13, 3, 11, -9);
    c.quadraticCurveTo(4, -16, -8, -15);
    c.closePath();
  };
  inkFill(ctx, face, '#cfa182', { lw: 2.7 });
  shade(ctx, face, (c) => {
    c.beginPath(); c.moveTo(3, -15); c.lineTo(13, -7); c.lineTo(10, 13); c.lineTo(2, 14); c.closePath();
    c.fillStyle = rgba('#4a2b1c', 0.3); c.fill();
  });
  // Slicked dark hair with grey streak.
  inkFill(ctx, (c) => {
    c.moveTo(-13, -5); c.bezierCurveTo(-16, -22, -8, -29, 3, -28);
    c.bezierCurveTo(14, -27, 19, -18, 15, -4);
    c.quadraticCurveTo(8, -14, 2, -15); c.quadraticCurveTo(-6, -16, -13, -5); c.closePath();
  }, '#15181a', { lw: 2.7 });
  seam(ctx, (c) => { c.moveTo(-7, -22); c.quadraticCurveTo(2, -27, 10, -20); }, '#8a9499', 1.5, 0.7);
  // Sharp angular goatee.
  inkFill(ctx, (c) => { c.moveTo(-6, 9); c.lineTo(8, 9); c.lineTo(4, 17); c.lineTo(1, 25); c.lineTo(-3, 17); c.closePath(); }, '#17191b', { lw: 2 });
  seam(ctx, (c) => { c.moveTo(-3, 11); c.lineTo(5, 11); }, '#4c5357', 1.1, 0.8);
  // Narrow intense eyes with faint gold glint.
  seam(ctx, (c) => { c.moveTo(-10, -4.4); c.lineTo(-2, -2.8); c.moveTo(10, -4.4); c.lineTo(2, -3); }, '#0d0f10', 2.1, 0.95);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 5 + 0.6, -0.8, 2.1, 1.1, 0, 0, TAU);
    ctx.fillStyle = a.phase2 ? '#ffe57f' : '#e8d9a8';
    ctx.fill();
    if (a.phase2) glow(ctx, sd * 5 + 0.6, -0.8, 9, '#ffd600', 0.5);
  }
  ctx.restore();

  // Phase 2: twin halo rings orbit the staff core.
  if (a.phase2) {
    glow(ctx, handP.x + Math.cos(staffAng) * 68, handP.y + Math.sin(staffAng) * 68, 46, '#ffd600', 0.5);
  }
}

function bezelRing(ctx, x, y, r, color) {
  inkFill(ctx, (c) => { c.arc(x, y, r + 1.2, 0, TAU); }, '#0a1016', { lw: 1.2 });
  inkFill(ctx, (c) => { c.arc(x, y, r, 0, TAU); }, color, { lw: 1 });
  glow(ctx, x, y, r * 4, color, 0.5);
}

/* --------------------------------------------------------------------------
   WONG — broad armored sorcerer-master with twin Tao Mandala fans
   -------------------------------------------------------------------------- */

function drawWong(ctx, a) {
  const { t, ch } = a;
  const plum = '#4c1a35';
  const plumLight = '#64244a';
  const charcoal = '#23252d';
  const gold = '#ffd600';
  const bronze = '#b98a3a';
  const wardUp = !!ch.wardUp;

  // Sturdy legs.
  strideLeg(ctx, a, -1, { hipY: -74, hipX: 17, thigh: charcoal, shin: '#2d3039', boot: '#3c2a24', bootTrim: gold, w: 18, rim: '#ffd98a', knee: '#3a3d47' });
  strideLeg(ctx, a, 1, { hipY: -74, hipX: 17, thigh: '#2a2c35', shin: '#323540', boot: '#46312a', bootTrim: gold, w: 18, rim: '#ffd98a', knee: '#434752' });

  // Tunic skirt with gold trim.
  const skirt = (c) => {
    c.moveTo(-26, -82); c.lineTo(26, -82);
    c.quadraticCurveTo(32, -58, 30, -40);
    c.lineTo(10, -48); c.lineTo(2, -36); c.lineTo(-10, -48);
    c.lineTo(-30, -40); c.quadraticCurveTo(-32, -58, -26, -82);
    c.closePath();
  };
  inkFill(ctx, skirt, plum, { lw: 3 });
  hatch(ctx, skirt, { x: 2, y: -82, w: 28, h: 46 }, { alpha: 0.42, gap: 4.4, lw: 1 });
  halftone(ctx, skirt, { x: -26, y: -70, w: 22, h: 30 }, { alpha: 0.18, spacing: 4.6 });
  seam(ctx, (c) => { c.moveTo(-24, -42); c.lineTo(-8, -48); c.lineTo(2, -38); c.lineTo(12, -48); c.lineTo(26, -42); }, gold, 2, 0.85);
  seam(ctx, (c) => { c.moveTo(0, -80); c.lineTo(0, -44); }, rgba(INK, 0.6), 1.2);

  // Broad quilted torso: plum-maroon with charcoal center panel.
  torso(ctx, {
    top: -146, bot: -72, sw: 36, hw: 21, fill: plum, lw: 3.2,
    shadowFn: (c) => { c.moveTo(6, -150); c.lineTo(40, -138); c.lineTo(24, -70); c.lineTo(4, -70); c.closePath(); },
    rim: '#ffd98a',
  });
  inkFill(ctx, (c) => { c.moveTo(-13, -142); c.lineTo(13, -142); c.lineTo(11, -74); c.lineTo(-11, -74); c.closePath(); }, charcoal, { lw: 2.2 });
  // Quilted diamond stitching.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-13, -142, 26, 68);
  ctx.clip();
  ctx.strokeStyle = rgba('#6d6f7e', 0.55);
  ctx.lineWidth = 1.1;
  for (let i = -80; i < 100; i += 11) {
    ctx.beginPath(); ctx.moveTo(i, -142); ctx.lineTo(i + 68, -74); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, -74); ctx.lineTo(i + 68, -142); ctx.stroke();
  }
  ctx.restore();
  // Crossed leather relic harness with gold buckles.
  inkFill(ctx, (c) => { c.moveTo(-28, -140); c.lineTo(-17, -146); c.lineTo(22, -88); c.lineTo(13, -80); c.closePath(); }, '#4a2f1b', { lw: 2.3 });
  inkFill(ctx, (c) => { c.moveTo(28, -140); c.lineTo(17, -146); c.lineTo(-22, -88); c.lineTo(-13, -80); c.closePath(); }, '#3a2414', { lw: 2.3 });
  seam(ctx, (c) => { c.moveTo(-24, -139); c.lineTo(16, -86); }, '#9a6a3c', 1.3, 0.7);
  seam(ctx, (c) => { c.moveTo(24, -139); c.lineTo(-16, -86); }, '#9a6a3c', 1.3, 0.6);
  for (const [bx, by] of [[-16, -127], [16, -127], [0, -110]]) {
    inkFill(ctx, (c) => { c.arc(bx, by, 4.2, 0, TAU); }, gold, { lw: 1.8 });
    inkFill(ctx, (c) => { c.arc(bx, by, 1.6, 0, TAU); }, '#4a3418', { lw: 0 });
  }
  // Relic medallions on the harness.
  inkFill(ctx, (c) => { c.arc(0, -134, 6.2, 0, TAU); }, gold, { lw: 2 });
  bezelRing(ctx, 0, -134, 2.6, '#b388ff');
  // Stone-gold waist sash.
  inkFill(ctx, (c) => { c.moveTo(-28, -80); c.lineTo(28, -80); c.lineTo(26, -68); c.lineTo(-26, -68); c.closePath(); }, '#5c4320', { lw: 2.4 });
  for (const bx of [-18, -8, 8, 18]) joint(ctx, bx, -74, 2, gold, { ink: 1.2 });

  // Heavy beveled gold-trimmed shoulder plates.
  for (const side of [-1, 1]) {
    const px = side * 36 + 1;
    const path = (c) => {
      c.moveTo(px - 15 * side, -150);
      c.quadraticCurveTo(px + 5 * side, -164, px + 20 * side, -146);
      c.quadraticCurveTo(px + 19 * side, -126, px + 6 * side, -122);
      c.quadraticCurveTo(px - 8 * side, -126, px - 13 * side, -138);
      c.closePath();
    };
    inkFill(ctx, path, '#332b3a', { lw: 3.1 });
    hatch(ctx, path, { x: Math.min(px - 16, px + 4), y: -160, w: 36, h: 40 }, { alpha: 0.42, gap: 4.4, lw: 1 });
    seam(ctx, (c) => { c.arc(px + 2 * side, -142, 11.5, side > 0 ? -1.7 : 1.4, side > 0 ? 0.4 : 1.7); }, side > 0 ? '#ffe08a' : gold, 2.6, 0.92);
    seam(ctx, (c) => { c.moveTo(px - 11 * side, -134); c.quadraticCurveTo(px + 2 * side, -126, px + 15 * side, -134); }, gold, 2.4, 0.9);
    spec(ctx, px + 5 * side, -150, 13, 3.6, side * -0.55, 0.9);
  }

  // Back arm with mandala fan.
  const backHand = handFrom(-33, -132, 2.42 + a.aim * 0.15, 48, 0);
  arm(ctx, -33, -132, backHand.x, backHand.y, 19, 14.5, plumLight, { bend: 0.4, rim: '#ffd98a', gauntlet: charcoal, glove: '#c99a45', seamCol: '#121218' });
  taoFan(ctx, backHand.x - 4, backHand.y + 2, t * 2.4, -1, 22);
  // Front arm sweeping a golden Tao Mandala whip.
  const sweep = Math.sin(t * 3.1 + ch.phase) * 0.2 + a.cast * 0.6;
  const frontHand = handFrom(33, -132, a.aim + sweep * 0.35, 50, a.recoil);
  arm(ctx, 33, -132, frontHand.x, frontHand.y, 20, 15, plumLight, { bend: 0.34, rim: '#ffe9a8', gauntlet: charcoal, glove: '#d4a64c', seamCol: '#121218' });
  seam(ctx, (c) => { c.moveTo(frontHand.x - 8, frontHand.y - 5); c.lineTo(frontHand.x + 6, frontHand.y + 6); }, gold, 2.2, 0.9);
  taoFan(ctx, frontHand.x + Math.cos(a.aim) * 10, frontHand.y + Math.sin(a.aim) * 10, t * 3.2, 1, 26 + a.cast * 14, a.aim);

  // Shimmering carved gold rune dome when Sanctuary Ward is up.
  if (wardUp) {
    ctx.save();
    ctx.globalAlpha = 0.7 + 0.22 * Math.sin(t * 5);
    glow(ctx, 0, -80, 96, '#ffd600', 0.32);
    const dome = (c) => {
      c.moveTo(-58, -6);
      c.bezierCurveTo(-62, -86, -34, -134, 0, -134);
      c.bezierCurveTo(34, -134, 62, -86, 58, -6);
    };
    ctx.beginPath();
    ctx.moveTo(-58, -6);
    ctx.bezierCurveTo(-62, -86, -34, -134, 0, -134);
    ctx.bezierCurveTo(34, -134, 62, -86, 58, -6);
    ctx.strokeStyle = rgba(INK, 0.85);
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = rgba('#ffd600', 0.9);
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = -t * 24;
    ctx.beginPath();
    ctx.arc(0, -4, 52, Math.PI * 1.08, Math.PI * 1.92);
    ctx.strokeStyle = rgba('#fff3b0', 0.85);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash([]);
    // Carved rune ticks around the dome.
    for (let i = 0; i < 7; i++) {
      const ang = Math.PI + (i + 0.5) * Math.PI / 7;
      const rx = Math.cos(ang) * 52;
      const ry = -4 + Math.sin(ang) * 52;
      const tx = Math.cos(ang) * 42;
      const ty = -4 + Math.sin(ang) * 42;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = rgba('#fff3b0', 0.85);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Head: calm stern brow, short black hair, trimmed beard.
  ctx.save();
  ctx.translate(2, -160);
  inkFill(ctx, (c) => { c.moveTo(-8, 8); c.lineTo(8, 8); c.lineTo(8, 20); c.lineTo(-7, 20); c.closePath(); }, '#b4835f', { lw: 2.2 });
  const face = (c) => {
    c.moveTo(-14, -8);
    c.quadraticCurveTo(-16, 5, -9, 13);
    c.quadraticCurveTo(0, 21, 10, 13);
    c.quadraticCurveTo(16, 4, 14, -9);
    c.quadraticCurveTo(5, -17, -10, -15);
    c.closePath();
  };
  inkFill(ctx, face, '#c8946c', { lw: 2.8 });
  shade(ctx, face, (c) => {
    c.beginPath(); c.moveTo(4, -16); c.lineTo(16, -7); c.lineTo(12, 14); c.lineTo(3, 16); c.closePath();
    c.fillStyle = rgba('#5a3721', 0.3); c.fill();
  });
  // Short cropped hair.
  inkFill(ctx, (c) => {
    c.moveTo(-15, -6); c.bezierCurveTo(-18, -23, -9, -30, 3, -29);
    c.bezierCurveTo(15, -28, 20, -19, 16, -5);
    c.quadraticCurveTo(9, -13, 2, -14); c.quadraticCurveTo(-7, -15, -15, -6); c.closePath();
  }, '#141315', { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-6, -23); c.quadraticCurveTo(4, -27, 12, -20); }, '#4c464e', 1.5, 0.7);
  // Trimmed beard along the jaw.
  inkFill(ctx, (c) => { c.moveTo(-11, 6); c.quadraticCurveTo(-10, 15, -1, 20); c.quadraticCurveTo(9, 17, 11, 7); c.quadraticCurveTo(4, 12, -3, 11); c.closePath(); }, '#1b1819', { lw: 1.8 });
  seam(ctx, (c) => { c.moveTo(-11, -4); c.lineTo(-2, -2.2); c.moveTo(11, -4); c.lineTo(2, -2.4); }, '#141315', 2.3, 0.95);
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sd * 6 + 0.4, -0.4, 2, 1.3, 0, 0, TAU);
    ctx.fillStyle = '#12100f';
    ctx.fill();
    seam(ctx, (c) => { c.moveTo(sd * 6 - 1.4, -1.4); c.lineTo(sd * 6 + 1.2, -1.2); }, '#ffffff', 0.9, 0.9);
  }
  seam(ctx, (c) => { c.moveTo(-4, 7.4); c.quadraticCurveTo(0, 8.8, 4.4, 7); }, rgba(INK, 0.75), 1.8);
  ctx.restore();
}

function taoFan(ctx, x, y, angle, dir, size, aim = null) {
  glow(ctx, x, y, size * 1.8, '#ffd600', 0.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.9);
  ctx.rotate(aim === null ? 0 : aim);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const a0 = angle * dir + i * TAU / 3;
    ctx.beginPath();
    ctx.arc(0, 0, size, a0, a0 + 1.5);
    ctx.strokeStyle = rgba(INK, 0.75);
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size, a0, a0 + 1.5);
    ctx.strokeStyle = i === 0 ? '#fff3b0' : '#ffd600';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.66, a0 + 0.2, a0 + 1.3);
    ctx.strokeStyle = '#ffb300';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.26, 0, TAU);
  ctx.fillStyle = '#fff7c2';
  ctx.fill();
  ctx.restore();
  glow(ctx, x, y, size * 0.8, '#ffffff', 0.35);
}

export const HERO_ART_C = { mordo: drawMordo, wong: drawWong };
