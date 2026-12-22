#!/usr/bin/env python3
"""Critic reviews, cover art and descriptions for every game in library.js.

    python3 tools/update_critics.py            # new games only
    python3 tools/update_critics.py --all      # look everything up again (slow: Wikipedia rate limits)
    python3 tools/update_critics.py --offline  # rebuild the output from the cache

Where it comes from:

* Scores from individual magazines and sites: the review table of each game's English
  Wikipedia article, found through the Steam ID on Wikidata.
* OpenCritic and Metacritic averages: Wikidata, that same table, and Steam's store page.
* Descriptions, screenshots and cover art paths: Steam's public store service.

IGN is left out on purpose, and so are user scores and shops. OUTLETS below is the whole list
of outlets that count. Results are cached in tools/critics-meta.json.

Writes critics.js (scores and art paths, loaded with the page) and about.json (descriptions
and screenshots, loaded when they are first needed).
"""
import argparse
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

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
REISSUE = re.compile(r'\b(HD|Remaster(ed)?|Definitive|Enhanced|Complete|Collector|Director.?s Cut|GOTY|Game of the Year|Anniversary|Legacy|Edition|2013)\b', re.I)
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
            if e.code not in (429, 500, 502, 503):
                return None
            time.sleep(min(90, max(int(e.headers.get('Retry-After') or 0), 6 * (n + 1))))
        except (OSError, ValueError):
            time.sleep(5 * (n + 1))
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


def review_table(wikitext):
    m = re.search(r'\{\{\s*(?:Video ?game (?:multiple )?(?:platform )?reviews?|VG [Rr]eviews)', wikitext, re.I)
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
    s = re.sub(r'\(\s*[\d.]+(?:\s*,\s*[\d.]+)+\s*\)', '', s)  # Famitsu's four reviewers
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


def read_reviews(wikitext):
    p, out = review_table(wikitext), {}
    for code in [*OUTLETS, *ALIASES]:
        v = by_platform(p, code)
        got = v and score(v)
        if got:
            out.setdefault(ALIASES.get(code, code), got)
    for n in range(1, 13):
        name, v = p.get(f'rev{n}'), by_platform(p, f'rev{n}Score')
        code = name and BY_NAME.get(re.sub(r'\s*\(.*$', '', plain(name)).strip(' ;').lower())
        got = code and v and score(v)
        if got:
            out.setdefault(code, got)
    r = {'s': {k: list(v) for k, v in out.items()}}
    for key, code in (('mc', 'MC'), ('oc', 'OC')):
        v = by_platform(p, code)
        m = v and re.search(r'(\d{1,3})\s*(/\s*100|%)?', re.sub(r'^\s*\([^)]*\)', '', pc_part(plain(v))))
        if m and 5 < int(m[1]) <= 100:
            r['rec' if key == 'oc' and (m[2] == '%' or 'recommend' in v) else key] = int(m[1])
    return r


def same_game(name, title, article):
    if title.lower() == article.lower():
        return True
    base = re.sub(r'\s*\(.*?\)$', '', article).lower()
    name = name.lower().replace('™', '').replace('®', '')
    return name.startswith(base) and bool(REISSUE.search(name[len(base):]))


# ---------- Sources ----------
def wikidata(ids):
    articles, scores = {}, {}
    for part in chunks(ids, 300):
        values = ' '.join(f'"{i}"' for i in part)
        q = f'''SELECT ?s ?a ?score ?by ?platform WHERE {{ VALUES ?s {{{values}}} ?i wdt:P1733 ?s .
          OPTIONAL {{ ?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/> }}
          OPTIONAL {{ ?i p:P444 ?st . ?st ps:P444 ?score ; pq:P447 ?by . OPTIONAL {{ ?st pq:P400 ?platform }} }} }}'''
        d = fetch('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode())
        for b in (d or {}).get('results', {}).get('bindings', []):
            appid, get = b['s']['value'], lambda k: b.get(k, {}).get('value', '')
            if get('a'):
                articles[appid] = urllib.parse.unquote(get('a').split('/wiki/')[1]).replace('_', ' ')
            by = get('by').split('/')[-1]
            if by in (OPENCRITIC, METACRITIC) or by in WIKIDATA_OUTLETS:
                scores.setdefault(appid, []).append((by, get('score'), get('platform').endswith('/Q1406')))  # Q1406: Windows
        time.sleep(1)
    out = {}
    for appid, rows in scores.items():
        r = out[appid] = {'s': {}}
        for by, value, windows in sorted(rows, key=lambda x: x[2]):  # Windows last, so it wins
            got = score(value)
            if not got:
                continue
            if by == OPENCRITIC:
                r['rec' if value.strip().endswith('%') else 'oc'] = got[1]
            elif by == METACRITIC:
                if '/100' in value:
                    r['mc'] = got[1]
            else:
                r['s'][WIKIDATA_OUTLETS[by]] = list(got)
    return articles, out


def wikipedia(titles, each):
    """Calls each(title, wikitext). Wikipedia asks for patience, so this waits as long as it is told to."""
    for part in chunks(titles, 25):
        d = fetch('https://en.wikipedia.org/w/api.php', urllib.parse.urlencode({
            'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'format': 'json',
            'formatversion': 2, 'redirects': 1, 'titles': '|'.join(part)}).encode())
        read_pages((d or {}).get('query') or {}, part, each)
        time.sleep(4)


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
    out = {}
    for part in chunks(ids, 50):
        q = {'ids': [{'appid': int(i)} for i in part], 'context': {'language': 'english', 'country_code': 'US', 'steam_realm': 1},
             'data_request': {'include_basic_info': True, 'include_screenshots': True, 'include_assets': True}}
        d = fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=' + urllib.parse.quote(json.dumps(q)))
        for item in ((d or {}).get('response') or {}).get('store_items', []):
            if item.get('success') == 1:
                out[str(item['appid'])] = read_item(item)
        time.sleep(.5)
    return out


def read_item(item):
    a, r = item.get('assets') or {}, {}
    desc = re.sub(r'\s+', ' ', (item.get('basic_info') or {}).get('short_description') or '').strip()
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


def steam_metacritic(ids, meta):
    for i in ids:
        d = fetch(f'https://store.steampowered.com/api/appdetails?appids={i}&filters=metacritic', tries=4)
        data = ((d or {}).get(i) or {}).get('data')
        if isinstance(data, dict) and (data.get('metacritic') or {}).get('score'):
            meta[i]['mc'] = data['metacritic']['score']
        meta[i]['steam_mc'] = 1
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
        todo = ids if args.all else [i for i in ids if i not in meta]
        print(f'Looking up {len(todo)} games')
        if todo:
            items = steam_items(todo)
            articles, scores = wikidata(todo)
            for i in todo:
                meta[i] = {**(meta.get(i) or {}), **items.get(i, {}), **scores.get(i, {'s': (meta.get(i) or {}).get('s', {})})}
                if i in articles:
                    meta[i]['w'] = articles[i]
            wanted = {}
            for i in todo:
                if i in articles:
                    wanted.setdefault(articles[i], []).append(i)

            def add(title, text, article):
                r = read_reviews(text)
                for i in wanted[title]:
                    if not same_game(names[i], title, article):
                        continue
                    if article.lower() != title.lower():
                        meta[i]['of'] = article
                    meta[i]['s'] = {**meta[i].get('s', {}), **r['s']}
                    for k, v in r.items():
                        meta[i].setdefault(k, v)
            wikipedia(sorted(wanted), add)
            steam_metacritic([i for i in todo if critic_score(meta[i])[0] is None and not meta[i].get('steam_mc')], meta)
            save(meta)
    write(meta, ids)


if __name__ == '__main__':
    main()
