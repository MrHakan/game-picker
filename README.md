# Game Picker

My "what do I play tonight?" site: twelve small toys that pick a game from my Steam library of almost a thousand, with scores from critics I trust (none from IGN) and how long each one takes.

[![Live](https://img.shields.io/badge/live-mrhakan.github.io%2Fgame--picker-b01f73?style=for-the-badge&logo=githubpages&logoColor=white)](https://mrhakan.github.io/game-picker/)
![JavaScript](https://img.shields.io/badge/javascript-no%20build%20step-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![PWA](https://img.shields.io/badge/PWA-works%20offline-2b59c3?style=for-the-badge&logo=pwa&logoColor=white)

![Game Picker front page](docs/screenshot.webp)

The game list is a built-in snapshot of my own library, so the site is made for that library.
There is no backend and no Steam login. Everything it learns stays in the browser.

## Choosing

Start by saying what you feel like. Type it ("short horror, never played", "something like
Hollow Knight", "critically acclaimed strategy", "a story I can finish in one evening", or Turkish: "kısa korku oyunu", "10 saatte biten bir oyun") or tap the words in the sentence. The wall of
covers follows along. Then press **Just pick one**, or make it a game:

| Toy | How it picks |
| --- | --- |
| **Knockout** | Eight games, two at a time. You decide every match |
| **The wheel** | Spin it or flick it. Slices show the covers |
| **Booster pack** | Tear it open, turn five cards, keep one. Rarity comes from the critics |
| **Keep or pass** | Swipe right to keep, left to pass, up to play it now |
| **Hourglass** | Say how many hours the game may take. Up to twelve that come close run through the neck, and the last one left wins |
| **Claw machine** | Line it up, drop it, hope it holds. Grab it off centre and it can slip |
| **Mind reader** | Up to seven questions, each chosen to split what is left in half, then a guess |
| **The drop** | Balls through pegs. The first cover to catch two wins |
| **Critics' duel** | Guess which game critics liked more. The winners become a shortlist |
| **Slot machine** | Three pulls. Hold what you like and spin the rest |
| **Mystery cover** | A handful of pixels. Take the risk or look closer |
| **The Unplayed Sea** | The library as a sea chart. Played games are land, and a ship sails to the pick |

Every toy plays with tonight's range or with another deck: critics' darlings, games started and
left, co-op, pinned, second chances, Game Jail, or a collection of your own.

## Critics

Each game page shows what individual outlets gave it: Edge, PC Gamer, Eurogamer, GameSpot, Game
Informer, The Guardian, Polygon, GamesRadar+ and others. The **Critics** page ranks the library by
any one of them.

- With three or more outlets, the score is their plain average.
- With fewer, it leans on the OpenCritic and Metacritic averages.
- IGN and user reviews are left out. (Metacritic and OpenCritic do count IGN in their own averages.)
- For a remaster or collection, the page says so when the outlets reviewed the original, and uses the new release's own averages if there are any.

About two thirds of the games have a score, and most of those have three or more outlets. For the rest
the script found no reviews, and the site says so instead of guessing.

## How long games take

HowLongToBeat does not allow its data to be collected by any automated means (see its
[robots.txt](https://howlongtobeat.com/robots.txt)), so the site links to a game's page there and
gets its numbers elsewhere:

- **Typical playtime** from SteamSpy: what the median owner has on the clock. For a short, linear game that is about its length. For an RPG or a strategy game it mostly says how soon people give up, so the site shows the number, but only "25 hours or more" and the longer settings of the Hourglass go by it. The rules are in `settled()` in `tools/update_lengths.py`.
- **Time to finish** from [IGDB](https://api-docs.igdb.com/#game-time-to-beat): the story, with extras, and everything. This is the better source and replaces the first one wherever it has a game, but it needs a free key. See below.

Lengths are used by the sentence on the front page ("that take one evening at most"), the
Hourglass, two shelves, the game page, the library list and the log.

## The rest

- **A game page** with reasons in plain words, the exact odds it had, screenshots, critics, similar games in the library, and buttons to launch it in Steam or share it as a picture
- **Learning**: "Playing it now", "Loved it", "Not for me" and "Not today" change future odds. Turn a game down five times and it goes to Game Jail
- **Log**: a game a day, playtime, sessions, recent picks, milestones and bingo
- **Offline**: installable, and works at sea. Settings has an at-sea mode that leaves out multiplayer-only games, and a button that saves every cover
- **Backup**: export to a file, or move to another device with a link that never reaches a server
- Three palettes (day, dusk, night), keyboard controls, and reduced motion respected

## Run it

No build step. Serve the folder and open <http://localhost:8000>:

```bash
git clone https://github.com/MrHakan/game-picker.git
cd game-picker
python3 -m http.server 8000
```

Tests: `node --test tests/*.mjs` and `python3 -m unittest discover tests`. The logic tests use a frozen
part of the library (`tests/fixture.js`); `tests/data.test.mjs` checks today's data and is what the daily refresh runs.

## Updating the library

### Automatically, every day

`.github/workflows/refresh-library.yml` runs every morning (and on demand from the Actions tab),
commits what changed and redeploys. It needs no key: the public Steam profile lists the games
played in the last two weeks with their total playtime, so hours stay current and a new game shows
up once it has been started. It also refreshes store prices, 40 typical playtimes a day, and looks
up tags, art and reviews for new games.

Keys make it better. Add them as repository secrets (Settings → Secrets and variables → Actions):

| Secret | What it adds | Where to get it |
| --- | --- | --- |
| `STEAM_API_KEY` | The whole library every day, including games bought but never started | <https://steamcommunity.com/dev/apikey>. The profile's **Game details** must be public |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | How long games take to finish | [Register an app](https://api-docs.igdb.com/#account-creation) with a free Twitch account |

SteamDB is not used by the workflow, because its robots.txt closes the calculator to bots.

The same refresh works locally:

```bash
python3 tools/update_library.py --public --fetch          # or: STEAM_API_KEY=... --steam-api --fetch
python3 tools/update_critics.py
python3 tools/update_lengths.py
```

`update_critics.py` only looks up games it has not seen, plus any whose last lookup failed. `--all` starts over, which takes a while
because Wikipedia limits how fast it can be read.

### From a SteamDB page

1. Open `https://steamdb.info/calculator/<SteamID64>/?all_games` and wait for the games table to load.
2. Save the page as a single file (`.mht`) or as HTML.
3. Run `python3 tools/update_library.py path/to/page.mht --fetch`, then `python3 tools/update_critics.py` and `python3 tools/update_lengths.py`.

Tiers and taste flags already in `library.js` are kept, and games past 10 hours move to "Played enough".

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Page shell and all styling |
| `js/core.js` | Library, filters, odds, reasons, decks and everything that is remembered. No DOM |
| `js/ask.js` | Turns a typed request into filters by matching Steam tags and game names |
| `js/tonight.js`, `js/home.js`, `js/press.js`, `js/views.js`, `js/sheet.js` | The sentence, front page, critics, library/log/settings, and the game page |
| `js/toys/` | One file per toy, listed in `js/toys/index.js` |
| `js/chart.js` | Draws the sea chart |
| `library.js`, `tags.js` | Generated: games and their Steam tags |
| `lengths.js` | Generated: typical playtimes, times to finish and HowLongToBeat page numbers |
| `critics.js`, `about.json` | Generated: reviews and cover art paths; descriptions and screenshots |
| `tools/` | The scripts that generate those files, and their caches |
| `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/` | Offline cache, install metadata, icons, and the Commissioner typeface |

`.github/workflows/pages.yml` runs the tests and deploys to GitHub Pages on every push to `main`.

## Sources

Outlet scores come from the review tables of English Wikipedia articles (CC BY-SA 4.0), found
through Wikidata. Averages are OpenCritic's and Metacritic's. Playtime, tags, descriptions and art
come from Steam, SteamDB and SteamSpy. Times to finish are IGDB's, and HowLongToBeat page numbers
come from Wikidata (CC0). Game art belongs to its publishers. Commissioner is
licensed under the SIL Open Font License.
