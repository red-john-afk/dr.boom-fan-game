// 3d-shooter/src/game/feel.js
// Pure game-feel timers: hit-stop (short sim freeze on heavy impacts) and the kill-chain combo.
// No DOM, no Three.js, no game state — game.js owns the numbers and feeds time in.

export const COMBO_WINDOW = 2.8;      // seconds between kills to keep a chain alive
export const COMBO_STEP = 0.08;       // +8% score per chain step
export const COMBO_MAX_BONUS = 10;    // score bonus caps at x1.8
export const COMBO_TIERS = Object.freeze([
  { min: 2, label: 'DOUBLE KILL', tone: 'gold' },
  { min: 3, label: 'TRIPLE KILL', tone: 'emerald' },
  { min: 5, label: 'RAMPAGE', tone: 'gold' },
  { min: 8, label: 'BLOODBATH', tone: 'red' },
  { min: 12, label: 'SOVEREIGN WRATH', tone: 'red' },
]);

export function comboMultiplier(combo) {
  return 1 + Math.min(Math.max(0, combo - 1), COMBO_MAX_BONUS) * COMBO_STEP;
}

export function comboLabel(combo) {
  let out = null;
  for (const tier of COMBO_TIERS) if (combo >= tier.min) out = tier;
  return out;
}

export function createFeel() {
  const api = {
    hitStopT: 0,        // seconds of remaining sim freeze
    combo: 0,           // current kill chain length
    comboT: 0,          // seconds left before the chain drops
    comboLastT: -999,   // run-time of the last kill
    comboBest: 0,
    comboTier: null,    // last tier object reached (for HUD pop)

    /** Freeze the simulation for `sec` seconds (heavy kills, hurt, boss phase). Capped at 0.12 s. */
    hitStop(sec) {
      api.hitStopT = Math.min(0.12, Math.max(api.hitStopT, sec));
    },

    /**
     * Record a kill. Returns { combo, mult, tier } — `tier` is set only when a new
     * milestone is crossed by this kill, so callers can play a banner once.
     */
    registerKill(runTime) {
      const alive = api.combo > 0 && runTime - api.comboLastT <= COMBO_WINDOW + 0.0001;
      const prevTier = comboLabel(alive ? api.combo : 0);
      api.combo = alive ? api.combo + 1 : 1;
      api.comboLastT = runTime;
      api.comboT = COMBO_WINDOW;
      if (api.combo > api.comboBest) api.comboBest = api.combo;
      const nextTier = comboLabel(api.combo);
      const tier = nextTier && (!prevTier || nextTier.min !== prevTier.min) ? nextTier : null;
      if (tier) api.comboTier = tier;
      return { combo: api.combo, mult: comboMultiplier(api.combo), tier };
    },

    /** Advance timers with real frame time (seconds). */
    tick(dt) {
      if (api.hitStopT > 0) api.hitStopT = Math.max(0, api.hitStopT - dt);
      if (api.combo > 0) {
        api.comboT -= dt;
        if (api.comboT <= 0) { api.combo = 0; api.comboT = 0; api.comboTier = null; }
      }
    },

    /** Fresh stage / menu: drop every transient. */
    reset() {
      api.hitStopT = 0;
      api.combo = 0;
      api.comboT = 0;
      api.comboLastT = -999;
      api.comboBest = 0;
      api.comboTier = null;
    },
  };
  return api;
}
