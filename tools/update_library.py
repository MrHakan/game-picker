#!/usr/bin/env python3
"""Rebuild library.js from a saved SteamDB calculator page or from the Steam Web API.

From a SteamDB page:

1. Open https://steamdb.info/calculator/<your SteamID64>/?all_games and let the
   table load every game.
2. Save the page (Ctrl+S) as "Webpage, single file" (.mht) or as HTML.
3. Run:  python3 tools/update_library.py path/to/page.mht --fetch

From the Steam Web API (what the daily GitHub Action runs when it has a key):

    STEAM_API_KEY=... python3 tools/update_library.py --steam-api --fetch

From the public Steam profile (what it runs without a key):

    python3 tools/update_library.py --public --fetch

The public profile only lists the games played in the last two weeks, with their total
playtime. That is enough to keep the hours of what you are playing up to date and to
notice a new game once you start it. Everything else needs the key.

The key comes from https://steamcommunity.com/dev/apikey, and the profile's game
details must be public. Playtime and the game list come from Steam; games that
were already in library.js keep their rating and price. New games get a rating
from their review counts (SteamDB's formula, via SteamSpy) and their current
price from the store region given by --country.

What it keeps and what it changes:

* From a page: playtime, SteamDB rating, price and cover-art paths come from it.
* Tiers and taste flags you already have are carried over from the current
  library.js, so curated "must play" picks survive a refresh. A game moves to
  "played" once it reaches 10 hours.
* New games get a tier and score from the same rules the original data used.
* Genres, Steam user tags, co-op and controller support come from
  tools/steam-meta.json. --fetch fills in games that are missing from it, using
  the public Steam store API and SteamSpy (about 2 seconds per new game).
* Prices are the normal store prices, not those of a sale.
* --rotate 40 asks SteamSpy again about 40 games, the ones not looked at for longest first, so
  that typical playtimes stay fresh a few at a time. Ratings taken from SteamDB are left alone:
  other sources count reviews differently.
* SteamDB is only ever read from a page you saved yourself: its robots.txt closes the
  calculator to bots.
* tags.js holds up to 15 Steam tags per game for typed requests. It is rebuilt on
  every run; --tags rebuilds only that file, offline.
"""
import argparse
import email
import email.policy
import html
import http.client
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'steam-meta.json')
OUT = os.path.join(ROOT, 'library.js')
TAGS_OUT = os.path.join(ROOT, 'tags.js')
CDN = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'

# Steam user tags that map to the picker's moods. Only a game's strongest tags count.
MOOD_TAGS = {
    'souls': {'Souls-like'},
    'strategy': {'Strategy', 'Grand Strategy', 'RTS', '4X', 'Turn-Based Strategy', 'Real Time Tactics',
                 'Turn-Based Tactics', 'Wargame', 'Tower Defense', 'City Builder', 'Colony Sim',
                 'Card Battler', 'Real-Time with Pause', 'Political Sim'},
    'medieval': {'Medieval'},
    'sandbox': {'Sandbox', 'Building', 'Crafting', 'Open World Survival Craft', 'Base Building', 'Automation',
                'Voxel'},
    'story': {'Story Rich', 'Narrative', 'Choices Matter', 'Visual Novel', 'Interactive Fiction',
              'Walking Simulator', 'Multiple Endings', 'Detective', 'Lore-Rich', 'Cinematic'},
    'chill': {'Relaxing', 'Cozy', 'Wholesome', 'Farming Sim', 'Life Sim', 'Cute', 'Family Friendly',
              'Driving', 'Fishing', 'Building', 'Cleaning'},
    'sweat': {'Competitive', 'PvP', 'eSports', 'Battle Royale', 'Fighting', 'Hero Shooter', 'Arena Shooter',
              'Precision Platformer', 'Bullet Hell', 'Extraction Shooter'},
    'brainoff': {'Roguelite', 'Action Roguelike', 'Bullet Heaven', 'Arcade', 'Clicker', 'Idler',
                 "Hack and Slash", "Beat 'em up", 'Twin Stick Shooter', 'Rhythm', 'Boomer Shooter', 'Casual',
                 'Party Game'},
    'explore': {'Exploration', 'Open World', 'Metroidvania', 'Space Sim', 'Underwater'},
}
MULTI_TAGS = {'Multiplayer', 'Online Co-Op', 'Co-op', 'Massively Multiplayer', 'PvP', 'Local Multiplayer',
              'Local Co-Op', 'Co-op Campaign', '4 Player Local', 'MMORPG'}
LONG_TAGS = {'RPG', 'Open World', 'Grand Strategy', '4X', 'JRPG', 'CRPG', 'Colony Sim', 'City Builder', 'MMORPG',
             'Massively Multiplayer', 'Automation', 'Open World Survival Craft', 'Action RPG', 'Party-Based RPG',
             'Story Rich', 'Survival', 'Sandbox'}
QUICK_TAGS = {'Roguelite', 'Roguelike', 'Action Roguelike', 'Arcade', 'Casual', 'Short', 'Puzzle', 'Rhythm',
              'Bullet Heaven', 'Card Game', 'Party Game', 'Battle Royale', 'Fighting', 'Clicker',
              'Precision Platformer', 'Score Attack', 'Hero Shooter', 'Arena Shooter', 'Deckbuilding',
              'Extraction Shooter', 'Idler'}
# Tags too broad to say anything on a game card.
GENERIC_TAGS = {'Indie', 'Singleplayer', 'Action', 'Adventure', 'Casual', 'Free to Play', 'Early Access',
                'Great Soundtrack', 'Multiplayer', 'Atmospheric', '2D', '3D', 'Colorful', 'Simulation', 'Funny',
                'Classic', 'Fantasy', 'Sci-fi', 'Realistic', 'Stylized', 'Cartoony', 'Cute', 'Beautiful',
                'Masterpiece', 'Addictive', 'Replay Value', 'Controller', 'Moddable', 'Family Friendly',
                'Difficult', 'Retro', 'Nostalgia', 'Female Protagonist', 'Third Person', 'First-Person',
                'Old School', 'Score Attack', 'Physics', 'Character Customization', 'Violent', 'Gore', 'Mature',
                'Sexual Content', 'Nudity', 'Dark', 'Comedy', 'Psychological', 'Pixel Graphics', 'Hand-drawn',
                'Cinematic', 'Short', 'Immersive', 'Dark Humor', 'Memes', 'Epic', 'Emotional', 'Minimalist',
                'Remake', 'Remaster', 'Sequel', 'Steam Machine', 'Software', 'Utilities'}
# Tags left out of tags.js: they describe software or age ratings, not how a game plays.
HIDDEN_TAGS = {'Utilities', 'Software', 'Design & Illustration', 'Animation & Modeling', 'Video Production',
               'Software Training', 'Audio Production', 'Web Publishing', 'Photo Editing', 'Game Development',
               'Benchmark', 'Kickstarter', 'GameMaker', 'RPGMaker', 'Nudity', 'Sexual Content', 'Hentai', 'Mature'}
SOFTWARE_GENRES = {'Utilities', 'Design & Illustration', 'Animation & Modeling', 'Video Production',
                   'Software Training', 'Game Development', 'Audio Production', 'Web Publishing',
                   'Photo Editing', 'Education', 'Accounting'}
NOT_A_GAME = re.compile(r'test server|public testing|unstable|playtest|dedicated server|\bsdk\b|benchmark|'
                        r'vrmark|3dmark', re.I)
COOP_CATS = {9, 38, 48, 39}          # Co-op, Online Co-op, LAN Co-op, Shared/Split Screen Co-op
MULTI_CATS = COOP_CATS | {1, 49, 36, 20, 27, 47, 37, 24}


def read_page(path):
    raw = open(path, 'rb').read()
    if raw.lstrip()[:15].lower().startswith((b'<!doctype', b'<html')):
        return raw.decode('utf-8', 'replace')
    msg = email.message_from_bytes(raw, policy=email.policy.default)
    for part in msg.walk():
        if part.get_content_type() == 'text/html':
            payload = part.get_payload(decode=True)
            return payload.decode(part.get_content_charset() or 'utf-8', 'replace')
    sys.exit('No HTML found in ' + path)


def text(fragment):
    return html.unescape(re.sub(r'<[^>]+>', '', fragment)).strip()


def parse_games(page):
    games = []
    for row in re.findall(r'<tr class="app"(.*?)</tr>', page, re.S):
        appid = int(re.search(r'data-appid="(\d+)"', row).group(1))
        capsule = (re.search(r'data-capsule="([^"]*)"', row) or [None, ''])[1]
        cells = re.findall(r'<td([^>]*)>(.*?)</td>', row, re.S)
        if len(cells) < 7:
            continue

        def sort_key(i):
            m = re.search(r'data-sort="([^"]*)"', cells[i][0])
            return m.group(1) if m else None
        minutes = int(sort_key(5) or -1)
        price_cents = sort_key(4)
        rating = text(cells[6][1]).rstrip('%')
        games.append({
            'appid': appid,
            'name': text(cells[2][1]),
            'minutes': max(0, minutes),
            'rating': float(rating) if re.match(r'^\d+(\.\d+)?$', rating) else None,
            'price': (int(price_cents) / 100) if price_cents and price_cents.lstrip('-').isdigit() and int(price_cents) >= 0 else None,
            'capHash': capsule.split('/')[0] if '/' in capsule else None,
        })
    return games


def parse_profile(page):
    p = {}
    m = re.search(r'content="([^"]+) \(Steam Level (\d+)\) spent ([\d,]+) hours playing (\d+)% of their games', page)
    if m:
        p.update(name=html.unescape(m.group(1)), level=int(m.group(2)), playedPct=int(m.group(4)))
    m = re.search(r'calculator/(\d{17})/', page)
    if m:
        p['steamid'] = m.group(1)
    m = re.search(r'class="number">([\d.]+)</span>\s*years?', page) or re.search(r'>\s*([\d.]+) years?\s*<', page)
    if m:
        p['years'] = float(m.group(1))
    return p


def load_previous_profile():
    path = os.path.join(ROOT, 'library.js')
    if not os.path.exists(path):
        return {}
    m = re.search(r'window\.PROFILE=(\{.*?\});', open(path, encoding='utf-8').read())
    return json.loads(m.group(1)) if m else {}


def steamdb_rating(positive, negative):
    """SteamDB's rating: the review score pulled towards 50% when there are few reviews."""
    total = (positive or 0) + (negative or 0)
    if not total:
        return None
    score = positive / total
    return round((score - (score - .5) * 2 ** (-math.log10(total + 1))) * 100, 2)


def spy_rating(spy):
    """The same formula with SteamSpy's counts. None while there are too few reviews to mean anything."""
    return steamdb_rating(spy.get('pos'), spy.get('neg')) if spy and (spy.get('pos') or 0) + (spy.get('neg') or 0) >= 20 else None


def rows_from_steam_api(key, steamid, prev, prev_profile):
    """Owned games and playtime from the Steam Web API, in the same shape parse_games returns."""
    api = 'https://api.steampowered.com'
    owned = fetch_json(f'{api}/IPlayerService/GetOwnedGames/v1/?key={key}&steamid={steamid}'
                       '&include_appinfo=1&include_played_free_games=1&skip_unvetted_apps=0&format=json', tries=2)
    games = ((owned or {}).get('response') or {}).get('games') or []
    if not games:
        sys.exit("Steam returned no games. Check STEAM_API_KEY and that the profile's game details are public.")
    order = {appid: i for i, appid in enumerate(prev)}
    rows, seen = [], set()
    for g in games:
        appid = int(g['appid'])
        seen.add(appid)
        old = prev.get(appid) or {}
        rows.append({'appid': appid, 'name': (g.get('name') or old.get('name') or f'App {appid}').strip(),
                     'minutes': int(g.get('playtime_forever') or 0), 'rating': old.get('rating'),
                     'price': old.get('price'), 'capHash': old.get('ch'), 'new': appid not in prev})
    # Steam leaves out a few apps SteamDB lists (betas, test servers, delisted games): keep them as they were.
    kept = [a for a in prev if a not in seen]
    for appid in kept:
        old = prev[appid]
        rows.append({'appid': appid, 'name': old['name'], 'minutes': round(old.get('hours', 0) * 60),
                     'rating': old.get('rating'), 'price': old.get('price'), 'capHash': old.get('ch'), 'new': False})
    rows.sort(key=lambda r: order.get(r['appid'], len(order)))
    if kept:
        print(f'{len(kept)} games are in library.js but not in the Steam response; kept as they were.')

    profile = {k: v for k, v in prev_profile.items() if k not in ('updated', 'source', 'recent')}
    profile['steamid'] = steamid
    level = (((fetch_json(f'{api}/IPlayerService/GetSteamLevel/v1/?key={key}&steamid={steamid}', tries=2)
               or {}).get('response')) or {}).get('player_level')
    if level:
        profile['level'] = level
    players = (((fetch_json(f'{api}/ISteamUser/GetPlayerSummaries/v2/?key={key}&steamids={steamid}', tries=2)
                 or {}).get('response')) or {}).get('players') or [{}]
    if players[0].get('personaname'):
        profile['name'] = players[0]['personaname']
    if players[0].get('timecreated'):
        profile['since'] = date.fromtimestamp(players[0]['timecreated']).isoformat()
    return rows, profile


def read_public_profile(steamid, tries=5):
    """The profile's XML, or '' when it could not be read. Steam often answers 429 to shared addresses, so wait and ask again."""
    why = ''
    for n in range(tries):
        if n:
            time.sleep(wait)
        wait = 20 * (n + 1)
        try:
            req = urllib.request.Request(f'https://steamcommunity.com/profiles/{steamid}/?xml=1', headers={'User-Agent': 'game-picker-library-refresh'})
            with urllib.request.urlopen(req, timeout=30) as r:
                page = r.read().decode('utf-8', 'replace')
            if f'<steamID64>{steamid}</steamID64>' in page:
                return page
            why = 'the answer was not this profile'
        except urllib.error.HTTPError as e:
            why, after = f'HTTP {e.code}', (e.headers or {}).get('Retry-After') or ''
            if after.isdigit():
                wait = min(120, max(wait, int(after)))
        except (OSError, http.client.HTTPException) as e:
            why = repr(e)
    print(f'::warning::The public Steam profile could not be read ({why}), so playtimes stay as they were.')
    return ''


def rows_from_public_profile(steamid, prev, prev_profile):
    """The library as it was, with what the public profile says about the last two weeks."""
    page = read_public_profile(steamid)
    rows = [{'appid': a, 'name': g['name'], 'minutes': round(g.get('hours', 0) * 60), 'rating': g.get('rating'), 'price': g.get('price'),
             'capHash': g.get('ch'), 'new': False} for a, g in prev.items()]
    by_id, seen = {r['appid']: r for r in rows}, 0
    for block in re.findall(r'<mostPlayedGame>(.*?)</mostPlayedGame>', page, re.S):
        link, total = re.search(r'/app/(\d+)', block), re.search(r'<hoursOnRecord>([\d.,]+)<', block)
        name = re.search(r'<gameName><!\[CDATA\[(.*?)\]\]>', block, re.S)
        if not (link and total and name):
            continue
        appid, minutes, seen = int(link[1]), round(float(total[1].replace(',', '')) * 60), seen + 1
        title = html.unescape(name[1]).strip()
        if title and appid in by_id and by_id[appid]['name'] == f'App {appid}':
            by_id[appid]['name'] = title
        if appid not in by_id:
            rows.append({'appid': appid, 'name': title or f'App {appid}', 'minutes': minutes, 'rating': None, 'price': None, 'capHash': None, 'new': True})
        elif minutes > by_id[appid]['minutes']:
            by_id[appid]['minutes'] = minutes
    if page:
        print(f'{seen} games played in the last two weeks')
        if 'mostPlayedGames' not in page:
            print('None are listed. If that is wrong, set Game details to public in the Steam privacy settings.')
    profile = dict(prev_profile)
    if page:
        profile['read'] = True
        since = re.search(r'<memberSince>([A-Z][a-z]+ \d+, \d{4})<', page)
        if since:
            profile['since'] = datetime.strptime(since[1], '%B %d, %Y').date().isoformat()
    return rows, profile


def complete_new_games(rows, cache, country):
    """Price and capsule art path for games the library has not seen before."""
    misses = 0
    for r in [r for r in rows if r.get('fresh') and (r['price'] is None or not r['capHash'])]:
        if misses == 2:
            print('The Steam store does not answer; the rest is for the next run.')
            break
        d = fetch_json(f"https://store.steampowered.com/api/appdetails?appids={r['appid']}"
                       f'&filters=basic,price_overview&cc={country}&l=english')
        misses = 0 if isinstance(d, dict) else misses + 1
        data = ((d if isinstance(d, dict) else {}).get(str(r['appid'])) or {}).get('data')
        if isinstance(data, dict):
            price = data.get('price_overview')
            if price and isinstance(price.get('initial'), int):
                r['price'] = price['initial'] / 100
            elif data.get('is_free'):
                r['price'] = 0.0
            m = re.search(r'/apps/\d+/([0-9a-f]{40})/capsule_231x87', data.get('capsule_image') or '')
            if m:
                r['capHash'] = m.group(1)
        time.sleep(1.6)


def rate(rows, cache):
    """Ratings for the games SteamDB's page did not have, from SteamSpy's counts, and kept up to date ('rs').
    SteamDB's own ratings stay as they are: other counts differ by up to 20 points."""
    for r in rows:
        e = cache.get(str(r['appid'])) or {}
        if r['rating'] is None or e.get('rs'):
            r['rating'] = spy_rating(e.get('spy'))
            e.pop('rs', None)
            if r['rating'] is not None:
                e['rs'] = 1


def load_previous():
    """Previous library: library.js, or the legacy data-NN.js chunks."""
    sources = [os.path.join(ROOT, 'library.js')]
    if not os.path.exists(sources[0]):
        sources = sorted(os.path.join(ROOT, f) for f in os.listdir(ROOT) if re.match(r'data-\d+\.js$', f))
    prev = {}
    for path in sources:
        src = open(path, encoding='utf-8').read()
        for chunk in re.findall(r'GAMES=(?:\(window\.GAMES\|\|\[\]\)\.concat\()?(\[.*?\])\)?;', src, re.S):
            for g in json.loads(chunk):
                prev[g['appid']] = g
    return prev


def hours_of(minutes):
    return round(minutes / 60, 2) if minutes < 60 else round(minutes / 60, 1)


def hours_bonus(h):
    return 18 if h == 0 else 14 if h < .5 else 10 if h < 2 else 5 if h < 5 else 0


def score_of(rating, h, aff):
    base = .72 * (rating if rating is not None else 58.0555) + hours_bonus(h)
    if aff:
        base += 13 if h < 5 else 4
    return round(min(100, base), 1)


def legacy_affinity(g):
    """Old data stored no taste flag; it shows up as a score bonus."""
    if 'aff' in g:
        return bool(g['aff'])
    expected = score_of(g.get('rating'), g.get('hours', 0), False)
    return g.get('score', 0) - expected > 2 or (g.get('score') == 100 and expected < 100)


def new_tier(rating, h, aff):
    if h >= 10:
        return 'played'
    if h < 2 and rating is not None and (rating >= 94 or (aff and rating >= 90)):
        return 'must'
    if aff and h < 5:
        return 'taste'
    if h < 2 and rating is not None and rating < 70:
        return 'skip'
    return 'try'


def fetch_json(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'game-picker-library-refresh'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode('utf-8', 'replace'))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 403, 502, 503):
                return None
            wait = 30 * (i + 1)
        except Exception:
            wait = 5 * (i + 1)
        if i < tries - 1:
            time.sleep(wait)
    return None


def url_ok(url):
    """Whether the file is there. None when nobody answered, which is not the same as no."""
    try:
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'game-picker-library-refresh'})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except urllib.error.HTTPError as e:
        return None if e.code == 429 or e.code >= 500 else False
    except Exception:
        return None


def settle_new_games(cache, rows):
    """A game is looked up again every day until all sources know it, or for a month: a release takes a while to
    get a store page, art, tags and reviews. The mark ('since') lives in the cache, because after the first run
    the game is in library.js like any other."""
    today = date.today()
    for r in rows:
        if r.get('new'):
            cache.setdefault(str(r['appid']), {}).setdefault('since', today.isoformat())
        e = cache.get(str(r['appid'])) or {}
        r['fresh'] = 'since' in e
        if not r['fresh']:
            continue
        spy = e.get('spy') or {}
        whole = {'store': bool((e.get('store') or {}).get('genres')), 'img': all((e.get('img') or {'none': 0}).values()), 'spy': bool(spy.get('tags'))}
        if (all(whole.values()) and spy_rating(spy) is not None) or (today - date.fromisoformat(e['since'])).days > 30:
            del e['since']  # this run still treats it as new, the next one does not
            continue
        for k in ('store', 'img'):
            if not whole[k]:
                e.pop(k, None)


def fill_cache(cache, appids):
    todo = [a for a in appids if not {'spy', 'store', 'img'} <= set(cache.get(str(a), {}))]
    print(f'Fetching Steam metadata for {len(todo)} games…')
    misses = 0
    for n, appid in enumerate(todo, 1):
        e = cache.setdefault(str(appid), {})
        if 'img' not in e:
            img = {'header': url_ok(f'{CDN}{appid}/header.jpg'), 'lib': url_ok(f'{CDN}{appid}/library_600x900.jpg')}
            if None not in img.values():  # no answer: ask again tomorrow
                e['img'] = img
        if 'spy' not in e:
            ask_steamspy(e, appid)
        if 'store' not in e:
            header = (e.get('img') or {}).get('header')
            flt = 'genres,categories' if header else 'basic,genres,categories'
            d = fetch_json(f'https://store.steampowered.com/api/appdetails?appids={appid}&filters={flt}&l=english')
            answer = d.get(str(appid)) if isinstance(d, dict) else None
            misses = 0 if isinstance(answer, dict) else misses + 1
            if isinstance(answer, dict):
                data = answer.get('data') if isinstance(answer.get('data'), dict) else {}
                e['store'] = {'genres': [g['description'] for g in data.get('genres', [])],
                              'cats': sorted({c['id'] for c in data.get('categories', [])})}
                if not header:
                    e['header'] = data.get('header_image')
            elif misses == 3:
                print('The Steam store does not answer; the rest is for the next run.')
                break
            time.sleep(1.6)
        if n % 20 == 0:
            save_cache(cache)
            print(f'  {n}/{len(todo)}')
    save_cache(cache)


def ask_steamspy(e, appid):
    """Tags, review counts and playtimes (minutes). A failed request leaves what was there."""
    d = fetch_json(f'https://steamspy.com/api.php?request=appdetails&appid={appid}', tries=2)
    time.sleep(1.05)
    if not isinstance(d, dict) or d.get('appid') != appid:
        return False
    old = e.get('spy') or {}
    if not d.get('positive') and not d.get('negative'):  # some answers are all zeros: reviews do not disappear
        d = {**d, 'positive': old.get('pos'), 'negative': old.get('neg')}
    tags = list(d['tags'])[:20] if isinstance(d.get('tags'), dict) else []
    e['spy'] = {'genre': d.get('genre') or old.get('genre', ''), 'tags': old.get('tags') or tags, 'pos': d.get('positive') or 0,
                'neg': d.get('negative') or 0, 'med': d.get('median_forever') or old.get('med', 0), 'avg': d.get('average_forever') or old.get('avg', 0),
                'at': date.today().isoformat()}
    return True


def refresh_prices(rows, country):
    """The normal store price of every game. Sale prices are left out: they would be wrong again within days."""
    prices, ids, misses = {}, [r['appid'] for r in rows], 0
    for i in range(0, len(ids), 50):
        q = {'ids': [{'appid': a} for a in ids[i:i + 50]], 'context': {'language': 'english', 'country_code': country.upper(), 'steam_realm': 1}, 'data_request': {}}
        d = fetch_json('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + urllib.parse.quote(json.dumps(q)), tries=2)
        items = ((d if isinstance(d, dict) else {}).get('response') or {}).get('store_items') or []
        misses = 0 if items else misses + 1
        if misses == 2:
            break
        for item in items:
            offer = item.get('best_purchase_option') or {}
            cents = offer.get('original_price_in_cents') or offer.get('final_price_in_cents')
            if item.get('is_free'):
                prices[item.get('appid')] = 0.0
            elif cents:
                prices[item.get('appid')] = int(cents) / 100
        time.sleep(.5)
    if misses or len(prices) < len(ids) / 2:  # a mix of old and new prices would add up to nonsense
        print('Steam did not answer for most prices; they stay as they were.')
        return
    for r in rows:
        r['price'] = prices.get(r['appid'], r['price'])
    print(f'Prices of {len(prices)} games')


def rotate(cache, rows, count):
    """Ask SteamSpy again about the games not looked at for longest."""
    turn = sorted((r for r in rows if not r.get('new')), key=lambda r: '' if r.get('fresh') else ((cache.get(str(r['appid'])) or {}).get('spy') or {}).get('at') or '')[:count]
    done = misses = 0
    for r in turn:
        e = cache.setdefault(str(r['appid']), {})
        if ask_steamspy(e, r['appid']):
            done += 1
            misses = 0
        else:
            misses += 1
            if misses == 3:  # each failure costs half a minute and the job has a time limit
                print('::warning::SteamSpy does not answer; the rest is for the next run.')
                break
    print(f'Refreshed typical playtimes of {done} of {len(turn)} games')
    save_cache(cache)


def save_cache(cache):
    tmp = CACHE + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(dict(sorted(cache.items(), key=lambda kv: int(kv[0]))), f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    os.replace(tmp, CACHE)


def enrich(game, meta):
    spy = (meta or {}).get('spy') or {}
    store = (meta or {}).get('store') or {}
    tags = spy.get('tags') or []
    cats = set(store.get('cats') or [])
    genres = set(store.get('genres') or []) | set(t.strip() for t in (spy.get('genre') or '').split(',') if t.strip())
    strong = tags[:12]
    moods = [m for m, wanted in MOOD_TAGS.items() if wanted & set(strong)]
    if 'Souls-like' in tags[:20] and 'souls' not in moods:
        moods.append('souls')
    if 'Strategy' in genres and 'strategy' not in moods:
        moods.append('strategy')
    multi = bool(cats & MULTI_CATS) or bool(MULTI_TAGS & set(strong))
    # 2 = multiplayer only (no single-player mode listed), 1 = has multiplayer modes
    mp = (2 if cats and 2 not in cats else 1) if multi else 0
    # "With friends" needs co-op, multiplayer only, or multiplayer among the top tags,
    # not just a side mode such as Dark Souls summons or a dead versus mode.
    if cats & COOP_CATS or mp == 2 or MULTI_TAGS & set(tags[:8]):
        moods.append('multi')
    session = 'medium'
    for t in tags[:10]:
        if t in QUICK_TAGS:
            session = 'quick'
            break
        if t in LONG_TAGS:
            session = 'long'
            break
    header = (meta or {}).get('header') or ''
    # Some games only have a seasonal header such as header_alt_assets_4.jpg.
    hm = re.search(r'/apps/\d+/([0-9a-f]{40})/(header[\w-]*)\.jpg', header)
    img = (meta or {}).get('img') or {}
    return {
        'm': moods,
        's': session,
        'tags': [t for t in tags if t not in GENERIC_TAGS][:3],
        'coop': bool(cats & COOP_CATS),
        # Co-op modes: o = online, l = couch (shared/split screen), n = LAN.
        'cm': ''.join(c for c, ids in (('o', {38}), ('l', {39, 24}), ('n', {48})) if cats & ids),
        'mp': mp,
        'ctl': 2 if 28 in cats else 1 if 18 in cats else 0,
        'software': bool(genres & SOFTWARE_GENRES) and not (genres - SOFTWARE_GENRES - {'Free To Play', 'Early Access', 'Indie'}),
        'hdrHash': hm.group(1) if hm else None,
        'hdrFile': hm.group(2) if hm and hm.group(2) != 'header' else None,
        'noHdr': img.get('header') is False and not hm,
        'noLib': img.get('lib') is False,
    }


def write_tags(cache, appids):
    """tags.js: the first 15 Steam tags of each game, for typed requests and "more like this"."""
    names, index, by = [], {}, {}
    for appid in appids:
        tags = ((cache.get(str(appid)) or {}).get('spy') or {}).get('tags') or []
        row = []
        for t in (t.strip() for t in tags[:15]):
            if t in HIDDEN_TAGS:
                continue
            if t not in index:
                index[t] = len(names)
                names.append(t)
            row.append(index[t])
        if row:
            by[str(appid)] = row
    body = ('/* Generated by tools/update_library.py. Do not edit by hand. */\nwindow.TAGS='
            + json.dumps({'names': names, 'by': by}, ensure_ascii=False, separators=(',', ':')) + ';\n')
    if not os.path.exists(TAGS_OUT) or open(TAGS_OUT, encoding='utf-8').read() != body:
        with open(TAGS_OUT, 'w', encoding='utf-8') as f:
            f.write(body)
        print(f'Wrote tags for {len(by)} games to tags.js')


def build(page_path, fetch, steam_key=None, steamid=None, country='tr', public=False, turn=0):
    prev = load_previous()
    cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
    if steam_key or public:
        prev_profile = load_previous_profile()
        steamid = steamid or prev_profile.get('steamid')
        if not steamid:
            sys.exit('No SteamID: pass --steamid or keep PROFILE.steamid in library.js.')
        rows, profile = rows_from_steam_api(steam_key, steamid, prev, prev_profile) if steam_key else rows_from_public_profile(steamid, prev, prev_profile)
        source = 'Steam Web API' if steam_key else 'public Steam profile'
    else:
        page = read_page(page_path)
        rows = parse_games(page)
        if not rows:
            sys.exit('No games found. Save the calculator page after the games table has loaded.')
        profile = parse_profile(page)
        source = 'SteamDB calculator'
    live = steam_key or public
    if live:
        settle_new_games(cache, rows)
    if fetch:
        fill_cache(cache, [r['appid'] for r in rows])
    if live:
        complete_new_games(rows, cache, country)
        refresh_prices(rows, country)
    if turn:
        rotate(cache, rows, turn)
    if live:
        rate(rows, cache)
        save_cache(cache)
    else:
        for r in rows:
            if r['rating'] is not None:
                (cache.get(str(r['appid'])) or {}).pop('rs', None)

    out, added, moved = [], [], []
    for r in rows:
        h = hours_of(r['minutes'])
        old = prev.get(r['appid'])
        # SteamDB shows delisted games without a name; keep the name we already had.
        if old and old.get('name') and re.match(r'SteamDB Unknown App \d+$', r['name']):
            r['name'] = old['name']
        aff = legacy_affinity(old) if old else False
        x = enrich(r, cache.get(str(r['appid'])))
        if old:
            tier = 'played' if h >= 10 else new_tier(r['rating'], h, aff) if r.get('fresh') or (cache.get(str(r['appid'])) or {}).get('rs') else old.get('tier', 'try')
            if old.get('tier') != tier:
                moved.append(f"{r['name']}: {old.get('tier')} -> {tier}")
        else:
            tier = new_tier(r['rating'], h, aff)
            added.append(r['name'])
        eligible = not (x['software'] or NOT_A_GAME.search(r['name']))
        if old and old.get('wheelEligible') is False:
            eligible = False
        g = {'appid': r['appid'], 'name': r['name'], 'hours': h, 'rating': r['rating'], 'tier': tier,
             'score': score_of(r['rating'], h, aff)}
        if (cache.get(str(r['appid'])) or {}).get('rs'):
            g['rs'] = 1  # the rating is worked out from SteamSpy's counts
        if r['price'] is not None:
            g['price'] = r['price']
        if aff:
            g['aff'] = 1
        if x['coop'] or (old and old.get('coop')):
            g['coop'] = 1
            if x['cm']:
                g['cm'] = x['cm']
        if x['mp'] or g.get('coop'):
            g['mp'] = x['mp'] or 1
        if x['ctl']:
            g['ctl'] = x['ctl']
        if not eligible:
            g['wheelEligible'] = False
        if x['m']:
            g['m'] = x['m']
        if x['s'] != 'medium':
            g['s'] = x['s']
        if x['tags']:
            g['tags'] = x['tags']
        if r['capHash']:
            g['ch'] = r['capHash']
        if x['hdrHash']:
            g['hh'] = x['hdrHash']
            if x['hdrFile']:
                g['hf'] = x['hdrFile']
        elif x['noHdr']:
            g['noHdr'] = 1
        if x['noLib']:
            g['noLib'] = 1
        out.append(g)

    total_hours = round(sum(g['hours'] for g in out), 1)
    played = sum(1 for g in out if g['hours'] > 0)
    stats = {'count': len(out), 'hours': total_hours, 'unplayed': len(out) - played,
             'under2': sum(1 for g in out if g['hours'] < 2),
             'unplayedValue': round(sum(g.get('price') or 0 for g in out if g['hours'] == 0), 2)}
    if played and 'playedPct' not in profile or source != 'SteamDB calculator':
        profile['playedPct'] = round(played / len(out) * 100)
    body = ('window.STATS=' + json.dumps(stats) + ';\n'
            'window.GAMES=[\n' + ',\n'.join(json.dumps(g, ensure_ascii=False, separators=(',', ':')) for g in out) + '\n];\n')
    write_tags(cache, [g['appid'] for g in out])
    old_text = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    old_profile, read = load_previous_profile(), profile.pop('read', False)
    same_profile = all(old_profile.get(k) == v for k, v in profile.items())
    if old_text.endswith(body) and same_profile:
        print(f'Library unchanged ({len(out)} games); library.js left as it is.')
        return
    if public:  # the library itself is still the last full snapshot
        if read and any(g['hours'] != (prev.get(g['appid']) or {}).get('hours') for g in out):
            profile['recent'] = date.today().isoformat()
        source = profile.get('source', source)
    else:
        profile.update(updated=date.today().isoformat(), source=source)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(f'/* Generated by tools/update_library.py from the {source}. Do not edit by hand. */\n')
        f.write('window.PROFILE=' + json.dumps(profile, ensure_ascii=False) + ';\n')
        f.write(body)
    print(f'Wrote {len(out)} games ({total_hours:,} h) to library.js')
    print(f'New games: {len(added)}' + (': ' + '; '.join(added) if added else ''))
    if moved:
        print('Tier changes: ' + '; '.join(moved))
    missing = [r['name'] for r in rows if str(r['appid']) not in cache]
    if missing:
        print(f'{len(missing)} games have no Steam metadata yet; run again with --fetch to add genres and tags.')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('page', nargs='?', help='Saved SteamDB calculator page (.mht, .mhtml or .html)')
    ap.add_argument('--steam-api', action='store_true',
                    help='Read owned games and playtime from the Steam Web API (key in STEAM_API_KEY)')
    ap.add_argument('--public', action='store_true', help='Read recent playtime from the public Steam profile (no key)')
    ap.add_argument('--rotate', type=int, default=0, metavar='N', help='Also refresh the N games not looked at for longest')
    ap.add_argument('--steamid', help='SteamID64 for --steam-api and --public (default: PROFILE.steamid in library.js)')
    ap.add_argument('--country', default='tr', help='Store region for prices of new games (default: tr)')
    ap.add_argument('--tags', action='store_true', help='Only rebuild tags.js from tools/steam-meta.json')
    ap.add_argument('--fetch', action='store_true', help='Fetch missing genres and tags from Steam (slow)')
    args = ap.parse_args()
    if args.tags:
        write_tags(json.load(open(CACHE, encoding='utf-8')), list(load_previous()))
    elif args.steam_api:
        key = os.environ.get('STEAM_API_KEY', '').strip()
        if not key:
            sys.exit('Set STEAM_API_KEY to use --steam-api.')
        build(None, args.fetch, steam_key=key, steamid=args.steamid, country=args.country, turn=args.rotate)
    elif args.public:
        build(None, args.fetch, steamid=args.steamid, country=args.country, public=True, turn=args.rotate)
    elif args.page:
        build(args.page, args.fetch)
    else:
        ap.error('give a saved SteamDB page, --steam-api, --public or --tags')
