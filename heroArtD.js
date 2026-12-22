/* ==========================================================================
   DOOM'S CAMPAIGN — hero art group D: Captain America & Iron Man (Chapter 2)
   ========================================================================== */

import {
  INK, TAU, rgba, glow, inkFill, seam, shade, halftone, hatch, spec, rim, limb, joint,
  cel, ribbon, ribbonChain, starBurst, lightning, mandala, clamp,
} from './artUtils.js';
import { arm, handFrom, strideLeg, torso, capeFlow, trailRibbons, hexGrid, core } from './heroKit.js';

/* --------------------------------------------------------------------------
   CAPTAIN AMERICA — triangular soldier silhouette + vibranium shield
   -------------------------------------------------------------------------- */

function star(ctx, x, y, r, points = 5, inner = 0.42, fill = '#ffffff', lw = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function capShield(ctx, x, y, r, rot = 0, shine = 1, brace = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, 0.96);
  // Ink shadow + outer rim.
  inkFill(ctx, (c) => { c.arc(0, 0, r + 2.6, 0, TAU); }, '#0a0d14', { lw: 0 });
  const ring = (rr, col) => inkFill(ctx, (c) => { c.arc(0, 0, rr, 0, TAU); }, col, { lw: 1.8 });
  ring(r, '#c21427');
  ring(r * 0.82, '#eef3fb');
  ring(r * 0.64, '#c21427');
  ring(r * 0.44, '#1b3a7a');
  // Brushed-metal sheen wedge.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, TAU);
  ctx.clip();
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, `rgba(255,255,255,${0.42 * shine})`);
  grad.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(4,6,12,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, -2.5, -1.25);
  ctx.closePath();
  ctx.fillStyle = `rgba(255,255,255,${0.28 * shine})`;
  ctx.fill();
  ctx.strokeStyle = rgba(INK, 0.28);
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const ang = i * TAU / 10;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r * 0.45, Math.sin(ang) * r * 0.45);
    ctx.lineTo(Math.cos(ang) * r * 0.98, Math.sin(ang) * r * 0.98);
    ctx.stroke();
  }
  ctx.restore();
  // Brushed-metal highlight arcs.
  seam(ctx, (c) => { c.arc(0, 0, r * 0.9, -2.5, -1.2); }, '#ffffff', 2.2, 0.85);
  seam(ctx, (c) => { c.arc(0, 0, r * 0.72, -2.3, -1.3); }, '#ffffff', 1.4, 0.6);
  // Central white star on the blue disc.
  star(ctx, 0, 0, r * 0.36, 5, 0.42, '#f4f8ff', 1.4);
  inkFill(ctx, (c) => { c.arc(0, 0, r * 0.44, 0, TAU); }, 'rgba(0,0,0,0)', { lw: 2.2 });
  inkFill(ctx, (c) => { c.arc(0, 0, r, 0, TAU); }, 'rgba(0,0,0,0)', { lw: 2.8 });
  ctx.restore();
  if (brace > 0) {
    glow(ctx, x, y, r * 2.1, '#9fe4ff', 0.35 + 0.25 * brace);
    // Sharp white-blue deflection arc in front of the shield.
    ctx.save();
    ctx.strokeStyle = rgba('#e8fbff', 0.85 * Math.min(1, brace));
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.28, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = rgba('#6fd8ff', 0.65 * Math.min(1, brace));
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.44, -0.85, 0.85);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCap(ctx, a) {
  const { t, ch } = a;
  const navy = '#243a62';
  const navyDark = '#182846';
  const crimson = '#b5121f';
  const white = '#eef3fb';
  const leather = '#5b3b24';
  const brace = clamp(ch.braceT || 0, 0, 1);
  const shieldOut = (ch.shieldOut || 0) > 0;

  // Legs: tactical navy with heavy boots.
  strideLeg(ctx, a, -1, { hipY: -76, hipX: 15, thigh: navyDark, shin: navy, boot: '#5a2c22', bootTrim: '#e8d9c2', w: 16, rim: '#9fd8ff', knee: '#2f4a78' });
  strideLeg(ctx, a, 1, { hipY: -76, hipX: 15, thigh: navy, shin: '#2c4674', boot: '#6a3428', bootTrim: '#f4e9d6', w: 16, rim: '#9fd8ff', knee: '#35538a' });
  // White boot cuffs + knee pads.
  seam(ctx, (c) => { c.moveTo(-26, -15); c.lineTo(-2, -15); c.moveTo(4, -15); c.lineTo(28, -15); }, white, 2.2, 0.7);
  // Thigh strap + holster.
  inkFill(ctx, (c) => { c.moveTo(-24, -54); c.lineTo(-8, -52); c.lineTo(-9, -44); c.lineTo(-25, -46); c.closePath(); }, leather, { lw: 1.8 });
  inkFill(ctx, (c) => { c.rect(-20, -48, 7, 9); }, '#2a1c12', { lw: 1.5 });

  // Shield resting on the back when not thrown or braced.
  if (!shieldOut && brace <= 0.02) capShield(ctx, -26, -112, 36, -0.35 + Math.sin(t * 1.6 + ch.phase) * 0.04, 0.7, 0);

  // Heroic triangular torso: navy-slate suit.
  torso(ctx, {
    top: -148, bot: -70, sw: 37, hw: 19, fill: navy, lw: 3.1,
    shadowFn: (c) => { c.moveTo(6, -152); c.lineTo(41, -140); c.lineTo(22, -70); c.lineTo(4, -70); c.closePath(); },
    rim: '#9fd8ff',
  });
  // Textured vertical tactical ribs on the flanks.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      seam(ctx, (c) => { c.moveTo(side * (26 - i * 2), -134 + i * 4); c.lineTo(side * (18 - i * 1.4), -86 + i * 2); }, rgba(INK, 0.5), 1.2, 0.8);
    }
  }
  // Sculpted white star on the chest disc.
  inkFill(ctx, (c) => { c.arc(1, -122, 16, 0, TAU); }, navyDark, { lw: 2.2 });
  inkFill(ctx, (c) => { c.arc(1, -122, 13.4, 0, TAU); }, white, { lw: 1.4 });
  star(ctx, 1, -122, 10.5, 5, 0.42, '#b5121f', 0);
  glow(ctx, 1, -122, 26, '#ffe08a', 0.16);
  // Crimson-white abdominal ribs.
  for (let i = 0; i < 4; i++) {
    const y = -100 + i * 7.4;
    inkFill(ctx, (c) => { c.moveTo(-15 + i * 0.6, y); c.lineTo(15 - i * 0.6, y); c.lineTo(14 - i * 0.6, y + 4.2); c.lineTo(-14 + i * 0.6, y + 4.2); c.closePath(); }, i % 2 === 0 ? crimson : white, { lw: 1.5 });
  }
  // Brown leather shoulder straps + chest strap.
  inkFill(ctx, (c) => { c.moveTo(-27, -148); c.lineTo(-17, -151); c.lineTo(-3, -78); c.lineTo(-12, -78); c.closePath(); }, leather, { lw: 2.1 });
  inkFill(ctx, (c) => { c.moveTo(27, -148); c.lineTo(17, -151); c.lineTo(3, -78); c.lineTo(12, -78); c.closePath(); }, leather, { lw: 2.1 });
  seam(ctx, (c) => { c.moveTo(-22, -144); c.lineTo(-9, -80); }, '#9a6a3c', 1.2, 0.7);
  inkFill(ctx, (c) => { c.arc(-9, -136, 3.4, 0, TAU); }, '#d9b25a', { lw: 1.4 });
  inkFill(ctx, (c) => { c.arc(9, -136, 3.4, 0, TAU); }, '#d9b25a', { lw: 1.4 });
  // Tactical utility belt with pouches.
  inkFill(ctx, (c) => { c.moveTo(-24, -80); c.lineTo(24, -80); c.lineTo(23, -68); c.lineTo(-23, -68); c.closePath(); }, leather, { lw: 2.4 });
  for (const bx of [-17, -6, 8, 18]) {
    inkFill(ctx, (c) => { c.rect(bx - 4.6, -80, 9.2, 12); }, ['#6b472c', '#55361f', '#6b472c', '#4a2e1a'][Math.floor((bx + 17) / 8) % 4], { lw: 1.9 });
    seam(ctx, (c) => { c.moveTo(bx - 3.6, -74); c.lineTo(bx + 3.6, -74); }, gold, 1.2, 0.8);
  }
  inkFill(ctx, (c) => { c.rect(-3.6, -80, 7.2, 9); }, '#d9b25a', { lw: 1.5 });

  // Shoulders.
  for (const side of [-1, 1]) {
    inkFill(ctx, (c) => { c.ellipse(side * 35, -139, 13, 9.6, side * 0.3, 0, TAU); }, side > 0 ? '#2c4674' : navyDark, { lw: 2.7 });
    seam(ctx, (c) => { c.arc(side * 35, -139, 10, side > 0 ? -1.6 : 1.4, side > 0 ? 0.2 : 1.9); }, white, 2, 0.72);
    inkFill(ctx, (c) => { c.rect(side * 35 - 4, -144, 8, 5); }, crimson, { lw: 1.4 });
  }

  // Back arm.
  const backHand = handFrom(-32, -136, 2.4 + a.aim * 0.15, 48, a.recoil * 0.2);
  arm(ctx, -32, -136, backHand.x, backHand.y, 17, 12.5, navyDark, { bend: 0.4, rim: '#9fd8ff', gauntlet: '#6b4a30', glove: '#b5121f', seamCol: '#1c130a' });

  // Front arm: braces the shield forward, or cocks back to throw.
  let frontHand;
  if (brace > 0.05) {
    frontHand = { x: 46, y: -110 + Math.sin(t * 5) * 1.5 };
    arm(ctx, 33, -136, frontHand.x, frontHand.y, 17.5, 13, navy, { bend: -0.2, rim: '#bfe9ff', gauntlet: '#6b4a30', glove: '#b5121f', seamCol: '#1c130a' });
    capShield(ctx, 62, -112, 42, 0, 1, brace);
    // White-blue deflection sparks.
    for (let i = 0; i < 4; i++) {
      const ang = -0.9 + i * 0.6 + Math.sin(t * 22 + i) * 0.1;
      lightning(ctx, 62 + Math.cos(ang) * 34, -112 + Math.sin(ang) * 34, 62 + Math.cos(ang) * (52 + 6 * Math.sin(t * 16 + i)), -112 + Math.sin(ang) * 52, 4, 3, '#bfefff', 1.6, 0.85);
    }
  } else {
    frontHand = handFrom(33, -136, shieldOut ? a.aim + 0.1 : a.aim, 50, a.recoil);
    arm(ctx, 33, -136, frontHand.x, frontHand.y, 17.5, 13, navy, { bend: 0.34, rim: '#bfe9ff', gauntlet: '#6b4a30', glove: '#b5121f', seamCol: '#1c130a' });
    seam(ctx, (c) => { c.arc(frontHand.x, frontHand.y, 7.4, 0, TAU); }, white, 1.8, 0.8);
    if (shieldOut) {
      // Fresh throw arc.
      ctx.save();
      ctx.strokeStyle = rgba('#e8f6ff', 0.55);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(33, -136, 52, a.aim - 0.5, a.aim + 0.25);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Head: winged navy cowl with chin strap + sharp "A" brow crest.
  ctx.save();
  ctx.translate(1, -162);
  // Exposed jaw/chin.
  inkFill(ctx, (c) => { c.moveTo(-10, 4); c.lineTo(11, 4); c.quadraticCurveTo(9, 16, 0, 19); c.quadraticCurveTo(-8, 16, -10, 4); c.closePath(); }, '#d8a480', { lw: 2.5 });
  seam(ctx, (c) => { c.moveTo(-4, 12); c.quadraticCurveTo(0, 13.4, 4.6, 11.6); }, rgba(INK, 0.75), 1.8);
  const cowl = (c) => {
    c.moveTo(-15, 2);
    c.bezierCurveTo(-18, -19, -8, -30, 3, -30);
    c.bezierCurveTo(15, -29, 21, -18, 16, 2);
    c.quadraticCurveTo(8, -3, 2, 4);
    c.quadraticCurveTo(-6, -2, -15, 2);
    c.closePath();
  };
  inkFill(ctx, cowl, navy, { lw: 2.9 });
  halftone(ctx, cowl, { x: 4, y: -30, w: 18, h: 32 }, { alpha: 0.2, spacing: 3.8 });
  seam(ctx, (c) => { c.moveTo(0, -29); c.lineTo(0, -6); }, rgba(INK, 0.7), 1.5);
  spec(ctx, -4, -23, 12, 3.2, -0.35, 0.85);
  // White brow "A" crest.
  inkFill(ctx, (c) => { c.moveTo(-2, -27); c.lineTo(3, -27); c.lineTo(7, -9); c.lineTo(2, -9); c.lineTo(1, -13); c.lineTo(-2, -13); c.lineTo(-3, -9); c.lineTo(-7, -9); c.closePath(); }, white, { lw: 1.7 });
  seam(ctx, (c) => { c.moveTo(-1.6, -16); c.lineTo(2.4, -16); }, navy, 1.5, 0.95);
  // White cowl wings + eye openings.
  for (const sd of [-1, 1]) {
    inkFill(ctx, (c) => { c.moveTo(sd * 15, -12); c.lineTo(sd * 20, -18); c.lineTo(sd * 15, -16); c.lineTo(sd * 12, -8); c.closePath(); }, white, { lw: 1.3 });
    inkFill(ctx, (c) => { c.moveTo(sd * 7.4 + 0.5, -9.4); c.lineTo(sd * 13, -10.4); c.lineTo(sd * 12.4, -4.4); c.lineTo(sd * 6.4, -4.6); c.closePath(); }, '#0b1019', { lw: 1.5 });
    seam(ctx, (c) => { c.moveTo(sd * 9, -8.4); c.lineTo(sd * 11.6, -8.8); }, '#ffffff', 1.1, 0.85);
  }
  // Chin strap.
  seam(ctx, (c) => { c.moveTo(-11, 3); c.quadraticCurveTo(0, 7, 11, 3); }, '#3a2414', 2.2, 0.95);
  ctx.restore();
  if (a.recoil > 0.1) starBurst(ctx, frontHand.x, frontHand.y, 9 * (0.4 + a.recoil), 5, 0.34, t * 7, '#eaf8ff', INK, 1.5);
}

/* --------------------------------------------------------------------------
   IRON MAN — crimson & antique-gold flying armor, Arc Reactor, thruster plumes
   -------------------------------------------------------------------------- */

function drawIronMan(ctx, a) {
  const { t, ch } = a;
  const float = -14 + Math.sin(t * 2.4 + ch.phase) * 5;
  const crimson = '#b0121c';
  const crimsonLight = '#d92a32';
  const crimsonDark = '#6e0a12';
  const gold = '#d9a521';
  const goldLight = '#f2cb63';
  const cyan = '#7fe9ff';
  const over = a.phase2;
  const heat = over ? '#ff3b2f' : cyan;
  const castK = a.cast;

  // Flickering cyan-white jet plumes below both thruster boots.
  for (const side of [-1, 1]) {
    const fx = side * 13;
    const flick = 0.75 + 0.25 * Math.sin(t * 41 + side * 2.5) * Math.sin(t * 17 + side);
    const len = (24 + a.m * 10 + a.dashK * 26) * flick;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flame = (c) => {
      c.moveTo(fx - 6, -24);
      c.quadraticCurveTo(fx - 8, -24 + len * 0.55, fx, -24 + len);
      c.quadraticCurveTo(fx + 8, -24 + len * 0.55, fx + 6, -24);
      c.closePath();
    };
    inkFill(ctx, flame, rgba('#bff4ff', 0.85), { lw: 0 });
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(fx - 2.8, -24);
    ctx.lineTo(fx, -24 + len * 0.72);
    ctx.lineTo(fx + 2.8, -24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    glow(ctx, fx, -22 + len * 0.3, 22, cyan, 0.55);
    if (over) glow(ctx, fx, -22 + len * 0.3, 18, heat, 0.45);
  }

  ctx.save();
  ctx.translate(0, float + a.bob * 0.2);

  // Armored legs with thruster boots.
  for (const side of [-1, 1]) {
    const st = a.stride * side;
    const lx = side * 13 + st * 6;
    const ly = -4 - Math.max(0, st) * 5;
    limb(ctx, side * 11, -70, lx, -26, 0, 0, 17, 13.5, side > 0 ? crimson : crimsonDark, { ink: 2.9, rimColor: '#ffb8a8' });
    joint(ctx, lx, -26, 8, gold, { ink: 2.2 });
    // Armored boot.
    inkFill(ctx, (c) => {
      c.moveTo(lx - 9, -24); c.lineTo(lx + 10, -24); c.lineTo(lx + 13, -8); c.lineTo(lx + 6, -2); c.lineTo(lx - 9, -2); c.lineTo(lx - 12, -10); c.closePath();
    }, side > 0 ? crimsonLight : crimson, { lw: 2.9 });
    seam(ctx, (c) => { c.moveTo(lx - 8, -14); c.lineTo(lx + 10, -14); }, gold, 2, 0.9);
    seam(ctx, (c) => { c.moveTo(lx - 7, -20); c.lineTo(lx - 7, -4); }, rgba(INK, 0.7), 1.2);
    // Boot thruster vent.
    inkFill(ctx, (c) => { c.rect(lx - 6, -21, 12, 5); }, '#1a1d24', { lw: 1.6 });
    glow(ctx, lx, -19, 13, heat, 0.7);
  }
  // Hip plates.
  inkFill(ctx, (c) => { c.moveTo(-22, -74); c.lineTo(22, -74); c.lineTo(18, -56); c.lineTo(0, -62); c.lineTo(-18, -56); c.closePath(); }, crimson, { lw: 2.8 });
  seam(ctx, (c) => { c.moveTo(-18, -58); c.lineTo(0, -63); c.lineTo(18, -58); }, gold, 2, 0.85);

  // Back arm with repulsor.
  const backHand = handFrom(-30, -134, 2.42 + a.aim * 0.1, 46, 0);
  arm(ctx, -30, -134, backHand.x, backHand.y, 16, 12, crimsonDark, { bend: 0.4, rim: '#ffb8a8', gauntlet: gold, glove: crimson, seamCol: '#3a0509' });
  core(ctx, backHand.x, backHand.y, 3.8, heat, 0.55);

  // Layered crimson chest armor with gold abdominal plates.
  torso(ctx, {
    top: -146, bot: -72, sw: 33, hw: 18, fill: crimson, lw: 3.1,
    shadowFn: (c) => { c.moveTo(5, -150); c.lineTo(37, -138); c.lineTo(22, -72); c.lineTo(4, -72); c.closePath(); },
    rim: '#ffb09a',
  });
  // Gold flank plates.
  inkFill(ctx, (c) => { c.moveTo(-26, -132); c.lineTo(-16, -134); c.lineTo(-11, -84); c.lineTo(-19, -82); c.closePath(); }, gold, { lw: 2 });
  inkFill(ctx, (c) => { c.moveTo(26, -132); c.lineTo(17, -134); c.lineTo(12, -84); c.lineTo(19, -82); c.closePath(); }, '#a87a15', { lw: 2 });
  // Gold abdominal segments.
  for (let i = 0; i < 3; i++) {
    inkFill(ctx, (c) => { c.moveTo(-12 + i * 0.6, -98 + i * 8); c.lineTo(12 - i * 0.6, -98 + i * 8); c.lineTo(11 - i * 0.6, -92 + i * 8); c.lineTo(-11 + i * 0.6, -92 + i * 8); c.closePath(); }, i % 2 === 0 ? gold : goldLight, { lw: 1.8 });
  }
  hatch(ctx, (c) => { c.moveTo(6, -118); c.lineTo(26, -112); c.lineTo(18, -82); c.lineTo(6, -84); c.closePath(); }, { x: 6, y: -118, w: 20, h: 36 }, { alpha: 0.4, gap: 4, lw: 0.95 });
  spec(ctx, -15, -136, 12, 3.4, -0.5, 0.9);

  // Faceted triangular/circular Arc Reactor chest core.
  const reactorR = 11.5 + castK * 3 + (over ? 1.5 : 0);
  const rPulse = 0.82 + 0.18 * Math.sin(t * (castK > 0 ? 22 : 6));
  glow(ctx, 1, -120, 46 * rPulse, over ? '#ff8a3d' : cyan, 0.62 + castK * 0.3);
  inkFill(ctx, (c) => { c.arc(1, -120, reactorR + 3.4, 0, TAU); }, '#2b313c', { lw: 2.4 });
  inkFill(ctx, (c) => { c.arc(1, -120, reactorR, 0, TAU); }, '#d6f8ff', { lw: 1.6 });
  inkFill(ctx, (c) => {
    c.moveTo(1, -120 - reactorR * 0.72);
    c.lineTo(1 + reactorR * 0.68, -120 + reactorR * 0.48);
    c.lineTo(1 - reactorR * 0.68, -120 + reactorR * 0.48);
    c.closePath();
  }, over ? '#ffd08a' : '#6fe4ff', { lw: 1.4 });
  core(ctx, 1, -120, reactorR * 0.36, over ? '#ffb347' : '#ffffff', rPulse);
  // Overdrive panel seams glow crimson-gold.
  if (over) {
    seam(ctx, (c) => { c.moveTo(-22, -140); c.lineTo(-14, -86); c.moveTo(22, -140); c.lineTo(14, -86); }, '#ffcf6b', 2.4, 0.95);
    seam(ctx, (c) => { c.moveTo(-20, -106); c.lineTo(20, -106); }, '#ff5a3c', 2, 0.9);
    glow(ctx, 1, -120, 60, '#ffb347', 0.35 + 0.15 * Math.sin(t * 8));
  }

  // Beveled shoulder pods with heat vents.
  for (const side of [-1, 1]) {
    const px = side * 35;
    const pod = (c) => {
      c.moveTo(px - 14 * side, -150);
      c.quadraticCurveTo(px + 5 * side, -163, px + 19 * side, -146);
      c.quadraticCurveTo(px + 17 * side, -130, px + 5 * side, -127);
      c.quadraticCurveTo(px - 8 * side, -130, px - 12 * side, -140);
      c.closePath();
    };
    inkFill(ctx, pod, side > 0 ? crimsonLight : crimson, { lw: 3 });
    hatch(ctx, pod, { x: Math.min(px - 15, px + 4), y: -160, w: 34, h: 36 }, { alpha: 0.4, gap: 4.2, lw: 1 });
    seam(ctx, (c) => { c.arc(px + 2 * side, -142, 11, side > 0 ? -1.7 : 1.4, side > 0 ? 0.4 : 1.7); }, side > 0 ? '#ffe2a0' : gold, 2.4, 0.9);
    spec(ctx, px + 5 * side, -150, 13, 3.4, side * -0.55, 0.92);
    // Micro heat vent.
    for (let i = 0; i < 3; i++) seam(ctx, (c) => { c.moveTo(px - 5 * side + i * 4 * side, -134); c.lineTo(px - 3 * side + i * 4 * side, -129); }, '#1b1e26', 1.6, 0.85);
    if (over) glow(ctx, px, -140, 24, '#ff5a3c', 0.4 + 0.2 * Math.sin(t * 10 + side));
  }

  // Front arm: aim-tracking repulsor palm.
  const kick = a.recoil;
  const frontHand = handFrom(31, -134, a.aim, 54, kick);
  arm(ctx, 31, -134, frontHand.x, frontHand.y, 17, 12.5, crimson, { bend: 0.32, rim: '#ffd0b8', gauntlet: gold, glove: crimsonLight, seamCol: '#3a0509' });
  // Forearm micro-missile hatch.
  ctx.save();
  ctx.translate(frontHand.x - Math.cos(a.aim) * 14, frontHand.y - Math.sin(a.aim) * 14);
  ctx.rotate(a.aim);
  inkFill(ctx, (c) => { c.rect(-5, -4, 9, 8); }, '#2b313c', { lw: 1.6 });
  for (let i = 0; i < 2; i++) seam(ctx, (c) => { c.moveTo(-3 + i * 3.4, -3); c.lineTo(-3 + i * 3.4, 3); }, '#ffd600', 1.3, 0.9);
  ctx.restore();
  // Repulsor palm core.
  core(ctx, frontHand.x + Math.cos(a.aim) * 2, frontHand.y + Math.sin(a.aim) * 2, 5.6 + kick * 1.4, heat, 0.9);
  if (kick > 0.08) {
    const mx = frontHand.x + Math.cos(a.aim) * 10;
    const my = frontHand.y + Math.sin(a.aim) * 10;
    starBurst(ctx, mx, my, 12 * (0.5 + kick), 5, 0.34, t * 8, '#eafcff', INK, 1.7);
    glow(ctx, mx, my, 24, heat, 0.6 * kick);
  }
  if (castK > 0.25) {
    // Unibeam charge flare on the chest reactor.
    glow(ctx, 1, -120, 90 * castK, over ? '#ffb347' : cyan, 0.55 * castK);
  }

  // Helmet: crimson shell, angular gold faceplate, blazing pale-cyan eye slits.
  ctx.save();
  ctx.translate(1, -162);
  // Neck.
  inkFill(ctx, (c) => { c.moveTo(-8, 6); c.lineTo(9, 6); c.lineTo(8, 17); c.lineTo(-7, 17); c.closePath(); }, '#5c0a10', { lw: 2.2 });
  const helm = (c) => {
    c.moveTo(-15, 2);
    c.bezierCurveTo(-18, -18, -9, -29, 2, -29);
    c.bezierCurveTo(14, -28, 20, -17, 16, 2);
    c.lineTo(12, 12);
    c.lineTo(4, 18);
    c.lineTo(-5, 17);
    c.lineTo(-12, 11);
    c.closePath();
  };
  inkFill(ctx, helm, crimson, { lw: 3 });
  shade(ctx, helm, (c) => {
    c.beginPath(); c.moveTo(5, -30); c.lineTo(20, -16); c.lineTo(16, 16); c.lineTo(4, 18); c.closePath();
    c.fillStyle = rgba('#2c0408', 0.42); c.fill();
    halftone(c, null, { x: 4, y: -22, w: 16, h: 34 }, { alpha: 0.2, spacing: 3.6 });
  });
  spec(ctx, -5, -22, 12, 3.4, -0.35, 0.92);
  // Gold angular faceplate with sculpted jaw.
  const facePlate = (c) => {
    c.moveTo(-11, -6);
    c.lineTo(12, -7);
    c.lineTo(13, 2);
    c.lineTo(9, 11);
    c.lineTo(2, 16);
    c.lineTo(-6, 14);
    c.lineTo(-11, 8);
    c.closePath();
  };
  inkFill(ctx, facePlate, gold, { lw: 2.4 });
  shade(ctx, facePlate, (c) => {
    c.beginPath(); c.moveTo(4, -7); c.lineTo(14, -2); c.lineTo(10, 12); c.lineTo(3, 16); c.closePath();
    c.fillStyle = rgba('#6e4a10', 0.36); c.fill();
  });
  hatch(ctx, facePlate, { x: -11, y: 3, w: 22, h: 12 }, { alpha: 0.35, gap: 3.4, lw: 0.9 });
  seam(ctx, (c) => { c.moveTo(0, -6); c.lineTo(-1, 3); c.lineTo(2, 4); }, rgba(INK, 0.75), 1.4);
  seam(ctx, (c) => { c.moveTo(-7, 8); c.lineTo(1, 9.4); c.lineTo(8, 8); }, rgba(INK, 0.7), 1.5);
  seam(ctx, (c) => { c.moveTo(-4, 11); c.lineTo(5, 11.6); }, '#3a2508', 1.6, 0.9);
  // Blazing pale-cyan eye slits.
  for (const sd of [-1, 1]) {
    const ex = sd * 7 + 0.6;
    const ey = -2.2;
    vEye(ctx, ex, ey, over);
  }
  // Gold brow ridge.
  inkFill(ctx, (c) => { c.moveTo(-13, -7); c.lineTo(13, -8); c.lineTo(12, -11.4); c.lineTo(-12, -10.4); c.closePath(); }, '#f2cb63', { lw: 1.8 });
  ctx.restore();
  ctx.restore();
}

function vEye(ctx, x, y, over) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.1);
  ctx.beginPath();
  ctx.moveTo(-5, 0.4);
  ctx.lineTo(4.4, -1.4);
  ctx.lineTo(5, 1.8);
  ctx.lineTo(-4.2, 2.6);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-3.8, 0.7);
  ctx.lineTo(3.4, -0.8);
  ctx.lineTo(3.8, 1.3);
  ctx.lineTo(-3.2, 1.9);
  ctx.closePath();
  ctx.fillStyle = over ? '#ffd8a8' : '#d6fbff';
  ctx.fill();
  ctx.restore();
  glow(ctx, x, y, 13, over ? '#ff8a3d' : '#7fe9ff', 0.75);
}

export const HERO_ART_D = { cap: drawCap, ironman: drawIronMan };
