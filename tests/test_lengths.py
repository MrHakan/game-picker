"""Run with: python3 -m unittest discover tests   (no network needed)"""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools'))
import update_lengths as u  # noqa: E402
import update_critics as critics  # noqa: E402
import update_library as lib  # noqa: E402


class Entries(unittest.TestCase):
    def test_typical_playtime_needs_enough_reviews(self):
        self.assertEqual(u.entry({}, {'med': 498, 'avg': 600, 'pos': 900, 'neg': 20, 'tags': ['FPS']}), [8.3, 1])
        self.assertEqual(u.entry({}, {'med': 498, 'pos': 30, 'neg': 5}), [])
        self.assertEqual(u.entry({}, None), [])

    def test_places_stay_fixed_and_empty_ends_are_cut(self):
        self.assertEqual(u.entry({'hltb': '7231'}, None), [0, 0, 7231])
        self.assertEqual(u.entry({'igdb': [8.5, 0, 0, 12]}, {'med': 1200, 'avg': 9000, 'pos': 90, 'neg': 9}), [20, 0, 0, 8.5])

    def test_a_median_is_only_a_length_when_people_stay_to_the_end(self):
        self.assertTrue(u.settled({'med': 132, 'avg': 230, 'tags': ['Adventure', 'Story Rich', 'Walking Simulator', 'Mystery', 'Singleplayer', 'Open World']}))
        self.assertFalse(u.settled({'med': 660, 'avg': 1800, 'tags': ['Story Rich', 'Open World', 'Walking Simulator']}))
        self.assertTrue(u.settled({'med': 240, 'avg': 1340, 'tags': ['Puzzle-Platformer', 'Atmospheric']}))
        self.assertTrue(u.settled({'med': 470, 'avg': 750, 'tags': ['FPS', 'Gore', 'Action']}))
        self.assertFalse(u.settled({'med': 222, 'avg': 444, 'tags': ['Choices Matter', 'Story Rich']}))
        self.assertFalse(u.settled({'med': 500, 'avg': 600, 'tags': ['Singleplayer', 'Multiplayer', 'Action', 'Shooter', 'FPS', 'Team-Based']}))
        self.assertFalse(u.settled({'med': 186, 'avg': 918, 'tags': ['RPG', 'Open World', 'Fantasy']}))
        self.assertFalse(u.settled({'med': 156, 'avg': 474, 'tags': ['FPS', 'Classic']}))
        self.assertFalse(u.settled({'med': 96, 'avg': 210, 'tags': ['Puzzle', 'Adventure']}, 'Toy Bricks Collection'))
        self.assertFalse(u.settled({'med': 18, 'avg': 24, 'tags': ['Action', 'Sci-fi']}))


class IGDB(unittest.TestCase):
    def answer(self, url, data=None, headers=None, tries=5):
        body = data.decode()
        if 'oauth2' in url:
            return {'access_token': 't'}
        self.assertEqual(headers['Authorization'], 'Bearer t')
        self.assertEqual(headers['Client-ID'], 'id')
        if url.endswith('external_games'):
            self.assertIn('external_game_source = 1 & uid = ("620","621","999")', body)
            return [{'game': 72, 'uid': '620'}, {'game': 72, 'uid': '621'}, {'game': 5, 'uid': 'other'}]
        self.assertIn('game_id = (72)', body)
        return [{'game_id': 72, 'hastily': 30600, 'normally': 50400, 'count': 40}]

    def test_every_edition_gets_the_times_in_hours(self):
        with mock.patch.object(u, 'fetch', self.answer), mock.patch.object(u.time, 'sleep'):
            self.assertEqual(u.igdb(['620', '621', '999'], 'id', 'secret'), {'620': [8.5, 14.0, 0, 40], '621': [8.5, 14.0, 0, 40]})

    def test_a_refused_key_keeps_what_is_known(self):
        with mock.patch.object(u, 'fetch', lambda *a, **k: None):
            self.assertIsNone(u.igdb(['620'], 'id', 'wrong'))


PROFILE = '''<?xml version="1.0"?><profile><steamID64>7</steamID64><mostPlayedGames>
<mostPlayedGame><gameName><![CDATA[Portal 2]]></gameName><gameLink><![CDATA[https://steamcommunity.com/app/620]]></gameLink>
<hoursPlayed>3.0</hoursPlayed><hoursOnRecord>1,204.5</hoursOnRecord></mostPlayedGame>
<mostPlayedGame><gameName><![CDATA[Tom &amp; Jerry]]></gameName><gameLink><![CDATA[https://steamcommunity.com/app/99]]></gameLink>
<hoursPlayed>0.4</hoursPlayed><hoursOnRecord>0.4</hoursOnRecord></mostPlayedGame>
<mostPlayedGame><gameName><![CDATA[Half-Life]]></gameName><gameLink><![CDATA[https://steamcommunity.com/app/70]]></gameLink>
<hoursPlayed>0.1</hoursPlayed><hoursOnRecord>2</hoursOnRecord></mostPlayedGame></mostPlayedGames></profile>'''


class PublicProfile(unittest.TestCase):
    PREV = {620: {'name': 'Portal 2', 'hours': 10, 'rating': 97.0, 'price': 9.99}, 70: {'name': 'Half-Life', 'hours': 5, 'rating': 95.0}}

    def rows(self, page):
        reply = mock.MagicMock()
        reply.__enter__.return_value.read.return_value = page.encode()
        with mock.patch.object(lib.urllib.request, 'urlopen', return_value=reply), mock.patch.object(lib.time, 'sleep'), mock.patch('builtins.print'):
            return {r['appid']: r for r in lib.rows_from_public_profile('7', self.PREV, {'level': 9, 'updated': 'x'})[0]}

    def test_the_profile_says_when_it_was_read_and_how_old_the_account_is(self):
        with mock.patch.object(lib, 'read_public_profile', lambda i: PROFILE.replace('<mostPlayedGames>', '<memberSince>April 30, 2016</memberSince><mostPlayedGames>', 1).replace('Half-Life', '')), mock.patch('builtins.print'):
            rows, profile = lib.rows_from_public_profile('7', {}, {'updated': 'x'})
        self.assertEqual((profile['since'], profile['read'], profile['updated']), ('2016-04-30', True, 'x'))
        self.assertEqual(rows[-1]['name'], 'App 70')
        with mock.patch.object(lib, 'read_public_profile', lambda i: ''):
            self.assertNotIn('read', lib.rows_from_public_profile('7', {}, {})[1])

    def test_hours_go_up_new_games_appear_and_nothing_goes_down(self):
        r = self.rows(PROFILE)
        self.assertEqual(r[620]['minutes'], 72270)
        self.assertEqual((r[99]['name'], r[99]['minutes'], r[99]['new']), ('Tom & Jerry', 24, True))
        self.assertEqual(r[70]['minutes'], 300)

    def test_a_login_page_or_a_private_profile_changes_nothing(self):
        for page in ('<!DOCTYPE html><html>Sign in</html>', PROFILE.replace('>7<', '>8<'), '<profile><steamID64>7</steamID64></profile>'):
            r = self.rows(page)
            self.assertEqual({a: x['minutes'] for a, x in r.items()}, {620: 600, 70: 300})


    def test_too_many_requests_is_asked_again(self):
        busy = lib.urllib.error.HTTPError('u', 429, 'Too Many Requests', {'Retry-After': '70'}, None)
        reply = mock.MagicMock()
        reply.__enter__.return_value.read.return_value = PROFILE.encode()
        with mock.patch.object(lib.urllib.request, 'urlopen', side_effect=[busy, busy, reply]), mock.patch.object(lib.time, 'sleep') as slept:
            self.assertIn('Portal 2', lib.read_public_profile('7'))
        self.assertEqual([c.args[0] for c in slept.call_args_list], [70, 70])
        with mock.patch.object(lib.urllib.request, 'urlopen', side_effect=busy), mock.patch.object(lib.time, 'sleep'), mock.patch('builtins.print') as said:
            self.assertEqual(lib.read_public_profile('7'), '')
        self.assertIn('::warning::', said.call_args.args[0])


class Rotation(unittest.TestCase):
    def test_oldest_first_and_a_failed_answer_changes_nothing(self):
        rows = [{'appid': a, 'name': str(a), 'rating': 90.0, 'price': 5.0} for a in (1, 2, 3)]
        cache = {'1': {'spy': {'at': '2026-12-01', 'pos': 5, 'neg': 1, 'tags': ['A']}}, '2': {'spy': {'at': '2026-11-01', 'pos': 5, 'neg': 1, 'tags': ['B'], 'genre': 'G'}}, '3': {'spy': None}}
        asked = []

        def answer(url, tries=4):
            asked.append(int(url.rsplit('=', 1)[1]))
            return {'appid': 2, 'positive': 500, 'negative': 5, 'median_forever': 498, 'average_forever': 860, 'tags': []} if asked[-1] == 2 else None

        with mock.patch.object(lib, 'fetch_json', answer), mock.patch.object(lib.time, 'sleep'), mock.patch.object(lib, 'save_cache'), mock.patch('builtins.print'):
            lib.rotate(cache, rows, 2)
        self.assertEqual(asked, [3, 2])
        self.assertIsNone(cache['3']['spy'])
        self.assertEqual((cache['2']['spy']['med'], cache['2']['spy']['tags'], cache['2']['spy']['genre']), (498, ['B'], 'G'))
        self.assertEqual([r['rating'] for r in rows], [90.0, 90.0, 90.0])


class BadDays(unittest.TestCase):
    """A run where a source is down or answers nonsense must end soon and leave the data alone."""
    OLD = {'pos': 900, 'neg': 9, 'med': 500, 'avg': 800, 'tags': ['A'], 'genre': 'G', 'at': '2026-01-01'}

    def test_zeros_do_not_replace_real_numbers(self):
        for answer in ([], None, {'appid': 2, 'positive': 5}, 'x'):
            e = {'spy': dict(self.OLD)}
            with mock.patch.object(lib, 'fetch_json', lambda url, tries=4: answer), mock.patch.object(lib.time, 'sleep'):
                self.assertFalse(lib.ask_steamspy(e, 1))
            self.assertEqual(e['spy'], self.OLD)
        e = {'spy': dict(self.OLD)}
        with mock.patch.object(lib, 'fetch_json', lambda url, tries=4: {'appid': 1, 'positive': 0, 'negative': 0, 'median_forever': 0, 'tags': []}), mock.patch.object(lib.time, 'sleep'):
            self.assertTrue(lib.ask_steamspy(e, 1))
        self.assertEqual(e['spy'], {**self.OLD, 'at': lib.date.today().isoformat()})  # its turn is over, or it would be first in line for good

    def test_an_outage_stops_the_rotation_and_the_prices_early(self):
        slept, down = [], lib.urllib.error.HTTPError('u', 503, 'down', {}, None)
        rows = [{'appid': a, 'name': str(a), 'rating': 90.0, 'price': 5.0} for a in range(1, 901)]
        with mock.patch.object(lib.urllib.request, 'urlopen', side_effect=down), mock.patch.object(lib.time, 'sleep', slept.append), mock.patch.object(lib, 'save_cache'), mock.patch('builtins.print'):
            lib.rotate({}, rows, 40)
            lib.refresh_prices(rows, 'tr')
        self.assertLess(sum(slept), 240)
        self.assertEqual({r['price'] for r in rows}, {5.0})

    def test_odd_answers_do_not_crash(self):
        rows = [{'appid': a, 'price': 5.0} for a in (1, 2, 3)]
        for answer in ({'response': {'store_items': None}}, [], {'response': None}, 'x', {}):
            with mock.patch.object(lib, 'fetch_json', lambda url, tries=4: answer), mock.patch.object(lib.time, 'sleep'), mock.patch('builtins.print'):
                lib.refresh_prices(rows, 'tr')
        with mock.patch.object(u, 'fetch', lambda *a, **k: {}):
            self.assertIsNone(u.howlongtobeat_ids(['1']))

    def test_a_failed_lookup_of_a_new_game_is_tried_again(self):
        cache = {}
        with mock.patch.object(lib.urllib.request, 'urlopen', side_effect=OSError('down')), mock.patch.object(lib.time, 'sleep'), mock.patch.object(lib, 'save_cache'), mock.patch('builtins.print'):
            lib.fill_cache(cache, [1, 2, 3, 4, 5])
        self.assertFalse(any(cache.values()))


class NewGames(unittest.TestCase):
    """The first days of a release: no store page, no art, three reviews."""
    def day(self, cache, rows):
        lib.settle_new_games(cache, rows)
        return rows[0]['fresh']

    def test_looked_up_again_until_complete(self):
        cache, row = {}, {'appid': 1, 'new': True, 'rating': None}
        self.assertTrue(self.day(cache, [row]))
        cache['1'].update(store={'genres': [], 'cats': []}, img={'header': False, 'lib': False}, spy={'pos': 3, 'neg': 0, 'tags': []})
        lib.rate([row], cache)
        self.assertIsNone(row['rating'])  # three reviews say nothing
        row['new'] = False
        self.assertTrue(self.day(cache, [row]))
        self.assertFalse({'store', 'img'} & set(cache['1']))
        cache['1'].update(store={'genres': ['Action'], 'cats': [2]}, img={'header': True, 'lib': True}, spy={'pos': 50000, 'neg': 800, 'tags': ['Action']})
        self.assertTrue(self.day(cache, [row]))
        lib.rate([row], cache)
        self.assertEqual((row['rating'], cache['1']['rs']), (96.57, 1))
        self.assertFalse(self.day(cache, [row]))
        cache['1']['spy'].update(pos=60000, neg=9000)
        lib.rate([row], cache)
        self.assertLess(row['rating'], 90)  # it follows the counts from then on

    def test_a_rating_from_steamdb_is_left_alone(self):
        row = {'appid': 1, 'rating': 74.58}
        lib.rate([row], {'1': {'spy': {'pos': 900, 'neg': 90}}})
        self.assertEqual(row['rating'], 74.58)

    def test_it_ends_after_a_month(self):
        cache = {'1': {'since': '2026-01-01'}}
        self.assertTrue(self.day(cache, [{'appid': 1}]))
        self.assertFalse(self.day(cache, [{'appid': 1}]))


class StoreRefuses(unittest.TestCase):
    def test_new_games_do_not_use_up_the_day(self):
        slept, down = [], lib.urllib.error.HTTPError('u', 429, 'busy', {}, None)
        rows = [{'appid': a, 'fresh': True, 'price': None, 'capHash': None} for a in range(12)]
        meta = {str(a): {'s': {}} for a in range(12)}
        with mock.patch.object(lib.urllib.request, 'urlopen', side_effect=down), mock.patch.object(lib.time, 'sleep', slept.append), mock.patch('builtins.print'):
            lib.complete_new_games(rows, {}, 'tr')
            critics.steam_metacritic(list(meta), meta, {'5': {'mc': 88}})
        self.assertLess(sum(slept), 600)
        self.assertTrue(all(m['retry'] for m in meta.values()))
        self.assertEqual(meta['5']['mc'], 88)


class Prices(unittest.TestCase):
    def refresh(self, items):
        rows = [{'appid': a, 'price': 5.0} for a in (1, 2, 3)]
        with mock.patch.object(lib, 'fetch_json', lambda url, tries=4: items and {'response': {'store_items': items}}), mock.patch.object(lib.time, 'sleep'), mock.patch('builtins.print'):
            lib.refresh_prices(rows, 'tr')
        return [r['price'] for r in rows]

    def test_the_normal_price_not_the_sale(self):
        sale = {'final_price_in_cents': '100', 'original_price_in_cents': '1000'}
        self.assertEqual(self.refresh([{'appid': 1, 'best_purchase_option': sale}, {'appid': 2, 'is_free': True}, {'appid': 3}]), [10.0, 0.0, 5.0])

    def test_all_or_nothing(self):
        self.assertEqual(self.refresh([{'appid': 1, 'is_free': True}]), [5.0, 5.0, 5.0])
        self.assertEqual(self.refresh(None), [5.0, 5.0, 5.0])


if __name__ == '__main__':
    unittest.main()
