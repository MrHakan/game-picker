# Steam Backlog Picker

My personal "what do I play tonight?" web app: a spinning wheel that picks a game from my Steam library of 951 titles, filtered by time, mood and rating, and learns from what I actually play.

[![Live demo](https://img.shields.io/badge/live%20demo-mrhakan.github.io%2Fgame--picker-22c55e?style=for-the-badge&logo=githubpages&logoColor=white)](https://mrhakan.github.io/game-picker/)
![JavaScript](https://img.shields.io/badge/javascript-vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-offline%20ready-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)

![Steam Backlog Picker screenshot](docs/screenshot.webp)

The game list is a built-in snapshot of my own Steam library (SteamDB playtime and
ratings), so the app is tailored to that library. It has no backend and no Steam
login; all progress stays in your browser.

## Features

**Picking**

- Spinning wheel with 12 to 300 games or the whole filtered pool, plus a quick **Randomize**
- Filters: playtime (never played, under 2/5/10 hours, everything), minimum SteamDB rating, tier, favorites, pinned, co-op/multiplayer hints
- **Tonight setup**: available time (30 min to all night), mood (chill, sweat, story, exploration, brain off, souls pain, multiplayer), risk level, energy level and device
- Special modes: Backlog Archaeology, Hidden Gem and Finish What You Started
- **Pick 3** draft with a final spin, a pinned-only wheel and presets (Souls Night, Strategy Night, Co-op, ...)
- Recent-pick protection, a "Not today" cooldown and an optional 30-minute **No Reroll** commitment
- Wheel themes: Steam, Dark Souls bonfire, Casino and Retro Arcade, with sound and confetti

**Learning and tracking**

- Feedback buttons (Play, Loved it, Skip, Not today) and a status per game (unplayed, tried, playing, finished, dropped)
- Smart weight learning that adjusts future odds, with a score breakdown ("Why this game?")
- **Game Jail** for games dodged five times, spin history and backlog progress
- Play-session timer with weekly recap

**Command Center**

- Daily challenge, bingo card, graveyard (with a redemption wheel), collections, dashboard and taste profile
- Arcade modes such as Blind Pick and a Boss Fight bracket
- Open the picked game directly in Steam, or share the pick as a PNG

**Data and offline**

- Everything is stored in `localStorage`
- Export/import your profile as JSON, or move it to another device with a sync link (the data is in the URL fragment, never sent to a server)
- Installable PWA with a service worker, so it works offline after the first visit

## Run locally

No build step. Serve the folder with any static file server, for example:

```bash
git clone https://github.com/MrHakan/game-picker.git
cd game-picker
python3 -m http.server 8000
```

Then open <http://localhost:8000>. A local server is needed for the service worker.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page layout and controls |
| `app.js` | Wheel, filters, tonight modes, draft, jail, learning and history |
| `meta-features.js` / `.css` | Command Center: sessions, challenges, collections, sync, PWA registration |
| `data-01.js` ... `data-13.js` | Library snapshot (app ID, name, hours, rating, tier, score) |
| `stats.js` | Library totals shown in the header |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline cache and install metadata |
| `styles.css`, `mobile.css`, `mode-visuals.css` | Styling and themes |

`games-01.js` ... `games-06.js` are an older, longer version of the data set and are not loaded by the page.

## Deployment

`.github/workflows/pages.yml` checks the JavaScript syntax and that every element ID used
by `app.js` exists in `index.html`, then deploys the folder to GitHub Pages on every push to `main`.
