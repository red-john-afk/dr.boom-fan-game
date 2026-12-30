# Doom's Campaign — War-Table Roguelite but its more like dr.doom... he's coming. feel the aura yet.

A top-down comic-book campaign roguelite. Play as Dr. Doom across a 36-node Latverian war map, clear multi-wave hero arenas, steal powers with the Siphon beam, buy permanent upgrades in Castle Doom's Armory, and deploy allies against bosses with a Phase 2 second wind.

Built with plain HTML5 Canvas, native ES modules, and Google Fonts. There is no framework, no build step, and no bundler.

## Run locally

Serve the repository root with any static file server:

```bash
python3 -m http.server 3000
```

Then open `http://localhost:3000/`.

## Flow

1. **Entry screen:** type a username and press `ENTER LATVERIA` (or `Enter`), or click a saved username chip. Profiles save locally in this browser under `doom_sovereign_profiles_v1`.
2. **War-Table Hub:** always opens on the `CAMPAIGN MAP` tab. `DOOM'S ARMORY` is the second tab.
3. **Campaign Map:** a winding 36-node snake path. Nodes 1–6 are playable; nodes 7–36 are locked chapter previews. Click any node for its briefing card, then press `PLAY STAGE`.
4. **Combat:** clear every wave and the boss to unlock the next node. Defeat still pays the Norn Shards (NS) earned from kills, steals, and wave clears.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / Arrow keys | Move |
| Mouse | Aim |
| Hold Left Click | Fire emerald bolts |
| `Space` | Dash (brief invulnerability) |
| `C` | Toggle Siphon beam |
| Left Click while siphoning | Cancel Siphon and fire at once |
| `Q` / Right Click | Use stolen ultimate |
| `1` `2` `3` | Pick a level-up card |
| `M` | Mute / unmute |
| `Enter` / `R` on result screen | Next stage (if unlocked), or retry |
| `Escape` on result screen | Return to the War-Table map |
| `Escape` with a briefing open | Close the briefing |

## Norn Shards (NS)

- **Earn:** +1 per kill, +5 per boss kill, +2 per stolen power, +1 per wave clear.
- **First clear bonus:** `50 + node * 10` (60, 70, 80, 90, 100, 110 for nodes 1–6).
- **Replay bonus:** `10 + node * 2` (12, 14, 16, 18, 20, 22), multiplied by 1.0 / 1.25 / 1.5 for 1 / 2 / 3 stars.
- **Stage bounty:** paid once per node, +15 to +30 NS.
- **Stars:** 1 for a clear; +1 for bounty or 50%+ HP; +1 for bounty with 65%+ HP, or 2+ steals.
- **Armory:** fixed prices, no random rolls — Titanium Plating, Gauntlet Capacitors, Siphon Coil, Chrono Boots, Time-Platform Relic, Doombot MK-I, and Coven Witch. Owning and deploying both allies grants the Latverian Duo synergy (+15% ally fire rate, +10% siphon range).

## Deploy on Vercel from GitHub

1. Import this repository in Vercel.
2. Set **Framework Preset** to **Other**.
3. Leave the **Build Command** empty.
4. Leave the **Output Directory** at `./` (the repository root).
5. Deploy. Vercel serves `index.html` and the static files directly.

No `package.json`, build tool, or environment variable is needed.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Entry screen, War-Table hub, map, armory, HUD, overlays, Google Fonts, module entry |
| `style.css` | Comic noir layout, hub and map, armory, HUD, cards, overlays, responsive rules |
| `main.js` | Boot, input, screen flow, map and armory rendering, HUD updates, game loop |
| `renderer.js` | Baked biome floors, decals, world drawing, tiles, zones, pickups, projectiles, reticle |
| `characters.js` | Procedural vector art for Dr. Doom and the five heroes |
| `combat.js` | Simulation, hero AI and boss Phase 2, waves, upgrades, Siphon, stolen powers, bounties |
| `vfx.js` | Particles, rings, afterimages, pop-up words, screen effects |
| `audio.js` | Procedural Web Audio sound effects |
| `storage.js` | Per-username localStorage profiles (save, sanitize, list) |
| `campaign.js` | 36-node map data, chapters, NS rules, Armory items, loadout and stage results |
| `allies.js` | Doombot and Coven Witch definitions, AI, projectiles, synergy, drawing |
