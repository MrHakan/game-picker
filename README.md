# Steam Backlog Picker

My personal "what do I play tonight?" web app: a game-show wheel that picks from my Steam library of 980 games, filtered by time, mood and rating, and learns from what I actually play.

[![Live demo](https://img.shields.io/badge/live%20demo-mrhakan.github.io%2Fgame--picker-ffc247?style=for-the-badge&logo=githubpages&logoColor=black)](https://mrhakan.github.io/game-picker/)
![JavaScript](https://img.shields.io/badge/javascript-vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-offline%20ready-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)

![Steam Backlog Picker screenshot](docs/screenshot.webp)

The game list is a built-in snapshot of my own Steam library (SteamDB playtime, ratings
and prices, plus Steam genres and user tags), so the app is tailored to that library. It
has no backend and no Steam login; all progress stays in your browser.

## Features

**Picking**

- A marquee wheel with 12 to 300 games or every match. With 24 games or fewer, each slice shows the game's cover art; the bulbs chase while it spins and flash when it lands
- Flick the wheel sideways (or drag it with the mouse) to spin it in that direction; on phones it vibrates with each slice and on the win
- **Tonight**: time to play (30 min to all night), mood (chill, story, exploration, strategy, souls pain, sweaty, brain off, sandbox, with friends) with a live count per mood, playtime so far and minimum SteamDB rating
- **Fine-tune**: risk level, special modes (Backlog Archaeology, Hidden Gem, Finish What You Started), energy, device, tier, presets, recent-pick protection, "Not today" cooldown, wheel modifiers and five wheel themes (Marquee, Steam, Bonfire, Casino, Retro arcade)
- **Pick 3** draft with a final spin, a pinned-only wheel and an optional 30-minute **No reroll** commitment
- **Co-op list**: every co-op game in the library whatever its tier or playtime, filtered by online or couch (shared/split screen) co-op, with its own co-op wheel
- Moods, session length, multiplayer and controller support come from each game's Steam genres and user tags

**Learning and tracking**

- Feedback after playing (Playing it, Loved it, Skip, Not today) and a status per game (unplayed, tried, playing, finished, dropped)
- Smart weighting that adjusts future odds, with a score breakdown ("Why this?")
- **Game Jail** for games dodged five times, spin history and backlog progress
- Play-session timer with weekly recap

**Command Center**

- Daily challenge, bingo card, graveyard (with a redemption wheel), collections, taste profile and a dashboard with library facts (share played, never-launched pile and what it is made of, most played)
- Arcade modes such as Gacha Reveal, Blind Pick, Mystery Mode and a Boss Fight bracket
- Launch the pick in Steam, open its store page, or share it as a PNG

**Data and offline**

- Everything is stored in `localStorage`
- Export/import your profile as JSON, or move it to another device with a sync link (the data is in the URL fragment, never sent to a server)
- Installable PWA with a service worker, so it works offline after the first visit. Long-press the home-screen icon for shortcuts to Spin, the Daily challenge and the Dashboard
- Keyboard: <kbd>Space</kbd> spins, <kbd>R</kbd> reshuffles, <kbd>F</kbd> favorites the pick, <kbd>Esc</kbd> closes dialogs

## Run locally

No build step. Serve the folder with any static file server, for example:

```bash
git clone https://github.com/MrHakan/game-picker.git
cd game-picker
python3 -m http.server 8000
```

Then open <http://localhost:8000>. A local server is needed for the fonts and the service worker.

## Updating the library

### Automatically, every week

`.github/workflows/refresh-library.yml` runs every Monday (and on demand from the Actions
tab). It reads your owned games and playtime from the Steam Web API, rebuilds
`library.js`, commits it if anything changed and redeploys the site. To turn it on:

1. Get a Steam Web API key at <https://steamcommunity.com/dev/apikey>.
2. Add it as a repository secret named `STEAM_API_KEY` (Settings → Secrets and variables → Actions).
3. Make sure your Steam profile's **Game details** are public.

Without the secret the workflow does nothing. Games already in the library keep their
rating and price; new games get a rating from their review counts (SteamDB's formula, via
SteamSpy) and their current price from the Turkish store (`--country` changes this). You can
run the same refresh locally:

```bash
STEAM_API_KEY=your-key python3 tools/update_library.py --steam-api --fetch
```

### From a SteamDB page

1. Open `https://steamdb.info/calculator/<SteamID64>/?all_games` and wait for the games table to load.
2. Save the page as a single file (`.mht`) or as HTML.
3. Run:

   ```bash
   python3 tools/update_library.py path/to/page.mht --fetch
   ```

The script rewrites `library.js`. It takes playtime, rating, price and cover-art paths from
the saved page, keeps the tiers and taste flags already in `library.js`, moves games past 10
hours to "Played enough", and gives new games a tier from the same rules. `--fetch` adds Steam
genres, user tags, co-op and controller support for games missing from
`tools/steam-meta.json`, using the public Steam store API and SteamSpy (about 2 seconds per
new game). Without `--fetch` the script works offline from the cache.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page layout and controls |
| `styles.css` | All styling, including the five themes |
| `app.js` | Wheel, filters, tonight modes, draft, jail, learning and history |
| `meta-features.js` | Command Center: sessions, challenges, collections, dashboard, sync, PWA registration |
| `library.js` | Generated library snapshot: profile, totals and one entry per game |
| `tools/update_library.py` | Rebuilds `library.js` from a saved SteamDB calculator page or the Steam Web API |
| `tools/steam-meta.json` | Cached Steam genres, tags and categories per app ID |
| `sw.js`, `manifest.webmanifest`, `icon.svg`, `icons/` | Offline cache, install metadata, app icons and home-screen shortcuts |
| `fonts/` | Self-hosted Big Shoulders Display, Instrument Sans and Martian Mono (SIL Open Font License) |

## Deployment

`.github/workflows/pages.yml` checks the JavaScript syntax, that `library.js` holds valid
games, that every element the scripts use exists in `index.html` and that every file the
service worker caches exists, then deploys the folder to GitHub Pages on every push to `main`
and when the weekly library refresh commits new data.
