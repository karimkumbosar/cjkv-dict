import io
import json
import sqlite3
import tempfile
import unittest
import zipfile
from pathlib import Path
from tools import build, importers


class Dictionary(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        path=Path(cls.tmp.name)/'test.db'
        build.build_db(path,map(build.prepare,build.starter()))
        cls.db=sqlite3.connect(path)

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.tmp.cleanup()

    def ids(self,t):
        return {r[0] for r in self.db.execute('SELECT id FROM terms WHERE term=?',(build.fold(t),))}

    def test_readings(self):
        for t in ['學生','学生','xué shēng','XUESHENG','がくせい','ガクセイ','gakusei','학생','học sinh','hoc sinh','студент']:
            self.assertIn('w:學生',self.ids(t),t)

    def test_search(self):
        self.assertIn('c:𡨸',self.ids('chữ'))
        self.assertEqual(self.ids('发'),{'c:發','c:髮'})
        self.assertEqual(self.ids('竜'),{'c:龍'})
        self.assertIn(('w:學生',),self.db.execute("SELECT id FROM translations WHERE translations MATCH 'студент'"))
        self.assertIn(('w:學生',),self.db.execute("SELECT id FROM members WHERE g='学'"))

    def test_forms(self):
        self.assertEqual({row[0] for row in self.db.execute("SELECT radical FROM forms WHERE g='竜'")},{'立','竜'})
        self.assertEqual({row[0] for row in self.db.execute("SELECT strokes FROM forms WHERE id='c:學'")},{8,16})
        for d in build.starter():
            for f in d.get('forms',[]):
                if f['g'] in d['paths']:
                    self.assertEqual(len(d['paths'][f['g']]),f['n'])
                self.assertEqual(len(f['g']),1)
                self.assertIn(f['r'],build.REGIONS)
                self.assertTrue(f['keys'])

    def test_cedict(self):
        d=next(importers.cedict(['學生 学生 [xue2 sheng1] /student/']))
        self.assertIn('xuesheng',build.prepare(d)['terms'])
        shifted=next(importers.cedict(['# comment','學生 学生 [xue2 sheng1] /student/']))
        self.assertEqual(d['id'],shifted['id'])

    def test_japanese(self):
        xml='<JMdict><entry><ent_seq>12</ent_seq><k_ele><keb>花</keb></k_ele><r_ele><reb>はな</reb></r_ele><sense><gloss>flower</gloss></sense></entry></JMdict>'
        d=next(importers.jmdict(io.StringIO(xml)))
        self.assertEqual(d['en'],'flower')
        self.assertIn('はな',build.prepare(d)['terms'])
        xml='<kanjidic2><character><literal>人</literal><radical><rad_value rad_type="classical">9</rad_value></radical><misc><stroke_count>2</stroke_count></misc></character></kanjidic2>'
        d=next(importers.kanjidic(io.StringIO(xml),build.RADICALS))
        self.assertEqual(d['forms'][0]['keys'][0][0],'人')

    def test_unihan(self):
        path=Path(self.tmp.name)/'Unihan.zip'
        with zipfile.ZipFile(path,'w') as z:
            z.writestr('facts.txt','U+5B78\tkRSUnicode\t39.13\nU+5B78\tkSimplifiedVariant\tU+5B66\nU+5B66\tkTotalStrokes\t8\nU+5B78\tkVietnamese\thọc')
        d=next(importers.unihan(path,build.RADICALS))
        self.assertEqual(d['forms'][1]['n'],8)
        self.assertEqual(d['read'][3],'học')
        self.assertEqual(d['forms'][0]['keys'][0][0],'子')

    def test_csv(self):
        root=Path(self.tmp.name)
        (root/'words.csv').write_text('id,lang,text,reading,han,ru\n1,k,학생,haksaeng,學生,студент',encoding='utf8')
        (root/'sources.json').write_text(json.dumps({'words.csv':{'format':'csv','source':'test','license':'fixture'}}))
        d=next(importers.read_imports(root,build.RADICALS))
        self.assertEqual(d['source'],'test')
        self.assertEqual(d['base'],'學生')
        self.assertEqual(build.prepare(d)['members'],'學生')

    def test_links_by_attested_spelling(self):
        def sample(uid,lang,text,base):
            d=importers.word(uid,base,lang,text,'','example')
            d.update(source='test',license='test fixture')
            return build.prepare(d)
        records=[sample('a','j','学生','学生'),sample('b','k','학생','學生'),
                 sample('c','v','học sinh','học sinh')]
        path=Path(self.tmp.name)/'links.db'
        build.build_db(path,records)
        with sqlite3.connect(path) as db:
            row=db.execute("select body from records where id='w:link:學生'").fetchone()
            d=json.loads(row[0])
            self.assertEqual(d['langs'],'jk')
            self.assertEqual(d['status'],'unknown')
        db.close()

    def test_examples_are_bound_to_a_meaning(self):
        for d in build.starter():
            if d['kind'] != 'c':
                continue
            self.assertTrue(d['senses'])
            for sense in d['senses']:
                self.assertTrue(sense['meaning'] and sense['examples'])
                for example in sense['examples']:
                    self.assertTrue(example['translation'])
                    self.assertIn(example['lang'], build.LANGS)
                    if example['lang'] in 'zj':
                        for phrase in example['forms']:
                            self.assertTrue(any(f['g'] in phrase for f in d['forms']),phrase)
