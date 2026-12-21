/* ==========================================================================
   DOOM'S CAMPAIGN — 36-node saga map, chapters, bounties and Stage data.
   The ENTIRE map is driven by CAMPAIGN_NODES. Making nodes 7..36 playable
   later only needs a `playable: true` flag plus biome/waves/boss data.
   ========================================================================== */

import { ALLY_DEFS, ALLY_ORDER, SYNERGY } from './allies.js';

export const TOTAL_NODES = 36;
export const MAX_PLAYABLE_NODE = 6;
export const NODES_PER_CHAPTER = 6;

export const CHAPTERS = [
  { id: 1, title: 'THE HOMEFRONT SAGA', subtitle: 'MIDTOWN → WESTVIEW', teaser: 'Six fully playable arenas, each with its own biome, wave script and boss.', playable: true, accent: '#00e676', landmark: 'home' },
  { id: 2, title: 'KAMAR-TAJ & AVENGERS TOWER', subtitle: 'MYSTIC ARTS // STARK TECH', teaser: 'Sling-ring trials and Stark tower defense.', playable: false, accent: '#ffd600', landmark: 'tower' },
  { id: 3, title: 'SOKOVIA & WAKANDA', subtitle: 'UPLIFTED CITY // VIBRANIUM NATION', teaser: 'Collapsing districts and vibranium trials.', playable: false, accent: '#00e5ff', landmark: 'panther' },
  { id: 4, title: 'NIDAVELLIR & SAKAAR', subtitle: 'STAR FORGE // CHAMPION ARENA', teaser: 'Dwarven star forges and gladiator pits.', playable: false, accent: '#ff8f00', landmark: 'forge' },
  { id: 5, title: 'KNOWHERE & VORMIK', subtitle: 'CELESTIAL MINES // SOUL CLIFF', teaser: 'Smuggler vaults and the soul stone cliff.', playable: false, accent: '#b388ff', landmark: 'skull' },
  { id: 6, title: 'QUANTUM REALM & THE VOID', subtitle: 'TIME VORTEX // BATTLEWORLD', teaser: 'Quantum tunnels and Battleworld itself.', playable: false, accent: '#ff1744', landmark: 'crown' },
];

const PREVIEW_LOCATIONS = [
  { name: 'KAMAR-TAJ GATES', teaser: 'Mystic wards guard the first mirror gate.' },
  { name: 'MIRROR DIMENSION', teaser: 'The city bends in glass.' },
  { name: 'HONG KONG SANCTUM', teaser: 'A collapsing sanctum under dark magic.' },
  { name: 'AVENGERS TOWER DECK', teaser: 'Arc reactors hum above the landing pad.' },
  { name: 'STARK LAB BAY', teaser: 'Prototype gauntlets wake up angry.' },
  { name: 'HULK CONTAINMENT', teaser: 'The door is the only thing holding him in.' },
  { name: 'SOKOVIA UPLIFT', teaser: 'A city torn from the earth.' },
  { name: 'NOVI GRAD BRIDGE', teaser: 'Hold the line above the clouds.' },
  { name: 'HYDRA FOUNDRY', teaser: 'Old war machines, new masters.' },
  { name: 'WAKANDAN BORDER', teaser: 'Shield walls and silent watchers.' },
  { name: 'VIBRANIUM MINE', teaser: 'Sonar pulses in the deep dark.' },
  { name: 'THRONE OF BAST', teaser: 'The panther court passes judgment.' },
  { name: 'NIDAVELLIR FORGE', teaser: 'Molten metal rains on the ring.' },
  { name: 'STAR FORGE CORE', teaser: 'A dying neutron star waits.' },
  { name: 'RELIC VAULT ASGARD', teaser: 'Every artifact wants a wielder.' },
  { name: 'SAKAAR ARENA', teaser: 'The crowd wants blood.' },
  { name: "GRANDMASTER'S BOX", teaser: 'A fixed game with a rigged board.' },
  { name: 'BIFROST JUNKYARD', teaser: 'Broken ships, broken oaths.' },
  { name: 'KNOWHERE MARKET', teaser: 'Everything is for sale, including heroes.' },
  { name: "COLLECTOR'S VAULT", teaser: 'One more exhibit for the collection.' },
  { name: 'CELESTIAL SKULL', teaser: 'Mining the bones of a god.' },
  { name: 'VORMIK ASCENT', teaser: 'A long climb to a cold summit.' },
  { name: 'SOUL STONE CLIFF', teaser: 'A soul for a soul.' },
  { name: "RED SKULL'S SHRINE", teaser: 'The keeper of the cliff remembers Hydra.' },
  { name: 'QUANTUM TUNNEL', teaser: 'Time runs sideways here.' },
  { name: 'PYM LAB SHRINK', teaser: 'Getting smaller is not the hard part.' },
  { name: 'TIME VORTEX', teaser: 'Every second burns twice.' },
  { name: 'THE VOID GATE', teaser: 'Battleworld starts at the edge of nothing.' },
  { name: 'BATTLEWORLD THRONE', teaser: 'A planet stitched from dying worlds.' },
  { name: 'DOOMSTADT ETERNAL', teaser: 'The final throne under a bleeding sun.' },
];

const BOSS_WAVES_LABEL = 'BOSS';

/** The six playable arenas. Every arena owns its biome, wave script, boss, bounty and tiles. */
const PLAYABLE_NODES = [
  {
    id: 1, chapter: 1, playable: true,
    name: 'MIDTOWN NYC', short: 'NYC', biome: 'midtown',
    lore: 'Spider-Man scouts swing through a gridlocked Midtown. Cracked asphalt, yellow caution tape and a city that never sleeps.',
    threats: ['WEB-LINE ANCHORS', 'FLANK HOPS'],
    modifier: null,
    tiles: [],
    bounty: { kind: 'steal', target: 2, ns: 15, label: 'STEAL 2 POWERS' },
    boss: { type: 'spider', name: 'WEB-SLINGER CAPTAIN' },
    waves: [
      { queue: ['spider', 'spider', 'spider'], label: 'SPIDER-MAN SCOUTS' },
      { queue: ['spider', 'spider', 'spider', 'spider', 'spider'], label: 'WEB-SLINGERS SWARM', interval: 0.72 },
      { queue: ['spider', 'spider'], boss: true, label: 'WEB-SLINGER CAPTAIN' },
    ],
    rewards: { first: 60, replay: 12 },
  },
  {
    id: 2, chapter: 1, playable: true,
    name: 'SANCTUM SANCTORUM', short: 'SANCTUM', biome: 'sanctum',
    lore: 'Warm hardwood under a glowing golden mandala seal. Dr. Strange bends the room with sling-ring portals while Spider-Man flanks.',
    threats: ['SLING-RING PORTALS', 'ELDRITCH MANDALAS', 'CRIMSON BANDS BEAM'],
    modifier: null,
    tiles: [],
    bounty: { kind: 'multikill', target: 1, ns: 18, label: 'TRIGGER A MULTI-KILL' },
    boss: { type: 'strange', name: 'SORCERER SUPREME' },
    waves: [
      { queue: ['strange', 'spider', 'spider'], label: 'SANCTUM SENTINELS' },
      { queue: ['strange', 'spider', 'spider', 'strange', 'spider'], label: 'PORTALS OPEN', interval: 0.74 },
      { queue: ['spider', 'spider'], boss: true, label: 'THE SORCERER SUPREME' },
    ],
    rewards: { first: 70, replay: 14 },
  },
  {
    id: 3, chapter: 1, playable: true,
    name: "PUNISHER'S SAFE HOUSE", short: 'SAFEHOUSE', biome: 'safehouse',
    lore: 'A cold concrete warehouse stacked with crates and chalk outlines. Close quarters, red strip lighting, no room to breathe.',
    threats: ['ELASTIC WHIP LUNGES', 'FRONTAL DEFLECTION', 'FLANK PRESSURE'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'surge', fx: 0.30, fy: 0.62 }, { type: 'cursed', fx: 0.70, fy: 0.68 }],
    bounty: { kind: 'tileKills', target: 8, ns: 20, label: 'SCORE 8 KILLS ON A TACTICAL TILE' },
    boss: { type: 'reed', name: 'STRETCH-GUARD ENFORCER' },
    waves: [
      { queue: ['reed', 'spider', 'spider'], label: 'WAREHOUSE AMBUSH' },
      { queue: ['reed', 'reed', 'spider', 'strange', 'spider'], label: 'CLOSE-QUARTERS CRUSH', interval: 0.7 },
      { queue: ['spider', 'reed'], boss: true, label: 'STRETCH-GUARD ENFORCER' },
    ],
    rewards: { first: 80, replay: 16 },
  },
  {
    id: 4, chapter: 1, playable: true,
    name: 'BAXTER BUILDING LAB', short: 'BAXTER', biome: 'baxter',
    lore: 'A steel-blue hexagonal lab under faint white architectural arcs. Reed Richards and Dr. Strange pour crossfire from behind deflection shields.',
    threats: ['SHIELDED CROSSFIRE', 'ELASTIC GUARD', 'CRIMSON BANDS'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'cursed', fx: 0.26, fy: 0.58 }, { type: 'surge', fx: 0.74, fy: 0.66 }],
    bounty: { kind: 'bossHp', threshold: 0.60, ns: 22, label: 'DEFEAT THE BOSS ABOVE 60% HP' },
    boss: { type: 'reed', name: 'MR. FANTASTIC ELITE' },
    waves: [
      { queue: ['reed', 'strange'], label: 'LAB SECURITY' },
      { queue: ['reed', 'strange', 'reed', 'strange', 'spider'], label: 'CROSSFIRE PROTOCOL', interval: 0.7 },
      { queue: ['strange', 'strange'], boss: true, label: 'MR. FANTASTIC ELITE' },
    ],
    rewards: { first: 90, replay: 18 },
  },
  {
    id: 5, chapter: 1, playable: true,
    name: 'NEW ASGARD CLIFFS', short: 'ASGARD', biome: 'asgard',
    lore: 'Storm-lashed fjord stone carved with a Norse runic ring. Thor advances under rolling lightning while support heroes press in.',
    threats: ['MJOLNIR BOOMERANG', 'LIGHTNING STRIKE CIRCLES', 'UNSTOPPABLE ADVANCE'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'surge', fx: 0.32, fy: 0.66 }, { type: 'cursed', fx: 0.68, fy: 0.58 }],
    bounty: { kind: 'steal', target: 3, ns: 24, label: 'STEAL 3 POWERS' },
    boss: { type: 'thor', name: 'GOD OF THUNDER' },
    waves: [
      { queue: ['thor', 'spider', 'spider'], label: 'STORM FRONT' },
      { queue: ['thor', 'strange', 'spider', 'spider', 'reed'], label: 'THUNDER & SPELLS', interval: 0.68 },
      { queue: ['spider', 'strange'], boss: true, label: 'GOD OF THUNDER' },
    ],
    rewards: { first: 100, replay: 20 },
  },
  {
    id: 6, chapter: 1, playable: true,
    name: 'WESTVIEW HEX CITADEL', short: 'WESTVIEW', biome: 'westview',
    lore: 'Fractured obsidian-magenta hexes split by crimson reality cracks. Scarlet Witch leads a multi-hero gauntlet in the Chapter 1 finale.',
    threats: ['HOMING HEX BOLTS', 'CHAOS HEX ZONES', 'REALITY PULSE'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'surge', fx: 0.50, fy: 0.50 }, { type: 'cursed', fx: 0.28, fy: 0.68 }, { type: 'cursed', fx: 0.72, fy: 0.68 }],
    bounty: { kind: 'multikill', target: 2, ns: 30, label: 'TRIGGER 2 MULTI-KILLS' },
    boss: { type: 'wanda', name: 'SCARLET WITCH APEX' },
    waves: [
      { queue: ['wanda', 'spider', 'spider'], label: 'HEX DISTORTION' },
      { queue: ['wanda', 'strange', 'reed', 'spider', 'spider'], label: 'MULTI-HERO GAUNTLET', interval: 0.66 },
      { queue: ['wanda', 'thor'], boss: true, label: 'SCARLET WITCH APEX' },
    ],
    rewards: { first: 110, replay: 22 },
  },
];

/** Build all 36 nodes: 6 playable + 30 locked saga previews. */
export const CAMPAIGN_NODES = (() => {
  const nodes = [];
  for (const n of PLAYABLE_NODES) nodes.push(n);
  for (let i = 0; i < PREVIEW_LOCATIONS.length; i++) {
    const id = MAX_PLAYABLE_NODE + 1 + i;
    const chapter = Math.min(CHAPTERS.length, Math.ceil(id / NODES_PER_CHAPTER));
    const loc = PREVIEW_LOCATIONS[i];
    nodes.push({
      id, chapter, playable: false,
      name: loc.name, short: '', biome: null,
      lore: loc.teaser,
      teaser: CHAPTERS[chapter - 1].teaser,
      threats: [], modifier: null, tiles: [], bounty: null, boss: null, waves: [], rewards: null,
      preview: true,
    });
  }
  return nodes;
})();

export function getNode(id) {
  return CAMPAIGN_NODES.find((n) => n.id === id) || null;
}

export function getChapter(id) {
  return CHAPTERS.find((c) => c.id === id) || CHAPTERS[0];
}

export function chapterNodes(chapterId) {
  return CAMPAIGN_NODES.filter((n) => n.chapter === chapterId);
}

/* --------------------------------------------------------------------------
   Norn Shard (NS) rules — exact payout table
   -------------------------------------------------------------------------- */

export const NS_RULES = {
  kill: 1,        // each defeated hero
  bossKill: 5,    // each defeated stage boss
  steal: 2,       // each Siphon power steal
  waveClear: 1,   // each wave cleared
  firstClear: (id) => 50 + id * 10,          // 60, 70, 80, 90, 100, 110
  replay: (id) => 10 + id * 2,               // 12, 14, 16, 18, 20, 22 (x1.0 / x1.25 / x1.5 by stars)
  replayMax: (id) => Math.round((10 + id * 2) * 1.5),
};

export const DEFAULT_LOADOUT = {
  ranks: { hp: 0, damage: 0, siphon: 0, speed: 0, dash: 0, doombot: 0, witch: 0 },
  maxHp: 100,
  damageMult: 1,
  boltTier: 0,
  twinSpread: false,
  siphonSpeedMult: 1,
  siphonRangeMult: 1,
  siphonHealBonus: 0,
  moveMult: 1,
  dashCdMult: 1,
  activeAllies: [],
  allyRanks: {},
  synergy: false,
};

/* --------------------------------------------------------------------------
   Castle Doom Armory — permanent shop, zero random rolls
   -------------------------------------------------------------------------- */

export const ARMORY_ITEMS = [
  {
    id: 'hp', storeKey: 'hpRank', name: 'TITANIUM PLATING', tag: 'VITALITY', accent: '#ff1744',
    max: 6, costs: [40, 60, 85, 115, 150, 200],
    blurb: '+10% Max HP per rank.',
    preview: (lvl) => `${Math.round(100 * (1 + 0.10 * lvl))} → ${Math.round(100 * (1 + 0.10 * (lvl + 1)))} HP`,
  },
  {
    id: 'damage', storeKey: 'damageRank', name: 'GAUNTLET CAPACITORS', tag: 'DAMAGE', accent: '#00e676',
    max: 6, costs: [45, 65, 90, 120, 160, 210],
    blurb: '+12% Bolt Damage per rank. Bolts thicken every 2 ranks; Rank 3+ adds Twin Spread.',
    preview: (lvl) => `${Math.round(100 * (1 + 0.12 * lvl))} → ${Math.round(100 * (1 + 0.12 * (lvl + 1)))}% BOLT DMG${lvl + 1 === 3 ? ' + TWIN SPREAD' : ''}`,
  },
  {
    id: 'siphon', storeKey: 'siphonRank', name: 'SIPHON COIL', tag: 'SIPHON', accent: '#ffd600',
    max: 5, costs: [50, 75, 105, 140, 185],
    blurb: '+15% Siphon speed, +12% range and +4 HP heal on steal per rank.',
    preview: (lvl) => `${(0.35 / (1 + 0.15 * lvl)).toFixed(2)}s → ${(0.35 / (1 + 0.15 * (lvl + 1))).toFixed(2)}s LOCK · RANGE ${(1 + 0.12 * lvl).toFixed(2)}x → ${(1 + 0.12 * (lvl + 1)).toFixed(2)}x · HEAL +${20 + 4 * lvl} → +${20 + 4 * (lvl + 1)} HP`,
  },
  {
    id: 'speed', storeKey: 'speedRank', name: 'CHRONO BOOTS', tag: 'MOBILITY', accent: '#00e5ff',
    max: 4, costs: [40, 65, 95, 130],
    blurb: '+6% Movement Speed per rank.',
    preview: (lvl) => `${Math.round(285 * (1 + 0.06 * lvl))} → ${Math.round(285 * (1 + 0.06 * (lvl + 1)))} MOVE SPEED`,
  },
  {
    id: 'dash', storeKey: 'dashRank', name: 'TIME-PLATFORM RELIC', tag: 'DASH', accent: '#b9f6ca',
    max: 4, costs: [45, 70, 100, 140],
    blurb: '-10% Dash Cooldown per rank.',
    preview: (lvl) => `${(1.5 * (1 - 0.10 * lvl)).toFixed(2)}s → ${(1.5 * (1 - 0.10 * (lvl + 1))).toFixed(2)}s DASH COOLDOWN`,
  },
];

function allyPreview(def, level) {
  const r = def.ranks;
  if (level <= 0) return `RANK 1: ${r[0].hp} HP · ${r[0].dmg} DMG · ${r[0].rate.toFixed(2)}s FIRE`;
  if (level >= 3) return `RANK 3 MAX: ${r[2].hp} HP · ${r[2].dmg} DMG`;
  const a = r[level - 1];
  const b = r[level];
  return `${a.hp} → ${b.hp} HP · ${a.dmg} → ${b.dmg} DMG`;
}

/** Every Armory card with level, exact before → after preview, cost and state. */
export function armoryOffers(profile) {
  const offers = [];
  const upgrades = (profile && profile.upgrades) || {};
  const unlocked = (profile && profile.unlockedAllies) || {};
  const allyRanks = (profile && profile.allyRanks) || {};
  const shards = (profile && profile.nornShards) || 0;

  for (const item of ARMORY_ITEMS) {
    const level = upgrades[item.storeKey] || 0;
    const maxed = level >= item.max;
    const cost = maxed ? null : item.costs[level];
    offers.push({
      kind: 'stat', id: item.id, storeKey: item.storeKey, name: item.name, tag: item.tag, accent: item.accent,
      blurb: item.blurb, level, max: item.max, cost,
      preview: maxed ? 'RANK MAXED' : item.preview(level),
      action: level === 0 ? 'BUY' : 'UPGRADE',
      canAfford: cost !== null && shards >= cost,
    });
  }

  for (const id of ALLY_ORDER) {
    const def = ALLY_DEFS[id];
    const level = unlocked[id] ? Math.max(1, Math.min(3, allyRanks[id] || 1)) : 0;
    const costs = [def.unlockCost, ...def.rankCosts];
    const maxed = level >= 3;
    const cost = maxed ? null : costs[level];
    offers.push({
      kind: 'ally', id, name: def.name, tag: def.tag, accent: def.accent,
      blurb: def.blurb, level, max: 3, cost,
      preview: allyPreview(def, level),
      action: level === 0 ? 'UNLOCK' : 'UPGRADE',
      canAfford: cost !== null && shards >= cost,
    });
  }
  return offers;
}

/** Deduct NS and apply one Armory purchase. Returns { ok, reason, offer }. */
export function applyPurchase(profile, offer) {
  if (!profile || !offer) return { ok: false, reason: 'missing' };
  if (offer.cost == null) return { ok: false, reason: 'maxed' };
  if (profile.nornShards < offer.cost) return { ok: false, reason: 'poor' };
  profile.nornShards -= offer.cost;
  if (offer.kind === 'ally') {
    if (!profile.unlockedAllies[offer.id]) {
      profile.unlockedAllies[offer.id] = true;
      profile.allyRanks[offer.id] = 1;
    } else {
      profile.allyRanks[offer.id] = Math.min(3, (profile.allyRanks[offer.id] || 1) + 1);
    }
    if (!profile.activeAllies.includes(offer.id)) profile.activeAllies.push(offer.id);
  } else {
    profile.upgrades[offer.storeKey] = Math.min(offer.max, (profile.upgrades[offer.storeKey] || 0) + 1);
  }
  profile.lastPlayed = Date.now();
  return { ok: true, cost: offer.cost, offer };
}

/* --------------------------------------------------------------------------
   Ranks, loadout, node state and stage results
   -------------------------------------------------------------------------- */

export function computeArmoryRanks(profile) {
  const u = (profile && profile.upgrades) || {};
  const ua = (profile && profile.unlockedAllies) || {};
  const ar = (profile && profile.allyRanks) || {};
  return {
    hp: u.hpRank || 0,
    damage: u.damageRank || 0,
    siphon: u.siphonRank || 0,
    speed: u.speedRank || 0,
    dash: u.dashRank || 0,
    doombot: ua.doombot ? Math.max(1, Math.min(3, ar.doombot || 1)) : 0,
    witch: ua.witch ? Math.max(1, Math.min(3, ar.witch || 1)) : 0,
  };
}

/** Exiled Victor → Iron Sorcerer → Lord of Latveria → God Emperor. */
export function rankTitle(profile) {
  const cleared = Object.keys((profile && profile.clearedNodes) || {}).length;
  const r = computeArmoryRanks(profile);
  const ranks = r.hp + r.damage + r.siphon + r.speed + r.dash + r.doombot + r.witch;
  const allies = (r.doombot > 0 ? 1 : 0) + (r.witch > 0 ? 1 : 0);
  const score = cleared + ranks * 0.25 + allies * 0.5;
  if (score >= 9) return 'GOD EMPEROR';
  if (score >= 5) return 'LORD OF LATVERIA';
  if (score >= 2) return 'IRON SORCERER';
  return 'EXILED VICTOR';
}

/** Permanent profile upgrades turned into run stats. */
export function computeLoadout(profile) {
  const r = computeArmoryRanks(profile);
  const activeAllies = [];
  const allyRanks = {};
  if (r.doombot > 0) { activeAllies.push('doombot'); allyRanks.doombot = r.doombot; }
  if (r.witch > 0) { activeAllies.push('witch'); allyRanks.witch = r.witch; }
  const synergy = activeAllies.length === 2;
  return {
    ranks: r,
    rankTitle: rankTitle(profile),
    maxHp: Math.round(100 * (1 + 0.10 * r.hp)),
    damageMult: 1 + 0.12 * r.damage,
    boltTier: Math.ceil(r.damage / 2),
    twinSpread: r.damage >= 3,
    siphonSpeedMult: 1 + 0.15 * r.siphon,
    siphonRangeMult: (1 + 0.12 * r.siphon) * (synergy ? SYNERGY.siphonRange : 1),
    siphonHealBonus: 4 * r.siphon,
    moveMult: 1 + 0.06 * r.speed,
    dashCdMult: Math.max(0.5, 1 - 0.10 * r.dash),
    activeAllies,
    allyRanks,
    synergy,
  };
}

export function getNodeState(profile, node) {
  const id = typeof node === 'number' ? node : node.id;
  const cleared = !!(profile && profile.clearedNodes && profile.clearedNodes[String(id)]);
  if (cleared) return 'cleared';
  if (!node.playable) return 'locked';
  const unlocked = (profile && profile.highestUnlockedNode) || 1;
  if (id < unlocked) return 'open';
  if (id === unlocked) return 'current';
  return 'locked';
}

/** Combat starts only from an unlocked or cleared playable node. */
export function canPlayNode(profile, node) {
  if (!profile || !node || !node.playable) return false;
  const unlocked = profile.highestUnlockedNode || 1;
  const cleared = !!(profile.clearedNodes && profile.clearedNodes[String(node.id)]);
  return cleared || node.id <= unlocked;
}

/**
 * Apply one finished stage to the profile (no I/O here — the caller saves).
 * Victory: stars (1..3), NS (kill + first clear + replay + bounty).
 * Defeat: partial NS from kills/steals/wave clears so no run is wasted.
 */
export function resolveStageResult(profile, node, won, stats) {
  const key = String(node.id);
  const prev = profile.clearedNodes[key] || null;
  const hpPct = Math.max(0, Math.min(1, Number(stats.hpPct) || 0));
  const steals = Math.max(0, stats.steals || 0);
  const bountyDone = won && !!(stats.bounty && stats.bounty.done);

  let stars = 0;
  if (won) {
    stars = 1;
    if (bountyDone || hpPct >= 0.5) stars += 1;
    if ((bountyDone && hpPct >= 0.65) || steals >= 2) stars += 1;
    stars = Math.max(1, Math.min(3, stars));
  }

  const killNs = Math.max(0, Math.round(stats.nsEarned || 0));
  const firstClear = won && !prev;
  const firstBonus = firstClear ? node.rewards.first : 0;
  const replayBonus = won && !firstClear ? Math.round(node.rewards.replay * (1 + 0.25 * (stars - 1))) : 0;
  const bountyBonus = bountyDone && !(prev && prev.bountyDone) ? node.bounty.ns : 0;
  const totalNs = killNs + firstBonus + replayBonus + bountyBonus;

  if (!profile.stats) profile.stats = { totalKills: 0, totalSteals: 0, totalRuns: 0, totalBounties: 0 };
  profile.nornShards = (profile.nornShards || 0) + totalNs;

  if (won) {
    const entry = prev ? { ...prev } : { stars: 0, bestScore: 0, bestTime: 0, clears: 0, bountyDone: false };
    entry.stars = Math.max(entry.stars || 0, stars);
    entry.bestScore = Math.max(entry.bestScore || 0, stats.score || 0);
    const t = Number(stats.time) || 0;
    entry.bestTime = !entry.clears || !entry.bestTime ? t : Math.min(entry.bestTime, t);
    entry.clears = (entry.clears || 0) + 1;
    entry.bountyDone = !!entry.bountyDone || bountyDone;
    profile.clearedNodes[key] = entry;
    profile.highestUnlockedNode = Math.max(
      profile.highestUnlockedNode || 1,
      Math.min(MAX_PLAYABLE_NODE, node.id + 1),
    );
  }

  profile.stats.totalRuns = (profile.stats.totalRuns || 0) + 1;
  profile.stats.totalKills = (profile.stats.totalKills || 0) + Math.max(0, stats.kills || 0);
  profile.stats.totalSteals = (profile.stats.totalSteals || 0) + steals;
  if (bountyBonus > 0) profile.stats.totalBounties = (profile.stats.totalBounties || 0) + 1;
  profile.lastPlayed = Date.now();

  return {
    won, stars, bestStars: profile.clearedNodes[key] ? profile.clearedNodes[key].stars : 0,
    killNs, firstBonus, replayBonus, bountyBonus, totalNs,
    bountyDone, firstClear,
    unlockedNext: won && node.id < MAX_PLAYABLE_NODE ? node.id + 1 : null,
  };
}
