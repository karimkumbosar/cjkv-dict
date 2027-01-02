"""Synthetic fixtures only. No private dictionary or translation model is needed."""
import gzip
import json
import sqlite3
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import Mock

from tools import crosslinks, index_local, lookup
from tools.lexicons import bkrs
from tools.pronunciation import kana


class LocalIndex(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        root = Path(temp.name)
        files = {lang:root/name for lang,name in {
            'z':'test.gz','j':'test.zip','k':'ko.jsonl','v':'vi.jsonl','u':'Unihan.zip'}.items()}
        cls.files = files
        with gzip.open(files['z'],'wt',encoding='utf-8-sig') as f:
            f.write('#NAME "test"\n\n银行\n yínháng\n [m1]банк[/m][m2]организация[/m]'
                    '[m3][*][ex]银行家 банкир[/ex][/*][/m]\n\n银行家\n _\n [m1]banker[/m]\n\n'
                    '银行业\n _\n [m1]銀行[/m]')
        jp = {'words':[{'spellings':[{'value':'銀行'}],'readings':[{'value':'ginko:'}]}],
              'meanings':[{'senses':[{'content':[{'t':'','v':'банк'}]}]}]}
        with zipfile.ZipFile(files['j'],'w') as f:
            f.writestr('terms_1.json',json.dumps([{'EntryJp':jp},{'EntryJp':jp,'isDeleted':True}]))
        senses = [{'glosses':['a bank']}]
        ko = [{'lang_code':'ko','word':'은행','forms':[{'tags':['hanja'],'form':'銀行'}],'senses':senses},
              {'lang_code':'ko','word':'銀行','forms':[{'tags':['hangeul'],'form':'은행'}],'senses':senses}]
        files['k'].write_text('\n'.join(map(json.dumps,ko)),encoding='utf8')
        vi = {'lang_code':'vi','word':'ngân hàng','senses':senses,
              'etymology_templates':[{'name':'etymid','args':{'1':'vi','2':'銀行'}}]}
        files['v'].write_text(json.dumps(vi),encoding='utf8')
        with zipfile.ZipFile(files['u'],'w') as f:
            f.writestr('Unihan_Variants.txt','U+94F6\tkTraditionalVariant\tU+9280\n'
                       'U+53D1\tkTraditionalVariant\tU+767C U+9AEE\n')
            f.writestr('Unihan_Readings.txt','U+9BE8\tkDefinition\twhale\nU+9BE8\tkJapanese\tゲイ くじら\n'
                       'U+9BE8\tkRSUnicode\t195.8\nU+9BE8\tkTotalStrokes\t19\n')
        cls.db = sqlite3.connect(':memory:')
        cls.addClassCleanup(cls.db.close)
        cls.db.row_factory = sqlite3.Row
        cls.db.executescript(index_local.SCHEMA)
        index_local.load_words(cls.db, files)
        index_local.indexes(cls.db)
        crosslinks.finish(cls.db, files['u'])

    def test_public_build_then_local_extension(self):
        from tools import hybrid,install
        with tempfile.TemporaryDirectory() as work:
            path=Path(work)/'siyu.db'
            hybrid.create(path,self.files)
            with lookup.library(path) as lib:
                self.assertEqual(len(lib.info()['names']),3)
                self.assertFalse(lib.article([['银行','z']])['bkrs'])
                korean=lib.search({'q':'은행','lang':'k'})[0]['id']
            hybrid.extend(path,{'j':self.files['j']})
            self.assertTrue(install.ready(path,{'j','u','k','v'}))
            self.assertFalse(install.ready(path,{'z'}))
            hybrid.extend(path,{'z':self.files['z']})
            with lookup.library(path) as lib:
                self.assertEqual(lib.fetch(korean)['base'],'은행')
                self.assertEqual(lib.search({'q':'銀行','min':4})[0]['base'],'銀行')
                self.assertIn('банк',lib.article([['银行','z']])['bkrs'][0][2])

    def test_definitions_and_examples(self):
        bank, banker, other = bkrs(self.files['z'])
        self.assertEqual(bank.meaning,'банк\nорганизация')
        self.assertEqual(bank.example,'银行家 банкир')
        self.assertEqual(banker.ml,'en')
        self.assertEqual(other.ml,'zh')
        self.assertEqual(banker.reading,'')

    def test_shared(self):
        for q in ['银行','銀行','은행','ngan hang','ぎんこう','yinhang']:
            link = lookup.find(self.db,{'q':q,'min':4})[0]
            self.assertEqual(link['base'],'銀行')
            self.assertEqual(set(link['langs']),set('zjkv'))
            self.assertEqual(lookup.get(self.db,link['id'])['items'],link['items'])
        self.assertEqual(lookup.metadata(self.db)['shared'],1)
        self.assertNotIn(ord('发'),index_local.variants(self.files['u'])['z'])

    def test_search(self):
        for term,lang in [('банк','j'),('ギンコウ','j'),('ngan hang','v'),('은행','k'),('banker','z')]:
            hit = lookup.find(self.db,{'lang':lang,'q':term,'kind':'w'})[0]
            self.assertEqual(hit['langs'],lang)
            self.assertEqual(lookup.get(self.db,hit['id'])['base'],hit['base'])
        self.assertEqual(lookup.find(self.db,{'lang':'v','q':'銀行家'}),[])
        self.assertEqual(len(lookup.find(self.db,{'member':'銀','kind':'w','min':4})),1)
        self.assertEqual(lookup.find(self.db,{'q':'" OR *'}),[])

    def test_scan_continues_beyond_preview(self):
        library = lookup.Library([self.db])
        query = {'q':'银行','lang':'z','limit':1}
        self.assertEqual(len(library.search(query)),1)
        self.assertEqual({d['base'] for d in library.scan(query)}, {'银行','银行业','银行家'})
        self.assertEqual(list(library.scan({'lang':'j','q':'ginko'})),[])
        self.assertTrue(all(len(d['langs'])==4 for d in library.scan({'min':4,'q':'銀'})))

    def test_native_search(self):
        for lang,text in [('k','hak'), ('j','ginkou'), ('v','ぎんこう'), ('j','은행')]:
            self.assertEqual(lookup.find(self.db,{'lang':lang,'q':text}),[])
        lib=lookup.Library([self.db])
        self.assertIn('银行家',[d.get('base') for d in lib.search({'q':'行','lang':'z'})])
        self.assertIn('банк',lib.article([['银行','z']])['bkrs'][0][2])

    def test_unihan(self):
        doc = lookup.find(self.db,{'rad':'魚','n':19})[0]
        self.assertEqual(doc['head'],'鯨')
        self.assertIn('くじら',doc['read'][1])
        self.assertEqual(lookup.get(self.db,doc['id'])['en'],'whale')

    def test_machine_translation_preserves_original(self):
        translator=Mock()
        translator.cached.return_value={}
        translator.translate.return_value='банк'
        doc = lookup.find(self.db,{'lang':'v','q':'ngan hang'})[0]
        lookup.decorate([doc],translator,translate=True)
        translator.translate.assert_called_once_with('a bank')
        for d in (doc,doc['items'][0]):
            self.assertEqual(d['en'],'a bank')
            self.assertEqual(d['ru'],'банк')
            self.assertTrue(d['machine'])
        translator.translate.reset_mock()
        lookup.decorate([doc],translator,translate=True)
        translator.translate.assert_not_called()

    def test_reading(self):
        self.assertEqual(kana('gakko:'),'がっこう')
        self.assertEqual(kana('!sakura'),'サクラ')
        self.assertEqual(kana('toshokan'),'としょかん')
        self.assertEqual(kana("shin'yo:"),'しんよう')
        self.assertEqual(kana('???'),'')
