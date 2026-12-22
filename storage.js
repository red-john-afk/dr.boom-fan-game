/* ==========================================================================
   DOOM'S CAMPAIGN — persistent multi-username profiles (localStorage)
   All profiles live under one key, keyed by trimmed lowercase username.
   The display name keeps the player's capitalization.
   ========================================================================== */

export const STORAGE_KEY = 'doom_sovereign_profiles_v1';
export const MAX_USERNAME = 16;

function store() {
  try {
    const s = window.localStorage;
    const probe = '__doom_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch (err) {
    return null;
  }
}

/** Trimmed lowercase lookup key. */
export function usernameKey(name) {
  return String(name == null ? '' : name).trim().toLowerCase().slice(0, MAX_USERNAME);
}

/** Clean display name that keeps the player's capitalization. */
export function cleanUsername(name) {
  return String(name == null ? '' : name)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .slice(0, MAX_USERNAME);
}

const int = (v, lo, hi, fallback) => {
  const n = Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(lo, Math.min(hi, n));
};
const bool = (v) => v === true;

export function createDefaultProfile(key, displayName) {
  return {
    username: key,
    displayName: displayName || key,
    lastPlayed: Date.now(),
    nornShards: 0,
    highestUnlockedNode: 1,
    clearedNodes: {},
    upgrades: { hpRank: 0, damageRank: 0, siphonRank: 0, speedRank: 0, dashRank: 0 },
    unlockedAllies: { doombot: false, witch: false },
    allyRanks: { doombot: 0, witch: 0 },
    activeAllies: [],
    stats: { totalKills: 0, totalSteals: 0, totalRuns: 0, totalBounties: 0 },
  };
}

/** Merge loaded data over defaults so older or partial saves stay valid. */
export function sanitizeProfile(raw, key, displayName) {
  const base = createDefaultProfile(key, displayName || key);
  if (!raw || typeof raw !== 'object') return base;

  base.displayName = cleanUsername(raw.displayName) || displayName || key;
  base.lastPlayed = Number.isFinite(raw.lastPlayed) ? raw.lastPlayed : 0;
  base.nornShards = int(raw.nornShards, 0, 9999999, 0);
  base.highestUnlockedNode = int(raw.highestUnlockedNode, 1, 12, 1);

  if (raw.clearedNodes && typeof raw.clearedNodes === 'object') {
    for (const [id, rec] of Object.entries(raw.clearedNodes)) {
      if (!rec || typeof rec !== 'object') continue;
      base.clearedNodes[id] = {
        stars: int(rec.stars, 1, 3, 1),
        bestScore: int(rec.bestScore, 0, 9999999, 0),
        bestTime: Number.isFinite(rec.bestTime) ? Math.max(0, rec.bestTime) : 0,
        clears: int(rec.clears, 1, 9999, 1),
        bountyDone: bool(rec.bountyDone),
      };
    }
  }

  const u = raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {};
  // Chapter 2 Armory Tier II caps: HP 8, DMG 8, Siphon 7, Speed 5, Dash 5.
  base.upgrades.hpRank = int(u.hpRank, 0, 8, 0);
  base.upgrades.damageRank = int(u.damageRank, 0, 8, 0);
  base.upgrades.siphonRank = int(u.siphonRank, 0, 7, 0);
  base.upgrades.speedRank = int(u.speedRank, 0, 5, 0);
  base.upgrades.dashRank = int(u.dashRank, 0, 5, 0);

  // SAVE MIGRATION: clearing Node 6 unlocks Node 7 (Chapter 2) and
  // Armory Tier II, even on profiles saved before Chapter 2 existed.
  const node6Cleared = !!base.clearedNodes['6'];
  if (node6Cleared && base.highestUnlockedNode < 7) base.highestUnlockedNode = 7;
  const tier2Rank = base.upgrades.hpRank > 6 || base.upgrades.damageRank > 6
    || base.upgrades.siphonRank > 5 || base.upgrades.speedRank > 4 || base.upgrades.dashRank > 4;
  if (tier2Rank && base.highestUnlockedNode < 7) base.highestUnlockedNode = 7;

  const ua = raw.unlockedAllies && typeof raw.unlockedAllies === 'object' ? raw.unlockedAllies : {};
  base.unlockedAllies.doombot = bool(ua.doombot);
  base.unlockedAllies.witch = bool(ua.witch);

  const ar = raw.allyRanks && typeof raw.allyRanks === 'object' ? raw.allyRanks : {};
  base.allyRanks.doombot = base.unlockedAllies.doombot ? int(ar.doombot, 1, 3, 1) : 0;
  base.allyRanks.witch = base.unlockedAllies.witch ? int(ar.witch, 1, 3, 1) : 0;

  // Unlocked allies are deployed together; keep the equipped list in sync.
  base.activeAllies = [];
  if (base.unlockedAllies.doombot) base.activeAllies.push('doombot');
  if (base.unlockedAllies.witch) base.activeAllies.push('witch');

  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  base.stats.totalKills = int(st.totalKills, 0, 99999999, 0);
  base.stats.totalSteals = int(st.totalSteals, 0, 99999999, 0);
  base.stats.totalRuns = int(st.totalRuns, 0, 99999999, 0);
  base.stats.totalBounties = int(st.totalBounties, 0, 99999999, 0);
  return base;
}

export function loadProfiles() {
  const s = store();
  if (!s) return {};
  try {
    const raw = s.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out = {};
    for (const [key, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec !== 'object') continue;
      const k = usernameKey(rec.username || key);
      if (!k) continue;
      out[k] = sanitizeProfile(rec, k, rec.displayName || key);
    }
    return out;
  } catch (err) {
    return {};
  }
}

export function saveProfiles(profiles) {
  const s = store();
  if (!s) return false;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(profiles || {}));
    return true;
  } catch (err) {
    return false;
  }
}

/** Load one profile, create it when missing, and write it back. */
export function ensureProfile(name) {
  const key = usernameKey(name);
  if (!key) return null;
  const display = cleanUsername(name) || key;
  const profiles = loadProfiles();
  let profile = profiles[key] || null;
  const now = Date.now();
  if (!profile) {
    profile = createDefaultProfile(key, display);
  } else {
    // Keep the newest capitalization the player typed.
    profile.displayName = display;
  }
  profile.lastPlayed = now;
  profiles[key] = profile;
  saveProfiles(profiles);
  return profile;
}

export function saveProfile(profile) {
  if (!profile || !profile.username) return false;
  const key = usernameKey(profile.username);
  if (!key) return false;
  const profiles = loadProfiles();
  profiles[key] = profile;
  return saveProfiles(profiles);
}

/** Profiles sorted by most recently played. */
export function listProfiles() {
  return Object.values(loadProfiles())
    .filter((p) => p && p.username)
    .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
}
