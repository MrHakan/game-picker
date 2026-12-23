#!/usr/bin/env python3
"""Critic reviews, cover art and descriptions for every game in library.js.

    python3 tools/update_critics.py            # new games only
    python3 tools/update_critics.py --all      # look everything up again (slow: Wikipedia rate limits)
    python3 tools/update_critics.py --offline  # rebuild the output from the cache

Where it comes from:

* Scores from individual magazines and sites: the review table of each game's English
  Wikipedia article, found through the Steam ID on Wikidata. When Wikidata does not know the
  Steam ID, an article with the game's name is used, but only if its infobox names the same
  developer or publisher as Steam does.
* OpenCritic and Metacritic averages: Wikidata, that same table, and Steam's store page.
* Descriptions, screenshots and cover art paths: Steam's public store service.

IGN is left out on purpose, and so are user scores and shops. OUTLETS below is the whole list
of outlets that count. Results are cached in tools/critics-meta.json. A game whose lookup
failed halfway is marked "retry" there and looked up again on the next run.

Writes critics.js (scores and art paths, loaded with the page) and about.json (descriptions
and screenshots, loaded when they are first needed).
"""
import argparse
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'critics-meta.json')
OUT = os.path.join(ROOT, 'critics.js')
ABOUT = os.path.join(ROOT, 'about.json')

# Wikipedia's code for an outlet (Module:Video game reviews/data) and its name, in the order they are shown.
# Codes Wikipedia does not have (RPS, Metro...) only turn up in the table's free rows, by name.
OUTLETS = {
    'Edge': 'Edge', 'PCGUK': 'PC Gamer UK', 'PCGUS': 'PC Gamer', 'EuroG': 'Eurogamer', 'GSpot': 'GameSpot', 'GI': 'Game Informer',
    'Poly': 'Polygon', 'GRadar': 'GamesRadar+', 'TG': 'The Guardian', 'GB': 'Giant Bomb', 'Destruct': 'Destructoid',
    'VG247': 'VG247', 'PCGN': 'PCGamesN', 'SN': 'Shacknews', 'VG': 'VideoGamer', 'EGM': 'EGM', '1UP': '1Up.com', 'Fam': 'Famitsu',
    'USG': 'USgamer', 'Joystiq': 'Joystiq', 'PCZone': 'PC Zone', 'CGW': 'Computer Gaming World', 'CVG': 'CVG', 'GSpy': 'GameSpy',
    'NGen': 'Next Generation', 'GamePro': 'GamePro', 'XPlay': 'X-Play', 'HCG': 'Hardcore Gamer', 'NLife': 'Nintendo Life',
    'PSQ': 'Push Square', 'AdvGamers': 'Adventure Gamers', 'RPGFan': 'RPGFan', 'RPG': 'RPGamer', 'RPS': 'Rock Paper Shotgun',
    'NME': 'NME', 'VGC': 'Video Games Chronicle', 'DT': 'Digital Trends', 'TR': 'TechRadar',
    'TELE': 'The Telegraph', 'AVC': 'The A.V. Club', 'EZA': 'Easy Allies', 'VB': 'VentureBeat', 'Metro': 'Metro', 'Ars': 'Ars Technica', 'Wired': 'Wired', 'Kotaku': 'Kotaku', 'CanardPC': 'Canard PC',
    'GStar': 'GameStar', 'JXV': 'Jeuxvideo.com', 'PCPP': 'PC PowerPlay',
}
ALIASES = {'G4': 'XPlay'}  # not PCG: that is the German PC Games, not PC Gamer
# A Steam game whose article redirects to another one only borrows its reviews when it is the same game again.
REISSUE = re.compile(r'\b(HD|Remaster(ed)?|Definitive|Enhanced|Complete|Collector|Director.?s Cut|GOTY|Game of the Year|Anniversary|Legacy|Edition|Connected|Redux|Deluxe|Gold|Ultimate|Special|2013)\b', re.I)
# Collections and remasters that Wikidata links straight to the original's article: Shenmue I & II,
# Metal Gear Solid 3 (Master Collection), Arma: Cold War Assault Remastered.
BORROWED = {'758330', '2131650', '65790'}
# Articles that neither Wikidata nor the name leads to.
TRILOGY = 'Grand Theft Auto: The Trilogy – The Definitive Edition'
ARTICLES = {'1546970': TRILOGY, '1546990': TRILOGY, '1547000': TRILOGY}
ORIGINALS = {'2427430': 'S.T.A.L.K.E.R.: Call of Pripyat', '2427410': 'S.T.A.L.K.E.R.: Shadow of Chernobyl', '312840': 'Indigo Prophecy', '43160': 'Metro: Last Light'}
ARTICLES.update(ORIGINALS)
BORROWED |= set(ORIGINALS)
WINDOWS = {'Q1406', 'Q16338'}  # Microsoft Windows, personal computer
# Outlets that articles spell out in the table's free rows ("rev1 = [[The Guardian]]").
BY_NAME = {n.lower(): k for k, n in OUTLETS.items()} | {
    'guardian': 'TG', 'gamesradar': 'GRadar', 'the daily telegraph': 'TELE', 'daily telegraph': 'TELE', '1up': '1UP',
    'pc gamer (us)': 'PCGUS', 'pc gamer (uk)': 'PCGUK', 'electronic gaming monthly': 'EGM', 'metro gamecentral': 'Metro',
    'metro (uk)': 'Metro', 'videogamer.com': 'VG', 'g4': 'XPlay', "x-play": 'XPlay', 'rock, paper, shotgun': 'RPS', 'pc powerplay': 'PCPP'}
WIKIDATA_OUTLETS = {'Q45836': 'GSpot', 'Q27197': 'GI', 'Q281243': 'EuroG', 'Q2283786': 'PCGUS', 'Q5265424': 'Destruct',
                    'Q7226423': 'Poly', 'Q960011': 'GRadar'}
OPENCRITIC, METACRITIC = 'Q21039459', 'Q150248'
GRADES = {'A+': 100, 'A': 95, 'A-': 90, 'B+': 85, 'B': 80, 'B-': 75, 'C+': 70, 'C': 65, 'C-': 60, 'D+': 55, 'D': 50, 'D-': 45, 'F': 25}


def fetch(url, data=None, tries=9):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'game-picker-library-refresh/1.0', 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                return None
            after = (e.headers or {}).get('Retry-After') or ''
            wait = min(90, max(int(after if after.isdigit() else 0), 6 * (n + 1)))
        except (OSError, ValueError, http.client.HTTPException):
            wait = 5 * (n + 1)
        if n < tries - 1:
            time.sleep(wait)
    return None


def chunks(items, n):
    return [items[i:i + n] for i in range(0, len(items), n)]


# ---------- Reading a review table ----------
def split_top(text, sep='|'):
    """Split on separators that are not inside {{ }} or [[ ]]."""
    out, depth, cur, i = [], 0, '', 0
    while i < len(text):
        two = text[i:i + 2]
        if two in ('{{', '[['):
            depth += 1
            cur += two
            i += 2
        elif two in ('}}', ']]'):
            depth -= 1
            cur += two
            i += 2
        elif text[i] == sep and depth == 0:
            out.append(cur)
            cur = ''
            i += 1
        else:
            cur += text[i]
            i += 1
    return out + [cur]


def template(wikitext, name):
    """The parameters of the first template with that name (a pattern)."""
    m = re.search(r'\{\{\s*(?:' + name + ')', wikitext, re.I)
    if not m:
        return {}
    depth, i = 0, m.start()
    while i < len(wikitext):
        if wikitext[i:i + 2] == '{{':
            depth += 1
            i += 2
        elif wikitext[i:i + 2] == '}}':
            depth -= 1
            i += 2
            if not depth:
                break
        else:
            i += 1
    body = wikitext[m.end():i - 2]
    body = re.sub(r'<!--.*?-->|<ref[^>/]*/>|<ref[^>]*>.*?</ref>', '', body, flags=re.S)
    params = {}
    for part in split_top(body)[1:]:
        k, eq, v = part.partition('=')
        if eq and v.strip():
            params[k.strip()] = v.strip()
    return params


def review_table(wikitext):
    return template(wikitext, r'Video ?game (?:multiple )?(?:platform )?reviews?|VG reviews')


def plain(v):
    v = re.sub(r'\{\{\s*(?:rating|stars?)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)[^}]*\}\}', r'\1/\2', v, flags=re.I)
    v = re.sub(r'\{\{\s*(?:unbulleted list|ubl|plainlist|flatlist|vgrtbl(?:-bl)?|hlist)\s*\|', '', v, flags=re.I)
    v = re.sub(r'\{\{\s*(?:abbr|tooltip)\s*\|([^|}]*)\|[^}]*\}\}', r'\1', v, flags=re.I)
    v = re.sub(r'\{\{\s*(?:nowrap|small|nobold|nobr)\s*\|([^{}]*)\}\}', r'\1', v, flags=re.I)
    v = re.sub(r'\{\{[^{}]*\}\}', '', v)
    v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r"<br\s*/?>|\n|\|(?=\s*\()|\*", ' ; ', v)
    return re.sub(r"<[^>]+>|'{2,}|\}\}|&nbsp;", ' ', v).strip()


def pc_part(v):
    """Tables list a score per platform. Take the PC one when there is one."""
    parts = [p.strip() for p in v.split(';') if re.search(r'\d|[A-F][+-]?', p)]
    if not parts:
        return ''
    pc = [p for p in parts if re.search(r'\b(PC|WIN|Windows)\b', p)]
    return (pc or parts)[0]


def score(v):
    """'(PC) 9/10' -> ('9/10', 90)."""
    s = re.sub(r'^\s*(?:\([^)]*\)|[A-Z0-9/ ]{2,12}:)\s*', '', pc_part(plain(v)))
    s = re.sub(r'\(\s*[\d.]+(?:\s*,\s*[\d.]+)+\s*\)', '', s)  # Famitsu's four reviewers, after their sum
    four = re.match(r'\s*(\d+)/10\s*,\s*(\d+)/10\s*,\s*(\d+)/10\s*,\s*(\d+)/10', s)  # or without it
    if four:
        total = sum(int(x) for x in four.groups())
        return f'{total}/40', round(total / 40 * 100)
    m = re.search(r'(\d+(?:\.\d+)?)\s*(?:/|out of)\s*(\d+)', s)
    if m and 0 < float(m[2]) <= 100 and float(m[1]) <= float(m[2]):
        return f'{m[1]}/{m[2]}', round(float(m[1]) / float(m[2]) * 100)
    m = re.search(r'(\d+(?:\.\d+)?)\s*%', s)
    if m and float(m[1]) <= 100:
        return f'{m[1]}%', round(float(m[1]))
    m = re.match(r'\s*([A-D][+-−]?|F)(?![A-Za-z])', s)
    if m:
        g = m[1].replace('−', '-')
        return (g, GRADES[g]) if g in GRADES else None
    return None


def by_platform(params, key):
    for k in (key + '_PC', key + '_WIN', key):
        if k in params:
            return params[k]
    return next((v for k, v in params.items() if k.startswith(key + '_')), None)


def aggregate(params, key, name, reissue):
    """An average from the table as (number, is it a percentage of recommendations, is it the PC version's).
    Rows can hold averages of several editions, each with its label in italics. Other editions are skipped,
    and a reissue only takes an average that carries its own label."""
    v = by_platform(params, key)
    if not v:
        return None
    parts = []
    for part in re.split(r'<br\s*/?>|\n|\|(?=\s*\()', v):
        label = re.search(r"\(\s*''+\s*([^'()]+?)\s*''+\s*\)", part)
        edition = label and not re.search(r'\b(PC|WIN|Windows)\b', label[1])
        if (edition and label[1].lower() not in name.lower()) or (reissue and not edition):
            continue
        parts.append(part)
    text = plain('<br>'.join(parts))
    best = pc_part(text)
    m = re.search(r'(\d{1,3})\s*(/\s*100|%)?', re.sub(r'^\s*\([^)]*\)', '', best))
    if not m or not 5 < int(m[1]) <= 100:
        return None
    pc = bool(re.search(r'\b(PC|WIN|Windows)\b', best)) or key + '_PC' in params or key + '_WIN' in params
    return int(m[1]), m[2] == '%' or 'recommend' in v, pc


def read_reviews(wikitext, name='', reissue=False):
    """{'s': {outlet: [text, 0-100]}, 'mc'/'oc': (number, is_pc), 'rec': (number, is_pc)}"""
    p, out = review_table(wikitext), {}
    for code in [*OUTLETS, *ALIASES]:
        v = by_platform(p, code)
        got = v and score(v)
        if got:
            out.setdefault(ALIASES.get(code, code), got)
    for n in range(1, 13):
        outlet = p.get(f'rev{n}')
        # Tables split by platform write rev2_PC = 7/10 instead of rev2Score.
        v = by_platform(p, f'rev{n}Score') or next((p[k] for k in (f'rev{n}_PC', f'rev{n}_WIN') if k in p), None) \
            or next((x for k, x in p.items() if k.startswith(f'rev{n}_')), None)
        code = outlet and BY_NAME.get(re.sub(r'\s*\(.*$', '', plain(outlet)).strip(' ;').lower())
        got = code and v and score(v)
        if got:
            out.setdefault(code, got)
    r = {'s': {k: list(v) for k, v in out.items()}}
    mc, oc = aggregate(p, 'MC', name, reissue), aggregate(p, 'OC', name, reissue)
    if mc and not mc[1]:
        r['mc'] = (mc[0], mc[2])
    if oc:
        r['rec' if oc[1] else 'oc'] = (oc[0], oc[2])
    return r


def norm(title):
    """A title without edition words, brackets and punctuation, for comparing."""
    return re.sub(r'[^a-z0-9]+', ' ', re.sub(r'\s*\(.*?\)', '', title.lower().replace('™', '').replace('®', '').replace('&', 'and')).replace("'", '').replace('’', '')).strip()


def base_name(name):
    """'Horizon Zero Dawn Complete Edition' -> 'Horizon Zero Dawn'"""
    name = re.sub(r'[™®©]', '', name).strip()
    cut = re.sub(r'\s*[-:–(]?\s*\b(the )?((\d+th )?anniversary|definitive|complete|enhanced|deluxe|gold|ultimate|special|legacy|legendary|remastered|redux|goty|game of the year|director.?s cut|collector.?s|hd)\b.*$', '', name, flags=re.I).strip(' -:–')
    return cut if len(cut) > 2 else name


def made_by_same(wikitext, makers):
    """Does the infobox name the developer or publisher that Steam names?"""
    box = template(wikitext, 'Infobox video game')
    text = norm(re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', ' '.join(box.get(k, '') for k in ('developer', 'publisher'))).replace('{{', ' ').replace('}}', ' ').replace('|', ' '))
    drop = r'\b(inc|llc|ltd|co|corp|corporation|gmbh|ab|sa|srl|games|game|studios?|entertainment|interactive|software|productions?|publishing|digital|media|the|limited|europe)\b'
    words = [re.sub(r'\s+', ' ', re.sub(drop, '', norm(m))).strip() for m in makers]
    return any(len(w) > 1 and re.search(r'\b' + re.escape(w) + r'\b', text) for w in words)


def same_game(name, title, article):
    if title.lower() == article.lower():
        return True
    base = re.sub(r'\s*\(.*?\)$', '', article).lower()
    name = name.lower().replace('™', '').replace('®', '')
    return name.startswith(base) and bool(REISSUE.search(name[len(base):]))


# ---------- Sources ----------
def wikidata(ids, names):
    """Articles and averages per Steam ID, and the IDs that got an answer at all."""
    found, scores, answered = {}, {}, set()
    for part in chunks(ids, 300):
        values = ' '.join(f'"{i}"' for i in part)
        q = f'''SELECT ?s ?a ?score ?by ?platform WHERE {{ VALUES ?s {{{values}}} ?i wdt:P1733 ?s .
          OPTIONAL {{ ?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> }}
          OPTIONAL {{ ?i p:P444 ?st . ?st ps:P444 ?score ; pq:P447 ?by . OPTIONAL {{ ?st pq:P400 ?platform }} }} }}'''
        d = fetch('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode())
        if d is not None:
            answered.update(part)
        for b in (d or {}).get('results', {}).get('bindings', []):
            appid, get = b['s']['value'], lambda k: b.get(k, {}).get('value', '')
            if get('a'):
                found.setdefault(appid, set()).add(urllib.parse.unquote(get('a').split('/wiki/')[1]).replace('_', ' '))
            by = get('by').split('/')[-1]
            if by in (OPENCRITIC, METACRITIC) or by in WIKIDATA_OUTLETS:
                scores.setdefault(appid, []).append((by, get('score'), get('platform').split('/')[-1] in WINDOWS))
        time.sleep(1)
    # Two items can carry one Steam ID (Grand Theft Auto V and Online): the longest title that starts the game's name wins.
    articles = {i: max(sorted(t), key=lambda x: len(norm(x)) if (norm(names[i]) + ' ').startswith(norm(x) + ' ') else 0) for i, t in found.items()}
    out = {}
    for appid, rows in scores.items():
        r = out[appid] = {'s': {}, 'pc': set()}
        for by, value, windows in sorted(rows, key=lambda x: x[2]):  # Windows last, so it wins
            got = score(value)
            if not got:
                continue
            key = ('rec' if value.strip().endswith('%') else 'oc') if by == OPENCRITIC else 'mc' if by == METACRITIC else None
            if key == 'mc' and '/100' not in value:
                continue
            if key:
                r[key] = got[1]
                if windows:
                    r['pc'].add(key)
            else:
                r['s'][WIKIDATA_OUTLETS[by]] = list(got)
    return articles, out, answered


def wikipedia(titles, each):
    """Calls each(title, wikitext, article). Wikipedia asks for patience, so this waits as long as it is told to.
    Returns the titles that got an answer, article or not."""
    answered = set()
    for part in chunks(titles, 25):
        d = fetch('https://en.wikipedia.org/w/api.php', urllib.parse.urlencode({
            'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'format': 'json',
            'formatversion': 2, 'redirects': 1, 'titles': '|'.join(part)}).encode())
        if d and 'query' in d:
            answered.update(part)
            read_pages(d['query'], part, each)
        time.sleep(4)
    return answered


def read_pages(query, asked, each):
    back = {}
    for step in ('normalized', 'redirects'):
        for r in query.get(step, []):
            back.setdefault(r['to'], []).append(r['from'])
    for page in query.get('pages', []):
        if 'revisions' not in page:
            continue
        names, todo = {page['title']}, [page['title']]
        while todo:
            for n in back.get(todo.pop(), []):
                if n not in names:
                    names.add(n)
                    todo.append(n)
        for n in names & set(asked):
            each(n, page['revisions'][0]['slots']['main']['content'], page['title'])


def steam_items(ids):
    out, answered = {}, set()
    for part in chunks(ids, 50):
        q = {'ids': [{'appid': int(i)} for i in part], 'context': {'language': 'english', 'country_code': 'US', 'steam_realm': 1},
             'data_request': {'include_basic_info': True, 'include_screenshots': True, 'include_assets': True}}
        d = fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + urllib.parse.quote(json.dumps(q)))
        items = ((d if isinstance(d, dict) else {}).get('response') or {}).get('store_items') or []
        if items:
            answered.update(part)
        for item in items:
            if item.get('success') == 1:
                out[str(item['appid'])] = read_item(item)
        time.sleep(.5)
    return out, answered


def read_item(item):
    a, r = item.get('assets') or {}, {}
    info = item.get('basic_info') or {}
    desc = re.sub(r'\s+', ' ', info.get('short_description') or '').strip()
    makers = sorted({m['name'] for k in ('developers', 'publishers') for m in info.get(k) or [] if m.get('name')})
    if makers:
        r['by'] = makers
    if desc:
        r['d'] = desc
    shots = [re.search(r'(ss_[0-9a-f]+|[0-9a-f]{40}/ss_[0-9a-f]+)\.jpg', s.get('filename', '')) for s in (item.get('screenshots') or {}).get('all_ages_screenshots', [])]
    if any(shots):
        r['shots'] = [m[1] for m in shots if m][:4]
    if a.get('library_capsule'):
        r['p'] = a['library_capsule']
    if a.get('library_hero'):
        r['h'] = a['library_hero']
    return r


def steam_metacritic(ids, meta, before):
    misses = 0
    for i in ids:
        # Two unanswered questions in a row and the store is down: the rest waits for the next run.
        d = fetch(f'https://store.steampowered.com/api/appdetails?appids={i}&filters=metacritic', tries=3) if misses < 2 else None
        if not isinstance(d, dict):
            misses += 1
            meta[i]['retry'] = 1
            if (before.get(i) or {}).get('mc'):
                meta[i]['mc'] = before[i]['mc']
            continue
        misses = 0
        data = (d.get(i) or {}).get('data')
        if isinstance(data, dict) and (data.get('metacritic') or {}).get('score'):
            meta[i]['mc'] = data['metacritic']['score']
        time.sleep(1.55)


# ---------- Output ----------
def critic_score(m):
    """Three or more outlets: their average, which keeps IGN out of it. Fewer: the aggregators, plus what there is."""
    own = [v[1] for v in m.get('s', {}).values()]
    agg = [m[k] for k in ('mc', 'oc') if m.get(k)]
    if agg and m.get('of'):  # a remaster with averages of its own; the outlets reviewed the original
        return round(sum(agg) / len(agg)), 0
    if len(own) >= 3:
        return round(sum(own) / len(own)), len(own)
    if agg:
        return round((sum(agg) * 2 + sum(own)) / (len(agg) * 2 + len(own))), len(own)
    return None, len(own)


def write(meta, ids):
    codes = list(OUTLETS)
    by, art, about = {}, {}, {}
    for i in ids:
        m = meta.get(i) or {}
        c, _ = critic_score(m)
        if c is not None or m.get('s'):
            e = {'s': [[codes.index(k), *v] for k, v in sorted(m['s'].items(), key=lambda x: codes.index(x[0]))]} if m.get('s') else {}
            if c is not None:
                e['c'] = c
            for k in ('mc', 'oc', 'rec', 'w', 'of'):
                if m.get(k):
                    e[k] = m[k]
            by[i] = e
        p, h = m.get('p'), m.get('h')
        entry = [0 if not p else '' if p == 'library_600x900.jpg' else p, 0 if not h else '' if h == 'library_hero.jpg' else h]
        art[i] = [x if not isinstance(x, str) else x.replace('/library_capsule.jpg', '/c').replace('/library_600x900.jpg', '/p').replace('/library_hero.jpg', '/h') for x in entry]
        if m.get('d') or m.get('shots'):
            about[i] = {k: m[k] for k in ('d', 'shots') if k in m}
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    body = '/* Generated by tools/update_critics.py. Do not edit by hand. Outlet scores: Wikipedia (CC BY-SA 4.0). Averages: OpenCritic, Metacritic. IGN is left out on purpose. */\n'
    body += f'window.CRITICS={dump({"outlets": list(OUTLETS.values()), "by": by})};\nwindow.ART={dump(art)};\n'
    for path, text in ((OUT, body), (ABOUT, dump(about) + '\n')):
        if not os.path.exists(path) or open(path, encoding='utf-8').read() != text:
            open(path, 'w', encoding='utf-8').write(text)
    full = sum(1 for e in by.values() if len(e.get('s', [])) >= 3)
    print(f'{sum("c" in e for e in by.values())} of {len(ids)} games have a critic score, {full} of them from three or more outlets; {len(about)} have a description')


def save(meta):
    with open(CACHE, 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(",", ":"), sort_keys=True)}' for k, v in sorted(meta.items(), key=lambda x: int(x[0]))) + '\n}\n')


def update(meta, todo, names):
    before = {i: dict(meta[i]) for i in todo if i in meta}
    items, steam_ok = steam_items(todo)
    articles, averages, wikidata_ok = wikidata(todo, names)
    articles.update({i: t for i, t in ARTICLES.items() if i in todo})
    guesses = {}
    for i in todo:
        old = meta.get(i) or {}
        m = {**{k: old[k] for k in ('d', 'shots', 'p', 'h', 'by', 'seen') if k in old}, **items.get(i, {}), 's': {}}
        if i not in meta:
            m['seen'] = date.today().isoformat()
        if i in wikidata_ok:
            m.update({k: v for k, v in averages.get(i, {}).items() if k != 'pc'}, s=dict(averages.get(i, {}).get('s', {})))
        else:
            m.update({k: old[k] for k in ('s', 'mc', 'oc', 'rec', 'w', 'of') if k in old})
        if i in articles:
            m['w'] = articles[i]
        elif i in wikidata_ok and m.get('by'):
            base = base_name(names[i])
            guesses[i] = [t for t in dict.fromkeys([re.sub(r'[™®©]', '', names[i]).strip(), base, base + ' (video game)']) if not re.search(r'[\[\]{}|#<>]', t)]
        if i not in steam_ok or i not in wikidata_ok:
            m['retry'] = 1
        meta[i] = {'old': old, **m}
    wanted = {}
    for i in todo:
        for t in [articles[i]] if i in articles else guesses.get(i, []):
            wanted.setdefault(t, []).append(i)

    def add(title, text, article):
        for i in wanted[title]:
            m, name, linked = meta[i], names[i], i in articles
            if linked and i not in ARTICLES and not same_game(name, title, article):
                continue
            if not linked:  # found by name only: the names must agree, and so must the makers
                if m.get('w') or norm(article) not in (norm(name), norm(base_name(name))) or not review_table(text) or not made_by_same(text, m['by']):
                    continue
                m['w'] = article
            again = i in BORROWED or (article.lower() != title.lower() if linked else norm(article) != norm(name))
            r = read_reviews(text, name, again)
            if again and r['s']:
                m['of'] = article  # the outlets reviewed the original
            m['s'] = {**m['s'], **r['s']}
            for k in ('mc', 'oc', 'rec'):
                # The article's PC score beats an average that Wikidata does not tie to Windows.
                if k in r and (k not in m or (r[k][1] and k not in averages.get(i, {}).get('pc', ()))):
                    m[k] = r[k][0]

    answered = wikipedia(sorted(wanted), add) if wanted else set()
    for i in todo:
        old = meta[i].pop('old')
        if i in articles and articles[i] not in answered or any(t not in answered for t in guesses.get(i, [])):
            meta[i]['retry'] = 1
            if old.get('s') and len(old['s']) > len(meta[i]['s']):  # keep what is known until there is an answer
                meta[i].update({k: old[k] for k in ('s', 'w', 'of', 'mc', 'oc', 'rec') if k in old})
    steam_metacritic([i for i in todo if 'mc' not in meta[i] and (critic_score(meta[i])[0] is None or meta[i].get('of'))], meta, before)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--all', action='store_true', help='Look every game up again')
    ap.add_argument('--offline', action='store_true', help='Only rebuild critics.js and about.json from the cache')
    args = ap.parse_args()
    src = open(os.path.join(ROOT, 'library.js'), encoding='utf-8').read()
    names = {str(g['appid']): g['name'] for g in json.loads(re.search(r'window\.GAMES=(\[.*\]);', src, re.S).group(1))}
    ids = list(names)
    meta = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
    if not args.offline:
        # Reviews and art come a while after a release, so new games are asked about every day for a month.
        month = (date.today() - timedelta(days=30)).isoformat()
        early = lambda i: (meta[i].get('seen') or '') > month and (not meta[i].get('p') or len(meta[i].get('s') or {}) < 3)
        todo = ids if args.all else [i for i in ids if i not in meta or meta[i].get('retry') or early(i)]
        print(f'Looking up {len(todo)} games')
        if todo:
            update(meta, todo, names)
            save(meta)
            again = [names[i] for i in todo if meta[i].get('retry')]
            if again:
                print(f'{len(again)} games got no full answer and will be looked up again next time: ' + ', '.join(again[:10]))
    write(meta, ids)


if __name__ == '__main__':
    main()
