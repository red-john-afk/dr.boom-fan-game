# Doom's Arena

A top-down comic-book arena roguelite. Play as Dr. Doom against waves of Marvel heroes, steal their powers with the Siphon beam, and survive as long as you can.

Built with plain HTML5 Canvas, native ES modules, and Google Fonts. There is no framework, no build step, and no bundler.

## Run locally

Serve the repository root with any static file server:

```bash
python3 -m http.server 3000
```

Then open `http://localhost:3000/`.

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
| `Enter` | Restart after defeat |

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
| `index.html` | Page structure, HUD, overlays, Google Fonts, module entry |
| `style.css` | Comic noir layout, HUD, cards, overlays, responsive rules |
| `main.js` | Boot, input, HUD updates, overlays, game loop |
| `renderer.js` | Floor and decals, world drawing, pickups, projectiles, reticle |
| `characters.js` | Procedural vector art for Dr. Doom and the five heroes |
| `combat.js` | Simulation, enemy AI, waves, upgrades, Siphon, stolen powers |
| `vfx.js` | Particles, rings, afterimages, pop-up words, screen effects |
| `audio.js` | Procedural Web Audio sound effects |
