# Neon Drift

**A neon arena survival shooter with roguelike upgrades. Built from scratch with vanilla JavaScript and Canvas 2D: no engine, no framework, no assets.**

### ▶ [Play it in your browser](https://marcto2.github.io/neon-drift/)

![Neon Drift gameplay](docs/screenshot.png)

Survive increasingly dense waves of enemies, pick one of three upgrades after every wave, and take on a boss every fifth wave. Chain kills to build a score multiplier, and dash through danger while you're invulnerable. It plays on desktop (mouse + keyboard), with a gamepad (twin-stick), and on mobile (virtual joystick + auto-aim).

## Features

- **Seven enemy archetypes plus a boss**, each with its own behaviour: homing chasers, sine-wave weavers, tanks that split on death, ranged shooters that kite you, chargers that lock on and telegraph a dash, mine layers whose mines burst into bullet rings, and a two-phase boss with radial bullet patterns and minion summons.
- **Roguelike build crafting**: 12 upgrades (split shot, piercing rounds, orbital drones, dash shockwave and more), with stack caps and conditional offers.
- **Budget-based wave director**: each wave "buys" enemies from an unlocked pool, so difficulty ramps up smoothly and every run is different.
- **Game feel**: screen shake, hit-stop slow motion, particles, shockwave rings, spawn telegraphs, floating score text, and an additive-blended neon glow without expensive `shadowBlur`.
- **Synthesized audio**: every sound effect is generated at runtime with the Web Audio API (oscillators and filtered noise), so there are zero audio files.
- **Gamepad support**: twin-stick controls through the Gamepad API, with D-pad navigation for upgrade cards.
- **Responsive and mobile-ready**: high-DPI canvas, touch joystick, auto-aim, and safe-area-aware HUD.
- **Persistence**: high score, mute and autofire settings are saved in `localStorage`.

![Upgrade selection](docs/upgrades.png)

## Controls

| Action | Desktop | Gamepad | Mobile |
| --- | --- | --- | --- |
| Move | `WASD` / arrow keys | Left stick | Drag on the left half |
| Aim and fire | Mouse (hold to fire) or `F` for autofire | Right stick (or RT/RB) | Automatic |
| Dash | `Space` / `Shift` | A / LB | Tap the right half |
| Pick upgrade | Click, `1` `2` `3`, or arrows + `Enter` | D-pad + A | Tap |
| Pause / mute | `Esc` / `M` | Start | HUD buttons |

## Architecture

```
src/
├── main.js       bootstrap and the requestAnimationFrame loop
├── game.js       game state machine, simulation, collisions, rendering
├── enemies.js    enemy definitions, per-type AI and drawing
├── waves.js      wave director (pure, unit tested)
├── upgrades.js   upgrade pool and roll logic (pure, unit tested)
├── particles.js  particles, shockwave rings, floating text
├── input.js      unified keyboard, mouse, touch and gamepad input
├── audio.js      Web Audio sound synthesizer
├── ui.js         DOM overlay: HUD, menus, banners
└── utils.js      math and drawing helpers
```

Design notes:

- **Simulation and presentation are separated.** The canvas draws the world, while HUD and menus are accessible DOM elements that update only when their values change.
- **Game rules are pure, testable modules.** Wave composition and upgrade eligibility don't touch the DOM, so they run under `node --test`.
- **Delta-time simulation** with a clamped frame step, plus a time-scale used for hit-stop and slow-motion effects.
- **No build step.** Native ES modules are served as-is, which keeps deployment to GitHub Pages trivial.

## Run locally

```bash
git clone https://github.com/MarcTO2/neon-drift.git
cd neon-drift
npm start      # serves on http://localhost:8080
npm test       # runs the unit tests (Node 18+)
```

ES modules require HTTP, so any static server works (`python3 -m http.server` too). Opening the file directly won't.

## Deployment

Every push to `main` runs the tests and deploys to GitHub Pages through GitHub Actions (`.github/workflows/deploy.yml`).

## License

MIT
