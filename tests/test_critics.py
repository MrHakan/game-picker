"""Run with: python3 -m unittest discover tests   (no network needed)"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools'))
import update_critics as u  # noqa: E402

TABLE = """{{Infobox video game
| title = Example
| developer = [[Guerrilla Games]]
| publisher = [[Sony Interactive Entertainment]]
| platforms = Windows
}}
Text.
{{Video game reviews
| MC = (PC) 86/100<ref>{{cite web |url=x |title=y}}</ref><br />(PS4) 57/100<br />90/100 (''Remastered'')
| OC = 76% recommend
| Edge = 9/10<ref name="e" />
| IGN = 10/10
| Fam = 8/10, 9/10, 8/10, 9/10{{r|fam}}
| GSpot = {{Rating|4.5|5}}
| rev1 = ''[[The Guardian]]''
| rev1Score = 4/5
| rev2 = ''[[Metro (British newspaper)|Metro]]''
| rev2_XONE = 2/10
}}
"""


class Reading(unittest.TestCase):
    def test_scores(self):
        for text, want in {'9/10': ('9/10', 90), '(PC) 7.5/10<br>(X360) 9/10': ('7.5/10', 75), '{{Rating|3|5}}': ('3/5', 60), 'A−': ('A-', 90),
                           '94%': ('94%', 94), '37 (10, 9, 9, 9)/40': ('37/40', 92), '8/10, 9/10, 8/10, 9/10': ('34/40', 85), 'Recommended': None}.items():
            self.assertEqual(u.score(text), want, text)

    def test_table(self):
        r = u.read_reviews(TABLE, 'Example')
        self.assertEqual({k: v[1] for k, v in r['s'].items()}, {'Edge': 90, 'Fam': 85, 'GSpot': 90, 'TG': 80, 'Metro': 20})
        self.assertEqual((r['mc'], r['rec']), ((86, True), (76, False)))

    def test_a_reissue_only_takes_its_own_average(self):
        r = u.read_reviews(TABLE, 'Example Remastered', reissue=True)
        self.assertEqual(r['mc'][0], 90)
        self.assertNotIn('rec', r)

    def test_ign_is_not_an_outlet(self):
        self.assertFalse([k for k, v in u.OUTLETS.items() if 'IGN' in (k, v)])

    def test_averages(self):
        s = {'Edge': ['9/10', 90], 'GI': ['8/10', 80], 'EuroG': ['7/10', 70]}
        self.assertEqual(u.critic_score({'s': s, 'mc': 50}), (80, 3))
        self.assertEqual(u.critic_score({'s': s, 'mc': 60, 'of': 'Original'}), (60, 0))
        self.assertEqual(u.critic_score({'s': {}}), (None, 0))


class Matching(unittest.TestCase):
    def test_names(self):
        self.assertEqual(u.base_name('Horizon Zero Dawn™ Complete Edition'), 'Horizon Zero Dawn')
        self.assertTrue(u.same_game('DARK SOULS™: REMASTERED', 'Dark Souls: Remastered', 'Dark Souls (video game)'))
        self.assertFalse(u.same_game('Half-Life: Source', 'Half-Life: Source', 'Half-Life (video game)'))

    def test_makers(self):
        self.assertTrue(u.made_by_same(TABLE, ['Guerrilla']))
        self.assertFalse(u.made_by_same(TABLE, ['Some Other Games', 'Games']))


class Failing(unittest.TestCase):
    """A service that is down must not turn into "this game has no reviews"."""

    def run_with(self, broken):
        def fetch(url, data=None, tries=9):
            if broken in url:
                return None
            if 'IStoreBrowseService' in url:
                return {'response': {'store_items': [{'success': 1, 'appid': 1, 'basic_info': {'developers': [{'name': 'Guerrilla'}]}}]}}
            if 'wikidata' in url:
                return {'results': {'bindings': []}}
            if 'wikipedia' in url:
                return {'query': {'pages': [{'title': 'Example', 'revisions': [{'slots': {'main': {'content': TABLE}}}]}]}}
            return {'1': {'data': []}}
        was, u.fetch, u.time = (u.fetch, u.time), fetch, type('T', (), {'sleep': staticmethod(lambda s: None)})
        try:
            meta = {'1': {'s': {k: ['8/10', 80] for k in ('Edge', 'GI', 'EuroG', 'GSpot', 'Poly', 'GB')}, 'w': 'Example'}}
            u.update(meta, ['1'], {'1': 'Example'})
            return meta['1']
        finally:
            u.fetch, u.time = was

    def test_found_by_name(self):
        m = self.run_with('nothing is broken')
        self.assertEqual((m['w'], len(m['s']), m['mc'], m.get('retry')), ('Example', 5, 86, None))

    def test_outage(self):
        for service in ('wikipedia', 'wikidata.org'):
            m = self.run_with(service)
            self.assertEqual((m.get('retry'), len(m['s'])), (1, 6), service)
        self.assertEqual(self.run_with('IStoreBrowseService').get('retry'), 1)


if __name__ == '__main__':
    unittest.main()
