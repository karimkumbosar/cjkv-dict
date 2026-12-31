import tempfile
import unittest
import zipfile
from pathlib import Path

from tools import index_local, lookup, supplements


class Adapters(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def archive(self, name, contents):
        path = self.root / name
        with zipfile.ZipFile(path, 'w') as archive:
            for key, data in contents.items():
                archive.writestr(key, data)
        return path

    def test_chinese(self):
        path = self.archive('cedict.zip', {'data': '# header\n學生 学生 [xue2 sheng5] /pupil/student/'})
        readings = self.archive('jyut.zip', {'data': '學生 学生 [xue2 sheng5] {hok6 saang1}'})
        entry, = supplements.chinese(path, readings)
        self.assertEqual((entry.text, entry.extra), ('学生/學生', 'hok6 saang1'))
        self.assertEqual(entry.meaning, 'pupil · student')
        path = self.archive('canto.zip', {'data': '食飯 食饭 [shi2 fan4] {sik6 faan6} /eat/ # note'})
        entry, = supplements.chinese(path)
        self.assertEqual((entry.extra, entry.meaning), ('sik6 faan6', 'eat'))

    def test_old_forms(self):
        path = self.archive('table.whl', {
            'kyujipy/data/kyujitai_simplified.cson': '["学", "學"]',
            'kyujipy/data/kakikae_simplified.cson': 'new: "弁" old: ["辨", "辯"] words: ["弁別"]'
        })
        convert = supplements.kyujitai(path)
        self.assertEqual(list(convert('学生')), ['學生'])
        self.assertEqual(list(convert('弁別')), ['辨別', '辯別'])
        self.assertEqual(list(convert('弁当')), [])

    def test_hanja(self):
        path = self.root / 'archive.sql'
        path.write_text("""DROP TABLE words;
INSERT INTO `hanjas` VALUES ('學生', '학생', 'student''s book', 'ignored');
INSERT INTO `hanja_definition` VALUES ('甑','시루 증, boiler, pot (17)');
INSERT INTO `hanja_definition` VALUES ('飋','쓸쓸한 바람 실(22)');
INSERT INTO `hanja_definition` VALUES ('?', '');
""", encoding='utf-8')
        word, char, no_gloss = supplements.hanjadic(path)
        self.assertEqual((word.text, word.han, word.meaning), ('학생', '學生', "student's book"))
        self.assertEqual((char.reading, char.meaning), ('시루 증', 'boiler, pot'))
        self.assertEqual(no_gloss.reading, '쓸쓸한 바람 실')
        path.write_text('surface\thanja\tgloss\n학생\t學生\tstudent\n', encoding='utf-8')
        entry, = supplements.kengdic(path)
        self.assertEqual(entry.han, '學生')


@unittest.skipUnless(index_local.DATABASE.exists() and
                     (index_local.LOCAL / 'supplements.db').exists(), 'Private databases not installed')
class Installed(unittest.TestCase):
    def test_sources_and_bookmarks(self):
        with lookup.library(index_local.DATABASE) as lib:
            for q, lang, source in [('食飯','z','CC-Canto'), ('学生','z','CC-CEDICT'),
                                    ('學生','j','JMdict'), ('學','z','KANJIDIC2'),
                                    ('鯨','','Unicode'), ('학생','k','kengdic'),
                                    ('학생','k','hanjadic'), ('학생','k','Wiktionary'),
                                    ('học sinh','v','Wiktionary')]:
                with self.subTest(q=q, source=source):
                    rows = lib.search(dict(q=q, lang=lang))
                    row = next(d for d in rows if d['source'].startswith(source) and not d['rank'])
                    doc = lib.fetch(row['id'])
                    self.assertEqual(doc['source'], row['source'])
                    if lang in ('k','v'):
                        self.assertEqual(doc['items'][0]['han'], '學生')
                        self.assertTrue(doc['items'][0]['ipa'])
                    if source == 'JMdict':
                        item = doc['items'][0]
                        self.assertIn('學生', (item['text']+'/'+item['han']).split('/'))
                        self.assertTrue(any('學生' in d['items'][0]['han'] for d in rows
                                            if d['source']=='JMdict' and d['rank']==0))
            db = lib.databases[1]
            key = db.execute('SELECT k FROM links LIMIT 1').fetchone()[0]
            uid = 'w:shared:extra:' + key
            self.assertEqual(lib.fetch(uid)['id'], uid)
