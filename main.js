/* ==========================================================================
   DOOM'S CAMPAIGN — boot, profile flow, War-Table hub, HUD and game loop
   Screens: 'entry' (sovereign login) -> 'hub' (map + armory) -> 'stage'.
   ========================================================================== */

import { ArenaRenderer } from './renderer.js';
import { Vfx } from './vfx.js';
import { Sfx } from './audio.js';
import { CombatGame } from './combat.js';
import { ensureProfile, saveProfile, listProfiles, cleanUsername } from './storage.js';
import { MobileControls, MOBILE_TUNING } from './mobile.js';
import { CHARACTER_SCALE } from './characters.js';
import {
  CHAPTERS, CAMPAIGN_NODES, TOTAL_NODES, MAX_PLAYABLE_NODE,
  getNode, getChapter, getNodeState, canPlayNode, rankTitle, computeLoadout,
  armoryOffers, applyPurchase, resolveStageResult, NS_RULES,
} from './campaign.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game');
const renderer = new ArenaRenderer(canvas);
const vfx = new Vfx();
const audio = new Sfx();

/* ------------------------------ DOM refs ------------------------------- */

const el = {
  hud: $('hud'),
  hpTrail: $('hpTrail'), hpFill: $('hpFill'), hpText: $('hpText'),
  xpFill: $('xpFill'), lvlText: $('lvlText'),
  nodeNum: $('nodeNum'), nodeShort: $('nodeShort'), hostileText: $('hostileText'), bountyChip: $('bountyChip'),
  scoreText: $('scoreText'), killsText: $('killsText'), runNsText: $('runNsText'),
  slotDash: $('slotDash'), dashFill: $('dashFill'), dashState: $('dashState'),
  slotSiphon: $('slotSiphon'), siphonFill: $('siphonFill'), siphonState: $('siphonState'),
  slotUlt: $('slotUlt'), ultFill: $('ultFill'), ultState: $('ultState'), ultName: $('ultName'),
  allyBot: $('allyBot'), allyWitch: $('allyWitch'), allySynergy: $('allySynergy'),
  muteBtn: $('muteBtn'), muteIcon: $('muteIcon'),
  waveBanner: $('waveBanner'), waveBannerTitle: $('waveBannerTitle'), waveBannerSub: $('waveBannerSub'),
  levelUp: $('levelUp'), levelUpNum: $('levelUpNum'), levelUpPending: $('levelUpPending'), upgradeCards: $('upgradeCards'),
  resultOverlay: $('resultOverlay'), resultEyebrow: $('resultEyebrow'), resultTitle: $('resultTitle'), resultStars: $('resultStars'),
  rsStarsBreak: $('rsStarsBreak'), rsStarMult: $('rsStarMult'),
  rsKills: $('rsKills'), rsSteals: $('rsSteals'), rsScore: $('rsScore'),
  rsKillNs: $('rsKillNs'), rsBounty: $('rsBounty'), rsFirst: $('rsFirst'),
  rsReplayRow: $('rsReplayRow'), rsReplay: $('rsReplay'), rsTotal: $('rsTotal'),
  nextStageBtn: $('nextStageBtn'), retryBtn: $('retryBtn'), mapBtn: $('mapBtn'), armoryBtn: $('armoryBtn'),
  resultHint: $('resultHint'),
  entryScreen: $('entryScreen'), entryForm: $('entryForm'), usernameInput: $('usernameInput'),
  entryError: $('entryError'), entrySavedWrap: $('entrySavedWrap'), savedProfiles: $('savedProfiles'),
  warTable: $('warTable'), wtUser: $('wtUser'), wtRank: $('wtRank'), wtShards: $('wtShards'),
  wtSwitch: $('wtSwitch'), wtMute: $('wtMute'), wtMuteIcon: $('wtMuteIcon'),
  tabMap: $('tabMap'), tabArmory: $('tabArmory'), panelMap: $('panelMap'), panelArmory: $('panelArmory'),
  mapScroll: $('mapScroll'), mapInner: $('mapInner'), mapSvg: $('mapSvg'),
  mapDecor: $('mapDecor'), mapNodes: $('mapNodes'), myPositionBtn: $('myPositionBtn'),
  armoryScroll: $('armoryScroll'), armoryGrid: $('armoryGrid'), armoryShards: $('armoryShards'), armoryTierBanner: $('armoryTierBanner'),
  nodePopup: $('nodePopup'), popupCard: $('popupCard'), popupBackdrop: $('popupBackdrop'),
  mobileUi: $('mobileUi'),
  pauseOverlay: $('pauseOverlay'), pauseResumeBtn: $('pauseResumeBtn'), pauseRetryBtn: $('pauseRetryBtn'),
  pauseMapBtn: $('pauseMapBtn'), pauseMuteBtn: $('pauseMuteBtn'),
};

/* ------------------------------ state ---------------------------------- */

const MOVE_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);
const MAP_STEP = 150;
const MAP_PAD_TOP = 64;
const MAP_CHAPTER_H = 104;

const pressed = new Set();
const pointer = { x: 0, y: 0, has: false, clientX: 0, clientY: 0 };
let firing = false;
let game = null;
let mobile = null;
let paused = false;
let viewW = 0;
let viewH = 0;
let lastTime = 0;
let elapsed = 0;
let bannerTimer = 0;
let resizeQueued = 0;
let mapResizeQueued = 0;
let hpTrailPct = 100;

let screen = 'entry';
let profile = null;
let activeStage = null;
let stageEnded = false;
let hubTab = 'map';
let popupNodeId = null;

const pad2 = (n) => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* ------------------------------ HUD helpers ---------------------------- */

const textCache = new WeakMap();
function setText(node, text) {
  if (!node) return;
  if (textCache.get(node) !== text) {
    textCache.set(node, text);
    node.textContent = text;
  }
}
function setWidth(node, pct) {
  const v = `${Math.round(clamp(pct, 0, 100) * 10) / 10}%`;
  if (node.__w !== v) {
    node.__w = v;
    node.style.width = v;
  }
}

function updateHud(dt = 0) {
  if (!game) return;
  const P = game.player;

  const hpPct = P.maxHp > 0 ? (P.hp / P.maxHp) * 100 : 0;
  setWidth(el.hpFill, hpPct);
  el.hpFill.classList.toggle('is-low', hpPct <= 35);
  // White/red ghost bar lags behind damage, then catches up smoothly.
  if (hpPct >= hpTrailPct) hpTrailPct = hpPct;
  else hpTrailPct = Math.max(hpPct, hpTrailPct - Math.max(dt, 0) * 42);
  setWidth(el.hpTrail, hpTrailPct);
  setText(el.hpText, `${Math.ceil(P.hp)}/${P.maxHp}`);

  const xpPct = P.xpNext > 0 ? (P.xp / P.xpNext) * 100 : 0;
  setWidth(el.xpFill, xpPct);
  setText(el.lvlText, String(P.level));

  setText(el.nodeNum, pad2(activeStage ? activeStage.id : 1));
  setText(el.nodeShort, activeStage ? activeStage.short : 'ARENA');

  const remaining = game.hostilesRemaining();
  const intermission = game.waveState === 'intermission';
  const waveTotal = activeStage && activeStage.waves ? activeStage.waves.length : 0;
  const waveTag = waveTotal ? `${Math.min(game.wave, waveTotal)}/${waveTotal} · ` : '';
  const foesText = intermission
    ? `NEXT ${Math.max(1, Math.ceil(game.waveClearT))}s`
    : `${waveTag}${remaining} ${remaining === 1 ? 'FOE' : 'FOES'}`;
  setText(el.hostileText, foesText);
  el.hostileText.classList.toggle('is-countdown', intermission);

  setText(el.scoreText, String(game.score).padStart(6, '0'));
  setText(el.killsText, String(game.kills));
  setText(el.runNsText, `+${game.nsEarned || 0}`);

  // Stage bounty badge.
  const bs = game.bountyState;
  if (bs) {
    const done = bs.done;
    const val = bs.kind === 'bossHp' ? (done ? 1 : 0) : Math.min(bs.target, bs.value);
    // Narrow phones get a short label so both top chips stay on one line.
    const short = viewW <= 400;
    setText(el.bountyChip, done ? (short ? 'B \u2713' : 'BOUNTY DONE') : (short ? `B ${val}/${bs.target}` : `BOUNTY ${val}/${bs.target}`));
    el.bountyChip.classList.toggle('is-done', done);
    const tip = `${bs.label} // +${bs.ns} NS`;
    if (el.bountyChip.title !== tip) el.bountyChip.title = tip;
    el.bountyChip.hidden = false;
  } else {
    el.bountyChip.hidden = true;
  }

  // Active ally badges + Latverian Duo pip.
  const allies = game.allies || [];
  const hasBot = allies.some((a) => a.id === 'doombot');
  const hasWitch = allies.some((a) => a.id === 'witch');
  el.allyBot.hidden = !hasBot;
  el.allyWitch.hidden = !hasWitch;
  el.allySynergy.hidden = !(hasBot && hasWitch);

  // Dash tile: vertical cooldown sweep + bottom tick.
  const dashMax = P.dashCdMax || 1.5;
  const dashReady = P.dashCd <= 0 && P.dashT <= 0;
  setText(el.dashState, dashReady ? 'READY' : `${P.dashCd.toFixed(1)}s`);
  setWidth(el.dashFill, dashReady ? 100 : (1 - P.dashCd / dashMax) * 100);
  el.slotDash.style.setProperty('--cd', String(dashReady ? 0 : clamp(P.dashCd / dashMax, 0, 1)));
  el.slotDash.classList.toggle('is-ready', dashReady);
  el.slotDash.classList.toggle('is-empty', !dashReady);

  // Siphon tile.
  const siphoning = P.siphonOn;
  const locked = siphoning && game.siphonTargetId !== null;
  let siphonPct = 0;
  if (siphoning) siphonPct = locked ? (game.siphonCharge / P.siphonTimeReq) * 100 : 100;
  setText(el.siphonState, siphoning ? (locked ? 'LOCKED' : 'SEEK') : 'OFF');
  setWidth(el.siphonFill, siphonPct);
  el.slotSiphon.classList.toggle('is-active', siphoning);
  el.slotSiphon.classList.toggle('is-searching', siphoning && !locked);
  el.slotSiphon.classList.toggle('is-empty', !siphoning);

  // Ultimate tile: short power name + vertical cooldown sweep.
  const ult = game.ultimate;
  const ultReady = !!ult && game.ultCd <= 0;
  if (ult) {
    setText(el.ultName, String(ult.name).split(' ')[0]);
    if (el.slotUlt.title !== ult.name) el.slotUlt.title = ult.name;
    setText(el.ultState, ultReady ? 'READY' : `${game.ultCd.toFixed(1)}s`);
    setWidth(el.ultFill, ultReady ? 100 : (1 - game.ultCd / Math.max(0.001, game.ultCdMax)) * 100);
  } else {
    // Fallback: Doom's built-in LATVERIAN BLAST is never an EMPTY slot.
    setText(el.ultName, 'LATVERIAN');
    if (el.slotUlt.title !== 'Latverian Blast') el.slotUlt.title = 'Latverian Blast';
    setText(el.ultState, game.ultCd > 0 ? `${game.ultCd.toFixed(1)}s` : 'READY');
    setWidth(el.ultFill, game.ultCd > 0 ? (1 - game.ultCd / Math.max(0.001, game.ultCdMax)) * 100 : 100);
  }
  el.slotUlt.style.setProperty('--ult-color', ult ? ult.color : '#00e676');
  el.slotUlt.style.setProperty('--cd', String(ult && !ultReady ? clamp(game.ultCd / Math.max(0.001, game.ultCdMax), 0, 1) : 0));
  el.slotUlt.classList.toggle('is-ready', ultReady);
  el.slotUlt.classList.toggle('is-empty', !ultReady);

  // Mobile top bar + touch action buttons (touch devices only).
  if (mobile && mobile.isTouch()) {
    const gs = game.scale || 1;
    const anyWeak = game.enemies.some((e) => {
      if (e.dead || e.spawnT > 0.2) return false;
      if (!(e.hp < e.maxHp * 0.35)) return false;
      const vs = (e.s || gs) * CHARACTER_SCALE;
      return renderer.isWorldVisible(e.x, e.y - e.data.bodyOffset * vs);
    });
    mobile.updateHud({
      hpPct, hpTrailPct, xpPct,
      node: pad2(activeStage ? activeStage.id : 1),
      foes: foesText, intermission,
      score: game.score, ns: game.nsEarned || 0,
      siphoning, anyWeak,
      ult: ult
        ? { name: String(ult.name).split(' ')[0], ready: ultReady, cd: game.ultCd, cdMax: game.ultCdMax, color: ult.color }
        : { name: 'LATVERIAN', ready: game.ultCd <= 0, cd: game.ultCd, cdMax: game.ultCdMax, color: '#00e676' },
      allies: { bot: hasBot, witch: hasWitch, duo: hasBot && hasWitch },
    });
  }
}

/* ------------------------------ banners + cards ------------------------- */

function showBanner(title, sub, opts = {}) {
  el.waveBannerTitle.textContent = title;
  el.waveBannerSub.textContent = sub || '';
  el.waveBanner.classList.toggle('is-cleared', !!opts.cleared);
  el.waveBanner.classList.toggle('is-boss', !!opts.boss);
  el.waveBanner.classList.remove('show');
  void el.waveBanner.offsetWidth; // restart the pop animation
  el.waveBanner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => el.waveBanner.classList.remove('show'), 2200);
}

function renderUpgradeCards(offers, level, pending) {
  el.levelUpNum.textContent = `LEVEL ${level}`;
  el.levelUpPending.textContent = pending > 1 ? `${pending} PICKS QUEUED` : 'PICK ONE UPGRADE';
  el.upgradeCards.innerHTML = '';
  offers.forEach((u, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upgrade-card';
    btn.style.setProperty('--accent', u.accent);
    btn.style.setProperty('--i', String(i));
    btn.setAttribute('aria-label', `${u.name}: ${u.desc}`);
    btn.innerHTML = `
      <span class="card__key" aria-hidden="true">${i + 1}</span>
      <span class="card__tag">${u.tag}</span>
      <span class="card__name">${u.name}</span>
      <span class="card__desc">${u.desc}</span>
      <span class="card__tier">TIER ${u.tier} // MAX ${u.max}</span>
    `;
    btn.addEventListener('click', () => pickUpgrade(u.id));
    el.upgradeCards.appendChild(btn);
  });
}

function showLevelUp(offers, level, pending) {
  pressed.clear();
  firing = false;
  if (mobile) mobile.clearTouches();
  el.levelUp.hidden = false;
  renderUpgradeCards(offers, level, pending);
}

function pickUpgrade(id) {
  if (!game || game.state !== 'levelup') return;
  const result = game.chooseUpgrade(id);
  audio.playPickup();
  if (result.more) {
    renderUpgradeCards(result.offers, result.level, game.pendingLevelUps);
  } else {
    el.levelUp.hidden = true;
    firing = false;
  }
}

function toggleMute() {
  const muted = audio.toggleMute();
  for (const [btn, icon] of [[el.muteBtn, el.muteIcon], [el.wtMute, el.wtMuteIcon], [$('mMuteBtn'), $('mMuteIcon')]]) {
    if (!btn || !icon) continue;
    btn.setAttribute('aria-pressed', String(muted));
    btn.setAttribute('aria-label', muted ? 'Sound off. Toggle sound (M)' : 'Sound on. Toggle sound (M)');
    btn.classList.toggle('is-muted', muted);
    icon.innerHTML = muted ? '&#9834;&#10005;' : '&#9835;';
  }
  if (el.pauseMuteBtn) {
    el.pauseMuteBtn.setAttribute('aria-pressed', String(muted));
    el.pauseMuteBtn.textContent = muted ? 'MUTE: ON' : 'MUTE: OFF';
  }
}

/* ------------------------------ mobile UI ------------------------------ */

function syncMobileVisibility() {
  if (!el.mobileUi) return;
  el.mobileUi.hidden = !(mobile && mobile.isTouch() && screen === 'stage');
}

function openPause() {
  if (screen !== 'stage' || !game || game.state !== 'playing' || paused) return;
  paused = true;
  pressed.clear();
  firing = false;
  if (mobile) mobile.clearTouches();
  audio.setSiphonHum(false, 0);
  if (el.pauseMapBtn) el.pauseMapBtn.hidden = !(profile && activeStage);
  el.pauseOverlay.hidden = false;
}

function closePause() {
  if (!paused) return;
  paused = false;
  el.pauseOverlay.hidden = true;
  lastTime = 0;
}

/* ------------------------------ helpers -------------------------------- */

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setScreen(name) {
  screen = name;
  el.entryScreen.hidden = name !== 'entry';
  el.warTable.hidden = name !== 'hub';
  el.hud.hidden = name !== 'stage';
  if (name !== 'stage') {
    closePause();
    el.resultOverlay.hidden = true;
    el.levelUp.hidden = true;
    el.waveBanner.classList.remove('show');
    if (mobile) mobile.clearTouches();
  }
  syncMobileVisibility();
}

function syncTopbar() {
  if (!profile) return;
  el.wtUser.textContent = profile.displayName;
  el.wtRank.textContent = rankTitle(profile);
  el.wtShards.textContent = String(profile.nornShards || 0);
  el.armoryShards.textContent = String(profile.nornShards || 0);
}

/* ------------------------------ entry screen --------------------------- */

function renderSavedChips() {
  const saved = listProfiles().slice(0, 8);
  el.savedProfiles.innerHTML = '';
  el.entrySavedWrap.hidden = saved.length === 0;
  for (const p of saved) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-user';
    const cleared = Object.keys(p.clearedNodes || {}).length;
    btn.innerHTML = `<b>${escapeHtml(p.displayName)}</b><span>${cleared}/${MAX_PLAYABLE_NODE} NODES · ${p.nornShards} NS</span>`;
    btn.addEventListener('click', () => {
      audio.unlock();
      enterProfile(p.displayName, p.username);
    });
    el.savedProfiles.appendChild(btn);
  }
}

function openEntry() {
  setScreen('entry');
  hubTab = 'map';
  activeStage = null;
  stageEnded = false;
  el.entryError.hidden = true;
  el.usernameInput.value = '';
  renderSavedChips();
  window.setTimeout(() => { try { el.usernameInput.focus(); } catch (err) { /* ignore */ } }, 30);
}

/** Strict flow lock: entry ALWAYS opens the War-Table on the CAMPAIGN MAP tab. */
function enterProfile(name, key) {
  const clean = cleanUsername(name) || cleanUsername(key);
  if (!clean) return;
  const prof = ensureProfile(key || clean);
  if (!prof) return;
  prof.displayName = clean;
  prof.lastPlayed = Date.now();
  saveProfile(prof);
  profile = prof;
  openHub('map', true);
}

/* ------------------------------ War-Table hub -------------------------- */

function openHub(tab = 'map', scrollToCurrent = true) {
  if (!profile) return;
  stopStage();
  syncTopbar();
  setScreen('hub');
  setHubTab(tab, scrollToCurrent);
}

function setHubTab(tab, scrollToCurrent = true) {
  hubTab = tab === 'armory' ? 'armory' : 'map';
  const isMap = hubTab === 'map';
  el.tabMap.classList.toggle('is-active', isMap);
  el.tabArmory.classList.toggle('is-active', !isMap);
  el.tabMap.setAttribute('aria-selected', String(isMap));
  el.tabArmory.setAttribute('aria-selected', String(!isMap));
  el.panelMap.hidden = !isMap;
  el.panelArmory.hidden = isMap;
  hidePopup();
  if (isMap) {
    renderMap();
    if (scrollToCurrent) scrollToNode(profile.highestUnlockedNode || 1, false);
  } else {
    renderArmory();
  }
}

/* ------------------------------ 36-node saga map ------------------------ */

const MASK_SVG = `<svg class="map-node__mask" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 6 H27 L29 17 L23 27 H9 L3 17 Z" fill="#00e676" stroke="#090a0f" stroke-width="2.6" stroke-linejoin="round"/><rect x="8" y="12" width="6" height="4" fill="#090a0f"/><rect x="18" y="12" width="6" height="4" fill="#090a0f"/><rect x="11" y="20" width="10" height="2.6" fill="#090a0f"/><rect x="14.2" y="19" width="3.6" height="4.6" fill="#090a0f"/></svg>`;
const LOCK_SVG = `<svg class="map-node__lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11 V8 a4 4 0 0 1 8 0 V11" fill="none" stroke="#b7c3d6" stroke-width="3.4" stroke-linecap="round"/><rect x="4.5" y="10.5" width="15" height="10" rx="1.5" fill="#ffd600" stroke="#090a0f" stroke-width="2.6"/><circle cx="12" cy="14.6" r="1.7" fill="#090a0f"/><rect x="11" y="15" width="2" height="3.4" fill="#090a0f"/></svg>`;

const LANDMARKS = {
  home: `<polygon points="10,100 10,58 26,58 26,40 40,40 40,66 52,66 52,22 66,10 80,22 80,52 94,52 94,46 108,46 108,100" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><rect x="34" y="48" width="5" height="6" fill="#ffd600" opacity="0.55"/><rect x="60" y="30" width="6" height="7" fill="#ffd600" opacity="0.6"/><rect x="70" y="42" width="6" height="7" fill="#ffd600" opacity="0.45"/><rect x="100" y="60" width="5" height="6" fill="#ffd600" opacity="0.5"/><line x1="118" y1="100" x2="118" y2="70" stroke="#3a465a" stroke-width="4"/><circle cx="118" cy="66" r="6" fill="#0b0e15" stroke="#3a465a" stroke-width="3"/>`,
  tower: `<polygon points="45,104 52,30 70,8 88,30 95,104" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><circle cx="70" cy="48" r="12" fill="none" stroke="#ffd600" stroke-width="3" opacity="0.7"/><line x1="70" y1="36" x2="70" y2="60" stroke="#ffd600" stroke-width="2" opacity="0.5"/><line x1="58" y1="48" x2="82" y2="48" stroke="#ffd600" stroke-width="2" opacity="0.5"/><rect x="20" y="58" width="22" height="46" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><rect x="98" y="66" width="24" height="38" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><line x1="31" y1="58" x2="31" y2="46" stroke="#3a465a" stroke-width="3"/>`,
  panther: `<path d="M30 104 L34 62 L48 40 L58 52 L70 48 L82 52 L92 40 L106 62 L110 104 Z" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><polygon points="56,62 66,70 56,70" fill="#00e5ff" opacity="0.7"/><polygon points="84,62 74,70 84,70" fill="#00e5ff" opacity="0.7"/><path d="M62 86 L70 92 L78 86" fill="none" stroke="#00e5ff" stroke-width="3" opacity="0.6"/>`,
  forge: `<circle cx="70" cy="56" r="34" fill="none" stroke="#ff8f00" stroke-width="5" opacity="0.7"/><circle cx="70" cy="56" r="22" fill="none" stroke="#3a465a" stroke-width="4"/><circle cx="70" cy="56" r="10" fill="#ff8f00" opacity="0.75"/><polygon points="14,104 24,70 34,104" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><polygon points="106,104 116,70 126,104" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><rect x="18" y="98" width="106" height="8" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/>`,
  skull: `<path d="M38 96 Q30 60 56 40 Q70 30 84 40 Q110 60 102 96 L92 104 L48 104 Z" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><circle cx="56" cy="66" r="9" fill="#b388ff" opacity="0.75"/><circle cx="84" cy="66" r="9" fill="#b388ff" opacity="0.75"/><polygon points="70,76 64,88 76,88" fill="#b388ff" opacity="0.55"/><path d="M56 104 L60 116 M70 104 L70 118 M84 104 L80 116" stroke="#2f3a4c" stroke-width="4"/>`,
  kamartaj: `<path d="M14 68 Q30 56 44 40 Q58 26 70 12 Q82 26 96 40 Q110 56 126 68 L118 68 Q112 80 104 84 L36 84 Q28 80 22 68 Z" fill="#0b0e15" stroke="#ffd600" stroke-width="2.6" stroke-linejoin="round" opacity="0.85"/><rect x="34" y="84" width="72" height="22" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><rect x="52" y="90" width="10" height="16" fill="#ffd600" opacity="0.32"/><rect x="78" y="90" width="10" height="16" fill="#ffd600" opacity="0.32"/><ellipse cx="70" cy="104" rx="54" ry="9" fill="none" stroke="#ffd600" stroke-width="3" opacity="0.55"/><circle cx="70" cy="46" r="10" fill="none" stroke="#ffd600" stroke-width="3" opacity="0.75"/><circle cx="70" cy="46" r="4" fill="#ffd600" opacity="0.6"/>`,
  avengers: `<path d="M52 108 L56 44 L64 30 L70 18 L76 30 L84 44 L88 108 Z" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><path d="M60 52 H80 M60 68 H80" stroke="#7fe9ff" stroke-width="2" opacity="0.4"/><circle cx="70" cy="40" r="11" fill="#0b0e15" stroke="#ffd600" stroke-width="2.6"/><path d="M66 46 L70 33 L74 46 M67.5 42.5 H72.5" fill="none" stroke="#ffd600" stroke-width="2.2" stroke-linecap="round"/><line x1="70" y1="18" x2="70" y2="6" stroke="#3a465a" stroke-width="3"/><circle cx="70" cy="5" r="3.4" fill="#ff1744" opacity="0.8"/><rect x="18" y="72" width="26" height="36" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><rect x="100" y="80" width="24" height="28" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/>`,
  crown: `<polygon points="22,98 28,40 48,62 70,24 92,62 112,40 118,98" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/><circle cx="70" cy="72" r="9" fill="#ff1744" opacity="0.8"/><path d="M52 46 L58 52 L52 58 M88 46 L82 52 L88 58" fill="none" stroke="#ff1744" stroke-width="2.5" opacity="0.6"/><rect x="18" y="98" width="104" height="9" fill="#0b0e15" stroke="#2f3a4c" stroke-width="3"/>`,
};

function computeMapLayout() {
  const W = Math.max(300, Math.min(720, (el.mapScroll.clientWidth || 640) - 8));
  const items = [];
  let y = MAP_PAD_TOP;
  for (let c = CHAPTERS.length; c >= 1; c--) {
    const ch = CHAPTERS[c - 1];
    const firstY = y;
    for (let id = c * 6; id >= (c - 1) * 6 + 1; id--) {
      const sway = Math.sin((id - 1) * Math.PI / 3);
      items.push({ node: getNode(id), x: W / 2 + sway * W * 0.285, y: y + 24 });
      y += MAP_STEP;
    }
    // Banner sits below the chapter's lowest node, like an entrance sign.
    const bannerY = firstY + (6 - 1) * MAP_STEP + 24 + 76;
    items.push({ chapter: ch, y: bannerY });
    y = bannerY + 124 + 18;
  }
  return { width: W, height: y + 46, items };
}

function renderMap() {
  if (!profile) return;
  const layout = computeMapLayout();
  el.mapInner.style.width = `${layout.width}px`;
  el.mapInner.style.height = `${layout.height}px`;
  el.mapSvg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  el.mapSvg.setAttribute('width', String(layout.width));
  el.mapSvg.setAttribute('height', String(layout.height));

  const nodes = layout.items.filter((it) => it.node);
  const hi = profile.highestUnlockedNode || 1;
  let svg = '';
  for (let i = 0; i < nodes.length - 1; i++) {
    const p1 = nodes[i];
    const p2 = nodes[i + 1];
    const p0 = nodes[i - 1] || p1;
    const p3 = nodes[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    const open = p1.node.id <= hi && p2.node.id <= hi;
    svg += `<path class="map-link map-link--ink" d="${d}"/><path class="map-link ${open ? 'is-open' : 'is-locked'}" d="${d}"/>`;
  }
  el.mapSvg.innerHTML = svg;

  let decor = '';
  let nodeHtml = '';
  for (const it of layout.items) {
    if (it.chapter) {
      const ch = it.chapter;
      const lx = ch.id % 2 === 0 ? layout.width * 0.03 : layout.width - 116;
      decor += `<div class="map-landmark" style="left:${lx.toFixed(1)}px;top:${(it.y + 10).toFixed(1)}px;--la:${ch.accent}"><svg viewBox="0 0 140 120" aria-hidden="true">${LANDMARKS[ch.landmark] || LANDMARKS.home}</svg></div>`;
      const isCh2 = ch.id === 2;
      const chK = isCh2 ? 'CHAPTER 02 // KAMAR-TAJ & AVENGERS TOWER' : `CHAPTER ${ch.id} // NODES ${(ch.id - 1) * 6 + 1}–${ch.id * 6}`;
      const chTitle = isCh2 ? 'KAMAR-TAJ & AVENGERS TOWER' : ch.title;
      decor += `<div class="map-chapter ${ch.playable ? '' : 'is-locked'} ${isCh2 ? 'map-chapter--phase2' : ''}" style="top:${(it.y + 26).toFixed(1)}px;--la:${ch.accent}">
        <span class="map-chapter__k">${chK}</span>
        <b>${escapeHtml(chTitle)}</b>
        <i>${escapeHtml(ch.subtitle)}</i>
        <em>${ch.playable ? 'PLAYABLE NOW' : 'LOCKED // COMING SOON'}</em>
      </div>`;
      continue;
    }
    const node = it.node;
    if (node.id >= 7 && node.id <= 12) {
      // Chapter 2 path silhouettes: pagoda eaves + sling-ring arch (7-9), Avengers Tower + A beacon (10-12).
      const leftSide = node.id % 2 === 0;
      const lx2 = leftSide ? layout.width * 0.035 : layout.width - 120;
      const key = node.id <= 9 ? 'kamartaj' : 'avengers';
      decor += `<div class="map-landmark map-landmark--ch2" style="left:${lx2.toFixed(1)}px;top:${(it.y - 18).toFixed(1)}px;--la:#ffd600"><svg viewBox="0 0 140 120" aria-hidden="true">${LANDMARKS[key]}</svg></div>`;
    }
    const state = getNodeState(profile, node);
    const rec = profile.clearedNodes[String(node.id)];
    const stars = rec ? rec.stars : 0;
    const cls = state === 'cleared' ? 'is-cleared' : state === 'current' ? 'is-current' : state === 'open' ? 'is-open' : 'is-locked';
    nodeHtml += `<button type="button" class="map-node ${cls}" data-node="${node.id}" style="left:${(it.x - 30).toFixed(1)}px;top:${(it.y - 30).toFixed(1)}px" aria-label="Stage ${node.id}: ${escapeHtml(node.name)}${state === 'cleared' ? `, cleared, ${stars} stars` : state === 'locked' ? ', locked' : ''}">
      <span class="map-node__num">${node.id}</span>
      ${state === 'current' ? MASK_SVG : ''}
      ${state === 'locked' ? LOCK_SVG : ''}
      ${stars > 0 ? `<span class="map-node__stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` : ''}
    </button>`;
  }
  el.mapDecor.innerHTML = decor;
  el.mapNodes.innerHTML = nodeHtml;
}

function scrollToNode(id, smooth) {
  const btn = el.mapNodes.querySelector(`[data-node="${id}"]`);
  if (!btn) return;
  const max = Math.max(0, el.mapScroll.scrollHeight - el.mapScroll.clientHeight);
  const target = clamp(btn.offsetTop + 30 - el.mapScroll.clientHeight * 0.55, 0, max);
  if (smooth && typeof el.mapScroll.scrollTo === 'function') el.mapScroll.scrollTo({ top: target, behavior: 'smooth' });
  else el.mapScroll.scrollTop = target;
}

/* ------------------------------ node briefing popup --------------------- */

function openNodePopup(id) {
  if (!profile) return;
  const node = getNode(id);
  if (!node) return;
  popupNodeId = id;
  const ch = getChapter(node.chapter);
  const rec = profile.clearedNodes[String(id)];
  let html = '';

  if (node.playable) {
    const unlocked = canPlayNode(profile, node);
    const stars = rec ? rec.stars : 0;
    const starTxt = rec ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '☆☆☆';
    const firstTxt = rec ? 'CLAIMED' : `+${node.rewards.first} NS`;
    const replayTxt = `+${NS_RULES.replay(id)}–${NS_RULES.replayMax(id)} NS`;
    const bountyDone = !!(rec && rec.bountyDone);
    const mod = node.modifier ? `<p class="popup__mod"><b>ARENA MODIFIER //</b> ${escapeHtml(node.modifier.name)} — ${escapeHtml(node.modifier.desc)}</p>` : '';
    const tiles = node.tiles && node.tiles.length
      ? `<p class="popup__tiles"><b>TILES //</b> ${node.tiles.map((t) => (t.type === 'surge' ? 'POWER SURGE' : t.type === 'conduit' ? 'SIPHON CONDUIT' : 'VOLATILE CURSED')).join(' · ')}</p>`
      : '';
    html = `
      <button type="button" class="popup__close" data-popup="close" aria-label="Close briefing">&#10005;</button>
      <p class="popup__eyebrow">STAGE ${pad2(node.id)} // CHAPTER ${node.chapter} // BOSS: ${escapeHtml(node.boss.name)}</p>
      <h3 class="popup__title" id="popupTitle">${escapeHtml(node.name)}</h3>
      <p class="popup__lore">${escapeHtml(node.lore)}</p>
      <div class="popup__badges">${node.threats.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>
      ${mod}${tiles}
      <div class="popup__bounty ${bountyDone ? 'is-claimed' : ''}">
        <span class="popup__bounty-k">STAGE BOUNTY</span>
        <b>${escapeHtml(node.bounty.label)}</b>
        <i>+${node.bounty.ns} NS ${bountyDone ? '· ALREADY CLAIMED' : '· PAID ON FIRST COMPLETION'}</i>
      </div>
      <div class="popup__stats">
        <div><span>BEST</span><b class="popup__stars">${starTxt}</b></div>
        <div><span>BEST SCORE</span><b>${rec ? rec.bestScore : '—'}</b></div>
        <div><span>CLEARS</span><b>${rec ? rec.clears : 0}</b></div>
      </div>
      <p class="popup__rewards"><span>FIRST CLEAR <b>${firstTxt}</b></span><span>REPLAY <b>${replayTxt}</b></span></p>
      ${unlocked
        ? `<div class="popup__actions">
             <a class="comic-btn popup__play" href="./3d-shooter/index.html?mode=play&node=${node.id}" data-play3d>PLAY STAGE <span aria-hidden="true">&#9654;</span></a>
             <button type="button" class="comic-btn comic-btn--ghost popup__play2d" data-popup="play">PLAY 2D CLASSIC</button>
           </div>`
        : `<span class="popup__locked">LOCKED // CLEAR STAGE ${pad2(node.id - 1)} TO UNLOCK</span>`}
    `;
  } else {
    html = `
      <button type="button" class="popup__close" data-popup="close" aria-label="Close briefing">&#10005;</button>
      <p class="popup__eyebrow">STAGE ${pad2(node.id)} // CHAPTER ${ch.id} // PREVIEW</p>
      <h3 class="popup__title" id="popupTitle">${escapeHtml(node.name)}</h3>
      <p class="popup__lore">${escapeHtml(node.lore)}</p>
      <p class="popup__mod"><b>CHAPTER THEME //</b> ${escapeHtml(ch.title)} — ${escapeHtml(ch.teaser)}</p>
      <span class="popup__locked">LOCKED // COMING SOON</span>
    `;
  }
  el.popupCard.innerHTML = html;
  el.popupCard.style.setProperty('--ch-accent', ch.accent);
  el.nodePopup.hidden = false;
}

function hidePopup() {
  popupNodeId = null;
  el.nodePopup.hidden = true;
}

/* ------------------------------ Castle Doom Armory --------------------- */

function armoryCardHtml(o) {
  const pips = [];
  for (let i = 0; i < o.max; i++) pips.push(`<i class="${i < o.level ? 'on' : ''}"></i>`);
  const maxed = o.cost == null;
  const canBuy = !maxed && o.canAfford;
  const btnLabel = maxed ? 'MAXED' : `${o.action} · ${o.cost} NS`;
  const tierBadge = o.tier2 ? `<span class="armory-card__tier">TIER II</span>` : '';
  const lockCls = o.tier2Locked ? 'is-tier2-locked' : '';
  return `<article class="armory-card armory-card--${o.kind} ${maxed ? 'is-maxed' : ''} ${canBuy ? '' : 'is-poor'} ${lockCls}" data-item="${o.id}" style="--accent:${o.accent}">
    <div class="armory-card__top">
      <span class="armory-card__tag">${escapeHtml(o.tag)}</span>
      <span class="armory-card__rank">${o.kind === 'ally' && o.level === 0 ? 'LOCKED' : `RANK ${o.level}/${o.max}${o.fullMax && o.fullMax !== o.max ? ` (II: ${o.fullMax})` : ''}`}</span>
    </div>
    ${tierBadge}
    <h3 class="armory-card__name">${escapeHtml(o.name)}</h3>
    <p class="armory-card__blurb">${escapeHtml(o.blurb)}</p>
    <div class="armory-card__pips" aria-hidden="true">${pips.join('')}</div>
    <p class="armory-card__preview">${escapeHtml(o.preview)}</p>
    <button type="button" class="armory-card__buy" data-buy="${o.id}" ${canBuy ? '' : 'disabled'}>${escapeHtml(btnLabel)}</button>
  </article>`;
}

function renderArmory() {
  if (!profile) return;
  const offers = armoryOffers(profile);
  el.armoryShards.textContent = String(profile.nornShards || 0);
  const fusion = `<article class="armory-card armory-card--fusion" aria-label="Fusion Altar coming soon">
    <div class="armory-card__top"><span class="armory-card__tag">PHASE 2 TEASER</span><span class="armory-card__rank">LOCKED</span></div>
    <h3 class="armory-card__name">FUSION ALTAR — COMING SOON</h3>
    <p class="armory-card__blurb">Fuse 2 identical 1★ allies → 2★ [×1.6 HP/DMG]. Four total → 3★ [×3.2 HP/DMG]. Expanded Trait Synergies and full Battleworld tiles are on the way.</p>
  </article>`;
  const tier2On = !!(profile.clearedNodes && profile.clearedNodes['6']);
  if (el.armoryTierBanner) {
    el.armoryTierBanner.textContent = tier2On ? 'PHASE II UNLOCKED — HIGHER CAPS' : 'PHASE II LOCKED — CLEAR NODE 6 TO UNLOCK';
    el.armoryTierBanner.classList.toggle('is-unlocked', tier2On);
    el.armoryTierBanner.classList.toggle('is-locked', !tier2On);
  }
  el.armoryGrid.innerHTML = offers.map(armoryCardHtml).join('') + fusion;
}

/* ------------------------------ stage lifecycle ------------------------- */

function stopStage() {
  activeStage = null;
  stageEnded = false;
  firing = false;
  pressed.clear();
  closePause();
  if (mobile) mobile.clearTouches();
  clearTimeout(bannerTimer);
  el.waveBanner.classList.remove('show');
  el.levelUp.hidden = true;
  el.resultOverlay.hidden = true;
  audio.setSiphonHum(false, 0);
  audio.setMusicState({ playing: false, boss: false });
  if (game) game.stop();
  vfx.clear();
}

function launchStage(id) {
  if (!profile) return;
  const node = getNode(id);
  if (!canPlayNode(profile, node)) return;
  hidePopup();
  stopStage();
  activeStage = node;
  stageEnded = false;
  audio.unlock();
  setScreen('stage');
  if (mobile) mobile.clearTouches();
  vfx.clear();
  renderer.setBiome(node.biome);
  renderer.resetDecals();
  audio.setSiphonHum(false, 0);
  hpTrailPct = 100;
  const loadout = computeLoadout(profile);
  game.loadStage(node, loadout);
  game.resize(renderer.w, renderer.h);
  if (mobile) mobile.layout();
  lastTime = 0;
  updateHud(0);
}

function handleStageEnd(won, stats) {
  if (!profile || !activeStage || stageEnded) return;
  stageEnded = true;
  pressed.clear();
  firing = false;
  closePause();
  if (mobile) mobile.clearTouches();
  el.levelUp.hidden = true;
  audio.setSiphonHum(false, 0);
  const outcome = resolveStageResult(profile, activeStage, won, stats);
  saveProfile(profile);
  audio.setMusicState({ playing: false, boss: false });
  if (outcome.chapter2Conquered) {
    showBanner('PHASE 2 CONQUERED!', 'CHAPTER 2 COMPLETE // NODES 7-12 CLEARED', { cleared: true });
  }
  showResult(outcome, stats);
}

function showResult(outcome, stats) {
  const node = activeStage;
  el.resultOverlay.hidden = false;
  el.resultOverlay.classList.toggle('is-win', !!outcome.won);
  el.resultOverlay.classList.toggle('is-loss', !outcome.won);
  el.resultEyebrow.textContent = outcome.won
    ? `STAGE ${pad2(node.id)} CLEARED // ${node.name} // ${rankTitle(profile)}`
    : `STAGE ${pad2(node.id)} // ${node.name} // THRONE VACANT`;
  el.resultTitle.textContent = outcome.won ? 'VICTORY' : 'DEFEATED';
  el.resultStars.textContent = `${'★'.repeat(outcome.stars)}${'☆'.repeat(3 - outcome.stars)}`;
  el.resultStars.classList.toggle('is-zero', outcome.stars === 0);
  el.rsKills.textContent = String(stats.kills || 0);
  el.rsSteals.textContent = String(stats.steals || 0);
  el.rsScore.textContent = String(stats.score || 0);
  el.rsKillNs.textContent = `+${outcome.killNs} NS`;
  el.rsBounty.textContent = `+${outcome.bountyBonus} NS`;
  el.rsFirst.textContent = `+${outcome.firstBonus} NS`;
  el.rsReplay.textContent = `+${outcome.replayBonus} NS`;
  el.rsReplayRow.hidden = outcome.replayBonus <= 0;
  el.rsTotal.textContent = `+${outcome.totalNs} NS`;
  // Explicit 1-3 star breakdown + score/bonus multiplier.
  if (el.rsStarsBreak && Array.isArray(outcome.starBreakdown)) {
    el.rsStarsBreak.innerHTML = outcome.starBreakdown.map((l) =>
      `<div class="rs-starline ${l.earned ? 'is-on' : ''}"><span>${'★'.repeat(l.stars)}</span><b>${escapeHtml(l.text)}</b><i>${l.earned ? 'EARNED' : '—'}</i></div>`).join('');
  }
  if (el.rsStarMult) {
    el.rsStarMult.textContent = outcome.won ? `★ STAR MULTIPLIER ×${outcome.starMult.toFixed(2)} — SCORE & REPLAY BONUS BOOSTED` : '';
    el.rsStarMult.hidden = !outcome.won;
  }
  el.nextStageBtn.hidden = !outcome.unlockedNext;
  el.nextStageBtn.dataset.next = outcome.unlockedNext ? String(outcome.unlockedNext) : '';
  el.resultHint.textContent = outcome.won
    ? `SHARDS SAVED TO ${String(profile.displayName).toUpperCase()} // ${outcome.unlockedNext ? `STAGE ${pad2(outcome.unlockedNext)} UNLOCKED` : (outcome.chapter2Conquered ? 'PHASE 2 CONQUERED! CHAPTER 2 COMPLETE — LOCKED CHAPTERS COMING SOON' : 'CHAPTER 1 COMPLETE — LOCKED CHAPTERS COMING SOON')}`
    : 'PARTIAL NS FROM KILLS & STEALS SAVED — NO RUN IS WASTED';
}

/* ------------------------------ resize --------------------------------- */

function resize() {
  viewW = Math.max(320, window.innerWidth);
  viewH = Math.max(320, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  if (mobile) mobile.layout();
  // Portrait touch framing: zoom the world camera out to 0.86 and widen the
  // arena slightly so flanking stays playable. One shared transform feeds
  // canvas rendering, touch aim conversion and world-space hitboxes.
  const portraitTouch = !!(mobile && mobile.isTouch() && mobile.isPortrait());
  const zoom = portraitTouch ? MOBILE_TUNING.PORTRAIT_ZOOM : 1;
  const extraW = portraitTouch ? MOBILE_TUNING.PORTRAIT_EXTRA_W : 1;
  renderer.resize(viewW, viewH, dpr, { zoom, extraW });
  renderer.setEdgeInset(mobile && mobile.isTouch() ? mobile.getHudInsets() : null);
  vfx.setViewport(renderer.w, renderer.h);
  if (game) game.resize(renderer.w, renderer.h);
  if (pointer.has) applyPointer();
  else {
    pointer.x = renderer.w * 0.68;
    pointer.y = renderer.h * 0.42;
  }
  if (screen === 'hub' && hubTab === 'map') scheduleMapRelayout();
}

function scheduleResize() {
  if (resizeQueued) return;
  resizeQueued = requestAnimationFrame(() => {
    resizeQueued = 0;
    resize();
  });
}

function scheduleMapRelayout() {
  if (mapResizeQueued) return;
  mapResizeQueued = requestAnimationFrame(() => {
    mapResizeQueued = 0;
    if (screen !== 'hub' || hubTab !== 'map' || !profile) return;
    const scrolled = el.mapScroll.scrollTop;
    renderMap();
    el.mapScroll.scrollTop = Math.min(scrolled, Math.max(0, el.mapScroll.scrollHeight - el.mapScroll.clientHeight));
  });
}

/* ------------------------------ UI bindings ----------------------------- */

el.muteBtn.addEventListener('click', () => {
  audio.unlock();
  toggleMute();
  el.muteBtn.blur();
});
el.wtMute.addEventListener('click', () => {
  audio.unlock();
  toggleMute();
  el.wtMute.blur();
});

el.entryForm.addEventListener('submit', (event) => {
  event.preventDefault();
  audio.unlock();
  const clean = cleanUsername(el.usernameInput.value);
  if (!clean) {
    el.entryError.textContent = 'ENTER A USERNAME TO TAKE THE THRONE.';
    el.entryError.hidden = false;
    try { el.usernameInput.focus(); } catch (err) { /* ignore */ }
    return;
  }
  el.entryError.hidden = true;
  enterProfile(clean);
});

el.tabMap.addEventListener('click', () => { if (hubTab !== 'map') setHubTab('map', true); });
el.tabArmory.addEventListener('click', () => { if (hubTab !== 'armory') setHubTab('armory', false); });

el.wtSwitch.addEventListener('click', () => {
  if (profile) {
    profile.lastPlayed = Date.now();
    saveProfile(profile);
  }
  profile = null;
  openEntry();
});

el.myPositionBtn.addEventListener('click', () => {
  if (profile) scrollToNode(profile.highestUnlockedNode || 1, true);
});

el.mapNodes.addEventListener('click', (event) => {
  const btn = event.target.closest('.map-node');
  if (!btn) return;
  audio.unlock();
  openNodePopup(Number(btn.dataset.node));
});

el.nodePopup.addEventListener('click', (event) => {
  const target = event.target.closest('[data-popup]');
  if (target) {
    const action = target.dataset.popup;
    if (action === 'close') hidePopup();
    else if (action === 'play' && popupNodeId != null) {
      const id = popupNodeId;
      hidePopup();
      launchStage(id);
    }
    return;
  }
  if (event.target === el.nodePopup || event.target === el.popupBackdrop) hidePopup();
});

el.armoryGrid.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-buy]');
  if (!btn || !profile) return;
  const offer = armoryOffers(profile).find((o) => o.id === btn.dataset.buy);
  if (!offer) return;
  audio.unlock();
  const res = applyPurchase(profile, offer);
  if (!res.ok) { audio.playHit(); return; }
  saveProfile(profile);
  audio.playPurchase();
  syncTopbar();
  renderArmory();
  const card = el.armoryGrid.querySelector(`[data-item="${offer.id}"]`);
  if (card) {
    card.classList.add('is-flash');
    window.setTimeout(() => card.classList.remove('is-flash'), 700);
  }
});

el.nextStageBtn.addEventListener('click', () => {
  const next = Number(el.nextStageBtn.dataset.next);
  if (next) launchStage(next);
});
el.retryBtn.addEventListener('click', () => { if (activeStage) launchStage(activeStage.id); });
el.mapBtn.addEventListener('click', () => openHub('map', true));
el.armoryBtn.addEventListener('click', () => openHub('armory', false));

/* ------------------------------ input ---------------------------------- */

window.addEventListener('keydown', (event) => {
  const t = event.target;
  // Let the username field type normally (Enter submits the form).
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
  audio.unlock();
  const code = event.code;

  if (code === 'KeyM') {
    if (!event.repeat) toggleMute();
    return;
  }

  if (screen !== 'stage') {
    if (code === 'Escape') hidePopup();
    return;
  }
  if (!game) return;

  // Paused (mobile pause overlay): only Escape resumes.
  if (paused) {
    if (code === 'Escape') closePause();
    return;
  }

  // Result overlay (victory / defeat) open: Enter = next or retry, R = retry, Esc = map.
  if (!el.resultOverlay.hidden) {
    if (code === 'Enter' || code === 'KeyR') {
      event.preventDefault();
      if (event.repeat) return;
      if (code === 'Enter' && !el.nextStageBtn.hidden) el.nextStageBtn.click();
      else if (activeStage) launchStage(activeStage.id);
    } else if (code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) openHub('map', true);
    }
    return;
  }

  if (game.state === 'levelup') {
    const index = code === 'Digit1' || code === 'Numpad1' ? 0
      : code === 'Digit2' || code === 'Numpad2' ? 1
      : code === 'Digit3' || code === 'Numpad3' ? 2 : -1;
    if (index >= 0) {
      event.preventDefault();
      if (!event.repeat) {
        const offer = game.currentOffers[index];
        if (offer) pickUpgrade(offer.id);
      }
    } else if (code === 'Space' || code === 'Enter' || code === 'ArrowUp' || code === 'ArrowDown') {
      event.preventDefault();
    }
    return;
  }

  if (game.state !== 'playing') return;

  if (MOVE_CODES.has(code)) {
    pressed.add(code);
    event.preventDefault();
    return;
  }
  if (event.repeat) return;

  if (code === 'Space') {
    event.preventDefault();
    game.requestDash();
  } else if (code === 'KeyC') {
    event.preventDefault();
    game.toggleSiphon();
  } else if (code === 'KeyQ') {
    event.preventDefault();
    game.triggerUltimate();
  }
});

window.addEventListener('keyup', (event) => {
  pressed.delete(event.code);
});

function applyPointer() {
  const r = canvas.getBoundingClientRect();
  const sx = clamp(pointer.clientX - r.left, 0, viewW);
  const sy = clamp(pointer.clientY - r.top, 0, viewH);
  // Screen -> world through the active camera (identity on desktop).
  pointer.x = sx / renderer.zoom + renderer.camX;
  pointer.y = sy / renderer.zoom + renderer.camY;
  pointer.has = true;
}

function setPointer(event) {
  pointer.clientX = event.clientX;
  pointer.clientY = event.clientY;
  applyPointer();
}

window.addEventListener('pointermove', setPointer, { passive: true });
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true, passive: true });

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  // Touch input belongs to mobile.js; never let a first touch fire a left click.
  if (event.pointerType === 'touch' && mobile && mobile.isTouch()) return;
  setPointer(event);
  if (screen !== 'stage' || !game) return;
  if (event.button === 0) {
    // A left click while siphoning cancels the beam and resumes firing at once.
    if (game.state === 'playing' && game.player.siphonOn) game.toggleSiphon();
    if (game.state === 'playing') firing = true;
  } else if (event.button === 2) {
    event.preventDefault();
    game.triggerUltimate();
  }
});
window.addEventListener('pointerup', (event) => {
  if (event.button === 0) firing = false;
});
window.addEventListener('pointercancel', () => { firing = false; });
window.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('blur', () => {
  pressed.clear();
  firing = false;
  if (mobile) mobile.clearTouches();
});
window.addEventListener('pagehide', () => {
  pressed.clear();
  firing = false;
  if (mobile) mobile.clearTouches();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pressed.clear();
    firing = false;
    if (mobile) mobile.clearTouches();
    lastTime = 0;
  }
});

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', scheduleResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);

/* ------------------------------ loop ----------------------------------- */

function readMove() {
  let ix = 0;
  let iy = 0;
  if (pressed.has('KeyA') || pressed.has('ArrowLeft')) ix -= 1;
  if (pressed.has('KeyD') || pressed.has('ArrowRight')) ix += 1;
  if (pressed.has('KeyW') || pressed.has('ArrowUp')) iy -= 1;
  if (pressed.has('KeyS') || pressed.has('ArrowDown')) iy += 1;
  const len = Math.hypot(ix, iy);
  if (len > 1) {
    ix /= len;
    iy /= len;
  }
  return { ix, iy };
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.05);
  if (!paused) elapsed += dt;

  if (screen === 'stage' && game) {
    const P = game.player;
    let aim;
    if (!paused) {
      // VFX and hit-stop timers keep ticking even while simulation is frozen.
      vfx.update(dt);
      if (mobile && mobile.isTouch()) {
        // Touch controls: left thumb walks, a dedicated finger on the open
        // arena aims at its exact world point and fires manual bolts ONLY
        // while it is held. No auto-aim and no auto-fire.
        const mv = game.state === 'playing' ? mobile.getMove() : { ix: 0, iy: 0 };
        const touchAim = mobile.getAimPoint();
        const touchFiring = game.state === 'playing' && mobile.isFiring();
        aim = touchAim || { x: P.x + P.facing * 260 * game.scale, y: P.y - 105 * game.scale };
        if (game.state === 'playing' && !vfx.isHitStopped()) {
          game.update(dt, {
            moveX: mv.ix,
            moveY: mv.iy,
            aimX: aim.x,
            aimY: aim.y,
            firing: touchFiring,
          });
        }
      } else {
        // Desktop path: unchanged keyboard + mouse controls.
        const { ix, iy } = game.state === 'playing' ? readMove() : { ix: 0, iy: 0 };
        aim = pointer.has
          ? { x: pointer.x, y: pointer.y }
          : { x: P.x + P.facing * 260, y: P.y - 105 * game.scale };
        if (game.state === 'playing' && !vfx.isHitStopped()) {
          game.update(dt, {
            moveX: ix,
            moveY: iy,
            aimX: aim.x,
            aimY: aim.y,
            firing: firing && game.state === 'playing',
          });
        }
      }
      if (game.state !== 'playing') audio.setSiphonHum(false, 0);
    } else {
      aim = pointer.has
        ? { x: pointer.x, y: pointer.y }
        : { x: P.x + P.facing * 260, y: P.y - 105 * game.scale };
    }

    const touch = !!(mobile && mobile.isTouch());
    renderer.render({ time: elapsed, dt: paused ? 0 : dt, game, vfx, aim, touch });
    // Procedural music: normal combat pulse, deeper Boss Tension layer on Stage Bosses (Nodes 9 & 12).
    audio.setMusicState({
      playing: game.state === 'playing' && !paused,
      boss: !!(game.stage && (game.stage.id === 9 || game.stage.id === 12) && game.enemies.some((e) => e.isBoss && !e.dead)),
    });
    updateHud(dt);
    if (mobile) mobile.render(paused ? 0 : dt);
  }

  requestAnimationFrame(frame);
}

/* ------------------------------ pause overlay -------------------------- */

if (el.pauseResumeBtn) {
  el.pauseResumeBtn.addEventListener('click', () => { audio.unlock(); closePause(); });
}
if (el.pauseRetryBtn) {
  el.pauseRetryBtn.addEventListener('click', () => {
    audio.unlock();
    closePause();
    if (activeStage) launchStage(activeStage.id);
  });
}
if (el.pauseMapBtn) {
  el.pauseMapBtn.addEventListener('click', () => { audio.unlock(); closePause(); openHub('map', true); });
}
if (el.pauseMuteBtn) {
  el.pauseMuteBtn.addEventListener('click', () => { audio.unlock(); toggleMute(); });
}

/* ------------------------------ boot ----------------------------------- */

mobile = new MobileControls({
  renderer,
  audio,
  getGame: () => game,
  getScreen: () => screen,
  onTouchMode: () => { syncMobileVisibility(); scheduleResize(); },
  onPauseRequest: () => openPause(),
  onToggleMute: () => toggleMute(),
});

resize();
game = new CombatGame({
  renderer, vfx, audio,
  callbacks: {
    onWave: (title, sub, opts) => { if (screen === 'stage') showBanner(title, sub, opts || {}); },
    onBanner: (title, sub, opts) => { if (screen === 'stage') showBanner(title, sub, opts || { boss: true }); },
    onLevelUp: (offers, level, pending) => { if (screen === 'stage') showLevelUp(offers, level, pending); },
    onVictory: (stats) => handleStageEnd(true, stats),
    onGameOver: (stats) => handleStageEnd(false, stats),
  },
});
game.resize(renderer.w, renderer.h);
requestAnimationFrame(frame);
openEntry();
