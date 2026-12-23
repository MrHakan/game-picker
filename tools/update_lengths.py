#!/usr/bin/env python3
"""How long every game in library.js takes: writes lengths.js.

    python3 tools/update_lengths.py            # look up what is missing
    python3 tools/update_lengths.py --offline  # rebuild lengths.js from the caches

Two kinds of numbers, and the site always says which one it shows:

* Time to finish, from IGDB: the story alone, a normal playthrough, and everything. IGDB is
  free for non-commercial use and invites projects to store its data, but it needs a key:
  set IGDB_CLIENT_ID and IGDB_CLIENT_SECRET (https://api-docs.igdb.com/#getting-started).
* Typical playtime, from SteamSpy: what the median owner has on the clock. It needs no key.
  For a short, linear game that is about its length. For an RPG or a strategy game it is mostly
  how soon people give up: half of Morrowind's owners stopped within three hours. settled()
  tells the two apart, and the site only filters by the first kind.
  tools/update_library.py collects it.

HowLongToBeat is not read: its robots.txt forbids collecting its data by any automated means.
The site links to a game's page there instead, using the IDs that Wikidata lists (CC0).
"""
import argparse
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'length-meta.json')
STEAM_META = os.path.join(ROOT, 'tools', 'steam-meta.json')
OUT = os.path.join(ROOT, 'lengths.js')
AGENT = 'game-picker-library-refresh/1.0'
STEAM = 1            # IGDB's external_game_source for Steam
FEWEST_REVIEWS = 50  # below this SteamSpy's sample is too small to mean anything
# Steam tags (the first ones players voted for) of games that most people leave long before the end, or that have none.
DEEP = set('''RPG,Action RPG,JRPG,CRPG,Strategy RPG,Tactical RPG,Party-Based RPG,MMORPG,Strategy,RTS,4X,Grand Strategy,Turn-Based Strategy,Real Time Tactics,
Turn-Based Tactics,Turn-Based Combat,Tower Defense,Auto Battler,Card Game,Deckbuilding,Card Battler,Open World,Open World Survival Craft,Survival,Sandbox,Building,Base-Building,City Builder,Management,
Colony Sim,Simulation,Farming Sim,Life Sim,Space Sim,Automobile Sim,Racing,Sports,Fighting,2D Fighter,3D Fighter,Rogue-like,Rogue-lite,Action Roguelike,Roguelike Deckbuilder,
Metroidvania,Souls-like,Immersive Sim,Incremental,Idler,Clicker,Arena Shooter,Score Attack,Bullet Hell,Arcade,Rhythm,Party Game,Party,Trivia,Social Deduction,Battle Royale,MOBA,Hero Shooter,Massively Multiplayer,Automation'''.replace('\n', '').split(','))
VERSUS = {'Team-Based', 'PvP', 'Competitive', 'e-sports'}
SHORT = {'Short', 'Walking Simulator', 'Puzzle-Platformer', 'Hidden Object'}  # people finish these, or they end soon


def fetch(url, data=None, headers=None, tries=5):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': AGENT, 'Accept': 'application/json', **(headers or {})})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                print(f'{urllib.parse.urlsplit(url).netloc} answered {e.code}')
                return None
            after = (e.headers or {}).get('Retry-After') or ''
            wait = min(60, max(int(after if after.isdigit() else 0), 3 * (n + 1)))
        except (OSError, ValueError, http.client.HTTPException):
            wait = 3 * (n + 1)
        if n < tries - 1:
            time.sleep(wait)
    return None


def chunks(items, n):
    return [items[i:i + n] for i in range(0, len(items), n)]


# ---------- Sources ----------
def igdb(ids, client_id, secret):
    """{appid: [story, normal, everything, how many players reported]} in hours, or None when IGDB did not answer."""
    token = fetch('https://id.twitch.tv/oauth2/token', urllib.parse.urlencode(
        {'client_id': client_id, 'client_secret': secret, 'grant_type': 'client_credentials'}).encode())
    if not isinstance(token, dict) or 'access_token' not in token:
        print('IGDB did not accept the key; keeping the times already known.')
        return None

    def ask(endpoint, body):
        time.sleep(.3)  # at most 4 requests a second
        return fetch('https://api.igdb.com/v4/' + endpoint, body.encode(), {'Client-ID': client_id, 'Authorization': 'Bearer ' + token['access_token']})

    games = {}  # IGDB id -> Steam ids: several editions can be one game there
    for part in chunks(ids, 200):  # a game can have several rows there, and 500 is the most it returns
        rows = ask('external_games', f'fields game,uid; where external_game_source = {STEAM} & uid = ({",".join(chr(34) + i + chr(34) for i in part)}); limit 500;')
        if rows is None:
            return None
        for r in rows:
            if r.get('game') and str(r.get('uid')) in part:
                games.setdefault(r['game'], set()).add(str(r['uid']))
    out = {}
    for part in chunks(sorted(games), 400):
        rows = ask('game_time_to_beats', f'fields game_id,hastily,normally,completely,count; where game_id = ({",".join(map(str, part))}); limit 500;')
        if rows is None:
            return None
        for r in rows:
            times = [round((r.get(k) or 0) / 3600, 1) for k in ('hastily', 'normally', 'completely')]
            if any(times):
                for i in games.get(r.get('game_id'), ()):
                    out[i] = times + [r.get('count') or 0]
    return out


def howlongtobeat_ids(ids):
    """HowLongToBeat page numbers from Wikidata, for links. None when Wikidata did not answer."""
    out = {}
    for part in chunks(ids, 300):
        q = 'SELECT ?s ?h WHERE { VALUES ?s {%s} ?i wdt:P1733 ?s ; wdt:P2816 ?h }' % ' '.join(f'"{i}"' for i in part)
        d = fetch('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode())
        rows = ((d if isinstance(d, dict) else {}).get('results') or {}).get('bindings')
        if rows is None:
            return None
        for b in rows:
            h = b['h']['value']
            if h.isdigit():
                out.setdefault(b['s']['value'], h)
        time.sleep(1)
    return out


# ---------- Output ----------
def hours(minutes):
    h = minutes / 60
    return round(h, 1) if h < 10 else round(h)


# Games whose median passes the rules below although they take far longer than that.
LONGER = {
    1715130: 'Crysis Remastered', 1063660: 'Bendy and the Dark Revival', 214340: 'Deponia', 312840: 'Fahrenheit', 42670: 'Singularity', 10220: 'Postal 3',
    2292260: 'Dark Forces Remaster', 1466640: 'Road 96', 736260: 'Baba Is You', 753640: 'Outer Wilds', 35140: 'Arkham Asylum'}


def settled(spy, name='', appid=0):
    """Whether the median playtime says how long the game is, and not how soon people left it."""
    first, tags, med = set(spy.get('tags', [])[:5]), set(spy.get('tags', [])[:8]), spy['med']
    if not tags or appid in LONGER or re.search(r'Collection|Trilogy|Anthology|Definitive Series|\b[IVX]+-[IVX]+\b', name):  # nobody plays all of a collection
        return False
    if med >= 300 and spy.get('avg', 0) > 2.2 * med:
        return False
    if 'Short' in tags:
        return True
    if first & DEEP:
        return False
    if 'Walking Simulator' in tags:
        return True
    if tags & VERSUS or med < 60:
        return False
    # Where the average is far above the median, the people who stayed went much further. A low median
    # is more often a game people dropped than a short one, so those have to be closer together.
    limit = 2.2 if med > 300 else 1.95 if tags & {'Puzzle', 'Point & Click'} else 1.5
    return bool(tags & SHORT) or spy.get('avg', 0) <= limit * med


def entry(m, spy, name='', appid=0):
    """[typical, is that its length (1 or 0), HowLongToBeat id, story, normal, everything], without empty places at the end."""
    typical = hours(spy['med']) if spy and spy.get('med') and (spy.get('pos') or 0) + (spy.get('neg') or 0) >= FEWEST_REVIEWS else 0
    story, normal, everything = (m.get('igdb') or [0, 0, 0])[:3]
    e = [typical, int(bool(typical) and settled(spy, name, appid)), int(m.get('hltb') or 0), story, normal, everything]
    while e and not e[-1]:
        e.pop()
    return e


def write(meta, steam, names):
    out = {}
    for i, name in names.items():
        e = entry(meta.get(i) or {}, (steam.get(i) or {}).get('spy'), name, int(i))
        if e:
            out[i] = e
    body = ('/* Generated by tools/update_lengths.py. Do not edit by hand. [typical hours (SteamSpy), 1 if that is about its length, HowLongToBeat page (Wikidata), '
            'story, normal, everything (IGDB)] */\nwindow.LENGTHS=' + json.dumps(out, separators=(',', ':')) + ';\n')
    if not os.path.exists(OUT) or open(OUT, encoding='utf-8').read() != body:
        with open(OUT, 'w', encoding='utf-8') as f:
            f.write(body)
    n = lambda test: sum(1 for e in out.values() if test(e + [0] * 6))
    print(f'{n(lambda e: e[0])} of {len(names)} games have a typical playtime ({n(lambda e: e[1])} where it says how long they are), '
          f'{n(lambda e: any(e[3:]))} a time to finish, {n(lambda e: e[2])} a HowLongToBeat link')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--offline', action='store_true', help='Only rebuild lengths.js from the caches')
    args = ap.parse_args()
    src = open(os.path.join(ROOT, 'library.js'), encoding='utf-8').read()
    names = {str(g['appid']): g['name'] for g in json.loads(re.search(r'window\.GAMES=(\[.*\]);', src, re.S).group(1))}
    ids = list(names)
    meta = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
    steam = json.load(open(STEAM_META, encoding='utf-8'))
    if not args.offline:
        today, stale = date.today().isoformat(), (date.today() - timedelta(days=60)).isoformat()
        # Wikidata: every game once, and again every two months while there is no page for it.
        todo = [i for i in ids if not (meta.get(i) or {}).get('hltb') and ((meta.get(i) or {}).get('asked') or '') < stale]
        if todo:
            found = howlongtobeat_ids(todo)
            for i in todo if found is not None else []:
                m = meta.setdefault(i, {})
                m['asked'] = today
                if i in found:
                    m['hltb'] = found[i]
        key, secret = os.environ.get('IGDB_CLIENT_ID', '').strip(), os.environ.get('IGDB_CLIENT_SECRET', '').strip()
        if key and secret:
            times = igdb(ids, key, secret)
            for i, t in (times or {}).items():
                meta.setdefault(i, {})['igdb'] = t
        else:
            print('No IGDB key (IGDB_CLIENT_ID, IGDB_CLIENT_SECRET): showing typical playtime instead of time to finish.')
        with open(CACHE, 'w', encoding='utf-8') as f:
            f.write('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"), sort_keys=True)}' for k, v in sorted(meta.items(), key=lambda x: int(x[0]))) + '\n}\n')
    write(meta, steam, names)


if __name__ == '__main__':
    sys.exit(main())
