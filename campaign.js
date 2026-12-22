/* ==========================================================================
   DOOM'S CAMPAIGN — 36-node saga map, chapters, bounties and Stage data.
   The ENTIRE map is driven by CAMPAIGN_NODES. Making nodes 7..36 playable
   later only needs a `playable: true` flag plus biome/waves/boss data.
   ========================================================================== */

import { ALLY_DEFS, ALLY_ORDER, SYNERGY } from './allies.js';

export const TOTAL_NODES = 36;
export const MAX_PLAYABLE_NODE = 12;
export const NODES_PER_CHAPTER = 6;

export const CHAPTERS = [
  { id: 1, title: 'THE HOMEFRONT SAGA', subtitle: 'MIDTOWN → WESTVIEW', teaser: 'Six fully playable arenas, each with its own biome, wave script and boss.', playable: true, accent: '#00e676', landmark: 'home' },
  { id: 2, title: 'KAMAR-TAJ & AVENGERS TOWER', subtitle: 'MYSTIC ARTS // STARK TECH', teaser: 'Sling-ring trials and Stark tower defense.', playable: true, accent: '#ffd600', landmark: 'tower' },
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
  /* ---------------------- CHAPTER 2: KAMAR-TAJ & AVENGERS TOWER ---------------------- */
  {
    id: 7, chapter: 2, playable: true,
    name: 'KAMAR-TAJ COURTYARD', short: 'KAMAR-TAJ', biome: 'kamartaj',
    lore: 'Muted dark sandstone slabs and weathered brass grates under a warm amber outer wash. Baron Mordo vaults across the courtyard while Spider-Man flanks.',
    threats: ['VAULT-LUNGES', 'BINDING RINGS', 'FLANK HOPS'],
    modifier: { id: 'mystic', name: 'MYSTIC GROUND', desc: 'A Siphon Conduit amplifies range and lock speed inside its gold rune ring.' },
    tiles: [{ type: 'conduit', fx: 0.50, fy: 0.56 }],
    bounty: { kind: 'steal', target: 2, ns: 26, label: 'STEAL 2 POWERS' },
    boss: { type: 'mordo', name: 'TRIBUNAL MORDO' },
    waves: [
      { queue: ['mordo', 'spider', 'spider'], label: 'KAMAR-TAJ SCOUTS' },
      { queue: ['mordo', 'strange', 'spider', 'spider', 'mordo'], label: 'VAULT-LUNGE FORMATION', interval: 0.72 },
      { queue: ['spider', 'strange'], boss: true, label: 'THE TRIBUNAL STRIKES' },
    ],
    rewards: { first: 120, replay: 34 },
  },
  {
    id: 8, chapter: 2, playable: true,
    name: 'MIRROR LIBRARY', short: 'MIRROR', biome: 'mirror',
    lore: 'Deep indigo-slate stone with faint translucent glass-fold fractures around the border. Wong, Dr. Strange and Mordo pour crossfire between the shelves.',
    threats: ['MANDALA WHIPS', 'SANCTUARY WARDS', 'SLING-RING PORTALS', 'BINDING RINGS'],
    modifier: { id: 'tactical', name: 'ARCANE FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'surge', fx: 0.30, fy: 0.62 }, { type: 'cursed', fx: 0.70, fy: 0.66 }],
    bounty: { kind: 'noLowHp', target: 8, ns: 28, label: 'DEFEAT 8 ENEMIES WITHOUT DROPPING BELOW 50% HP' },
    boss: { type: 'wong', name: "WONG'S ADEPT GUARD" },
    waves: [
      { queue: ['wong', 'strange', 'mordo'], label: 'LIBRARY SENTINELS' },
      { queue: ['wong', 'mordo', 'strange', 'wong', 'spider'], label: 'MIRROR CROSSFIRE', interval: 0.7 },
      { queue: ['strange', 'mordo'], boss: true, label: 'THE ADEPT GUARD' },
    ],
    rewards: { first: 130, replay: 36 },
  },
  {
    id: 9, chapter: 2, playable: true,
    name: 'INNER SANCTUM VAULT', short: 'VAULT', biome: 'vault',
    lore: 'Dark obsidian-bronze floor around a muted jade mandala mosaic. Heavy mystic gauntlets wait in the alcove border shadows, and Master Wong guards the vault.',
    threats: ['TWIN SANCTUARY WARDS', 'TRIPLE MANDALA WHIPS', 'MYSTIC CROSSFIRE'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Siphon Conduit and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'conduit', fx: 0.34, fy: 0.60 }, { type: 'cursed', fx: 0.70, fy: 0.64 }],
    bounty: { kind: 'stealMystic', target: 1, ns: 32, label: "STEAL MASTER WONG'S OR A MYSTIC'S POWER" },
    boss: { type: 'wong', name: 'MASTER WONG' },
    waves: [
      { queue: ['wong', 'strange', 'mordo'], label: 'VAULT WARDENS' },
      { queue: ['wong', 'wong', 'mordo', 'strange', 'mordo'], label: 'HEAVY MYSTIC GAUNTLET', interval: 0.68 },
      { queue: ['strange', 'mordo'], boss: true, label: 'MASTER WONG' },
    ],
    rewards: { first: 140, replay: 39 },
  },
  {
    id: 10, chapter: 2, playable: true,
    name: 'AVENGERS LOBBY ATRIUM', short: 'ATRIUM', biome: 'lobby',
    lore: 'Dark charcoal marble grid with brushed titanium seams and dim pale-cyan perimeter strips. Captain America tactical units hold the lobby with Spider-Man and Reed flankers.',
    threats: ['VIBRANIUM RICOCHETS', 'SHIELD BRACE', 'ELASTIC GUARD'],
    modifier: { id: 'surge', name: 'REACTOR SURGE', desc: 'A Power Surge tile boosts fire rate while Doom stands inside.' },
    tiles: [{ type: 'surge', fx: 0.50, fy: 0.58 }],
    bounty: { kind: 'kills12', target: 12, ns: 30, label: 'WIN WHILE DEFEATING 12+ ENEMIES' },
    boss: { type: 'cap', name: 'STRIKE LEADER ROGERS' },
    waves: [
      { queue: ['cap', 'spider', 'reed'], label: 'LOBBY SECURITY' },
      { queue: ['cap', 'cap', 'spider', 'reed', 'ironman'], label: 'AVENGERS RESPONSE', interval: 0.68 },
      { queue: ['spider', 'reed'], boss: true, label: 'STRIKE LEADER ROGERS' },
    ],
    rewards: { first: 150, replay: 42 },
  },
  {
    id: 11, chapter: 2, playable: true,
    name: 'STARK WORKSHOP DECK', short: 'WORKSHOP', biome: 'starkdeck',
    lore: 'Graphite steel plating with muted slate blueprint lines and yellow-black caution bays in the corners. Iron Man and Captain America lay down heavy crossfire.',
    threats: ['REPULSOR BOLTS', 'MICRO-MISSILES', 'UNIBEAM LASER', 'VIBRANIUM RICOCHET'],
    modifier: { id: 'tactical', name: 'TACTICAL FLOOR', desc: 'Power Surge and Cursed tiles are live in this arena.' },
    tiles: [{ type: 'surge', fx: 0.32, fy: 0.64 }, { type: 'cursed', fx: 0.68, fy: 0.60 }],
    bounty: { kind: 'bossHp', threshold: 0.55, ns: 34, label: 'DEFEAT THE BOSS ABOVE 55% HP' },
    boss: { type: 'ironman', name: 'IRON VANGUARD' },
    waves: [
      { queue: ['ironman', 'cap'], label: 'WORKSHOP DEFENSE' },
      { queue: ['ironman', 'cap', 'ironman', 'spider', 'cap'], label: 'STARK CROSSFIRE', interval: 0.66 },
      { queue: ['cap'], boss: true, label: 'IRON VANGUARD' },
    ],
    rewards: { first: 160, replay: 45 },
  },
  {
    id: 12, chapter: 2, playable: true,
    name: 'AVENGERS TOWER ROOFTOP', short: 'ROOFTOP', biome: 'rooftop',
    lore: 'Midnight helipad concrete with a muted low-contrast "A" circle at the centre and red aircraft-beacon dots around the rim. Iron Man triggers the Stark Protocol Apex in the Chapter 2 finale.',
    threats: ['OVERDRIVE PROTOCOL', 'TWIN UNIBEAM', 'CONCENTRIC MISSILE SALVO', 'REPULSOR BARRAGE'],
    modifier: { id: 'tactical', name: 'ROOFTOP GRID', desc: 'Siphon Conduit and Power Surge tiles are live in this arena.' },
    tiles: [{ type: 'conduit', fx: 0.30, fy: 0.62 }, { type: 'surge', fx: 0.70, fy: 0.62 }],
    bounty: { kind: 'clearWithStolen', target: 2, ns: 40, label: 'CLEAR ROOFTOP WITH 2+ STOLEN POWERS USED' },
    boss: { type: 'ironman', name: 'IRON MAN \u2014 STARK PROTOCOL APEX' },
    waves: [
      { queue: ['ironman', 'cap', 'spider'], label: 'ROOFTOP DEFENSES' },
      { queue: ['ironman', 'cap', 'ironman', 'wong', 'cap'], label: 'STARK PROTOCOL ESCALATION', interval: 0.64 },
      { queue: ['cap', 'ironman'], boss: true, label: 'STARK PROTOCOL APEX' },
    ],
    rewards: { first: 170, replay: 48 },
  },
];

/** Build all 36 nodes: 6 playable + 30 locked saga previews. */
export const CAMPAIGN_NODES = (() => {
  const nodes = [];
  for (const n of PLAYABLE_NODES) nodes.push(n);
  // Nodes 7-12 are now playable; the remaining 24 preview locations map to 13..36.
  const previews = PREVIEW_LOCATIONS.slice(6);
  for (let i = 0; i < previews.length; i++) {
    const id = MAX_PLAYABLE_NODE + 1 + i;
    const chapter = Math.min(CHAPTERS.length, Math.ceil(id / NODES_PER_CHAPTER));
    const loc = previews[i];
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
  firstClear: (id) => 50 + id * 10,          // 60..170 (nodes 1..12)
  replayRate: 0.28,                          // replays pay ~28% of first-clear (anti-farm)
  replay: (id) => Math.round((50 + id * 10) * 0.28), // 17..48 (x1.0 / x1.25 / x1.5 by stars)
  replayMax: (id) => Math.round((50 + id * 10) * 0.28 * 1.5),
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
    max: 8, baseMax: 6, costs: [40, 60, 85, 115, 150, 200, 260, 330],
    blurb: '+10% Max HP per rank. Tier II extends the cap from 6 to 8 ranks.',
    preview: (lvl) => `${Math.round(100 * (1 + 0.10 * lvl))} → ${Math.round(100 * (1 + 0.10 * (lvl + 1)))} HP`,
  },
  {
    id: 'damage', storeKey: 'damageRank', name: 'GAUNTLET CAPACITORS', tag: 'DAMAGE', accent: '#00e676',
    max: 8, baseMax: 6, costs: [45, 65, 90, 120, 160, 210, 270, 340],
    blurb: '+12% Bolt Damage per rank. Bolts thicken every 2 ranks; Rank 3+ adds Twin Spread. Tier II extends the cap from 6 to 8 ranks.',
    preview: (lvl) => `${Math.round(100 * (1 + 0.12 * lvl))} → ${Math.round(100 * (1 + 0.12 * (lvl + 1)))}% BOLT DMG${lvl + 1 === 3 ? ' + TWIN SPREAD' : ''}`,
  },
  {
    id: 'siphon', storeKey: 'siphonRank', name: 'SIPHON COIL', tag: 'SIPHON', accent: '#ffd600',
    max: 7, baseMax: 5, costs: [50, 75, 105, 140, 185, 240, 310],
    blurb: '+15% Siphon speed, +12% range and +4 HP heal on steal per rank. Tier II extends the cap from 5 to 7 ranks.',
    preview: (lvl) => `${(0.35 / (1 + 0.15 * lvl)).toFixed(2)}s → ${(0.35 / (1 + 0.15 * (lvl + 1))).toFixed(2)}s LOCK · RANGE ${(1 + 0.12 * lvl).toFixed(2)}x → ${(1 + 0.12 * (lvl + 1)).toFixed(2)}x · HEAL +${20 + 4 * lvl} → +${20 + 4 * (lvl + 1)} HP`,
  },
  {
    id: 'speed', storeKey: 'speedRank', name: 'CHRONO BOOTS', tag: 'MOBILITY', accent: '#00e5ff',
    max: 5, baseMax: 4, costs: [40, 65, 95, 130, 175],
    blurb: '+6% Movement Speed per rank. Tier II extends the cap from 4 to 5 ranks.',
    preview: (lvl) => `${Math.round(285 * (1 + 0.06 * lvl))} → ${Math.round(285 * (1 + 0.06 * (lvl + 1)))} MOVE SPEED`,
  },
  {
    id: 'dash', storeKey: 'dashRank', name: 'TIME-PLATFORM RELIC', tag: 'DASH', accent: '#b9f6ca',
    max: 5, baseMax: 4, costs: [45, 70, 100, 140, 185],
    blurb: '-10% Dash Cooldown per rank. Tier II extends the cap from 4 to 5 ranks.',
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

  const tier2Unlocked = armoryTier2Unlocked(profile);
  for (const item of ARMORY_ITEMS) {
    const level = upgrades[item.storeKey] || 0;
    const effMax = tier2Unlocked ? item.max : Math.min(item.max, item.baseMax);
    const tier2Locked = !tier2Unlocked && level >= item.baseMax;
    const maxed = level >= effMax;
    const cost = (maxed || tier2Locked) ? null : item.costs[level];
    offers.push({
      kind: 'stat', id: item.id, storeKey: item.storeKey, name: item.name, tag: item.tag, accent: item.accent,
      blurb: item.blurb, level, max: effMax, fullMax: item.max, cost, tier2Locked,
      tier2: !!item.baseMax && level >= item.baseMax,
      preview: tier2Locked ? 'CLEAR NODE 6 TO UNLOCK TIER II' : (maxed ? 'RANK MAXED' : item.preview(level)),
      action: level === 0 ? 'BUY' : 'UPGRADE',
      canAfford: cost !== null && !tier2Locked && shards >= cost,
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

/** Armory Tier II unlocks permanently once Node 6 is cleared. */
export function armoryTier2Unlocked(profile) {
  return !!(profile && profile.clearedNodes && profile.clearedNodes['6']);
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
    hp: Math.min(8, u.hpRank || 0),
    damage: Math.min(8, u.damageRank || 0),
    siphon: Math.min(7, u.siphonRank || 0),
    speed: Math.min(5, u.speedRank || 0),
    dash: Math.min(5, u.dashRank || 0),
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
    clearedNodes: (profile && profile.clearedNodes) || {},
    tier2Unlocked: armoryTier2Unlocked(profile),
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
/** Explicit 1-3 star rules, shared by the result panel and the save logic. */
export function starRules(stats, bountyDone) {
  const hpPct = Math.max(0, Math.min(1, Number(stats.hpPct) || 0));
  const steals = Math.max(0, stats.steals || 0);
  const uniqueSteals = Math.max(0, stats.uniqueSteals != null ? stats.uniqueSteals : steals);
  const star2 = !!(bountyDone || hpPct >= 0.5);
  const star3 = !!(bountyDone && (hpPct >= 0.65 || uniqueSteals >= 2));
  return {
    stars: 1 + (star2 ? 1 : 0) + (star3 ? 1 : 0),
    lines: [
      { stars: 1, text: 'STAGE CLEARED', earned: true },
      { stars: 2, text: 'BOUNTY COMPLETED OR FINISH \u2265 50% HP', earned: star2 },
      { stars: 3, text: 'BOUNTY COMPLETED AND (FINISH \u2265 65% HP OR 2+ UNIQUE POWERS STOLEN)', earned: star3 },
    ],
  };
}

export function resolveStageResult(profile, node, won, stats) {
  const key = String(node.id);
  const prev = profile.clearedNodes[key] || null;
  const prevStars = prev ? (prev.stars || 0) : 0;
  const hpPct = Math.max(0, Math.min(1, Number(stats.hpPct) || 0));
  const steals = Math.max(0, stats.steals || 0);
  const uniqueSteals = Math.max(0, stats.uniqueSteals != null ? stats.uniqueSteals : steals);
  const bountyDone = won && !!(stats.bounty && stats.bounty.done);
  const rules = starRules({ ...stats, hpPct, steals, uniqueSteals }, bountyDone);
  const stars = won ? Math.max(1, Math.min(3, rules.stars)) : 0;
  // Higher stars multiply the replay payout (x1.0 / x1.25 / x1.5).
  const starMult = 1 + 0.25 * Math.max(0, stars - 1);

  const killNs = Math.max(0, Math.round(stats.nsEarned || 0));
  const firstClear = won && !prev;
  const firstPool = (node.rewards && node.rewards.first) || NS_RULES.first(node.id);
  const firstBonus = firstClear ? firstPool : 0;
  // Replays pay ~28% of the first-clear pool, scaled by stars, and NEVER
  // repeat the first-clear bonus or an already-claimed bounty.
  const replayBase = won && !firstClear ? Math.round(NS_RULES.replay(node.id) * starMult) : 0;
  const replayBonus = replayBase;
  const bountyBonus = bountyDone && !(prev && prev.bountyDone) ? node.bounty.ns : 0;
  const totalNs = killNs + firstBonus + replayBonus + bountyBonus;

  if (!profile.stats) profile.stats = { totalKills: 0, totalSteals: 0, totalRuns: 0, totalBounties: 0 };
  profile.nornShards = (profile.nornShards || 0) + totalNs;

  if (won) {
    const entry = prev ? { ...prev } : { stars: 0, bestScore: 0, bestTime: 0, clears: 0, bountyDone: false };
    entry.stars = Math.max(prevStars, stars);
    entry.bestScore = Math.max(entry.bestScore || 0, Math.round((stats.score || 0) * starMult));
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
    killNs, firstBonus, replayBonus, replayBase, bountyBonus, totalNs,
    starMult, starBreakdown: rules.lines, starsGained: won ? Math.max(0, stars - prevStars) : 0,
    bountyDone, firstClear, uniqueSteals,
    unlockedNext: won && node.id < MAX_PLAYABLE_NODE ? node.id + 1 : null,
    chapter2Conquered: won && node.id === 12,
  };
}
