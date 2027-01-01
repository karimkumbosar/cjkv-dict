"""Build the optional desktop add-on index, without modifying the main database."""
import argparse
import csv
import gzip
import io
import json
import re
import sqlite3
import zipfile
from contextlib import closing
from pathlib import Path

from tools import build, crosslinks, importers, index_local
from tools.lexicons import Entry, HAN, unique, kaikki

PATTERNS = {
    'k': index_local.PATTERNS['k'], 'v': index_local.PATTERNS['v'],
    'cedict': 'cedict_1_0_ts_utf-8_mdbg.zip', 'canto': 'cccanto-*.zip',
    'jyut': 'cccedict-canto-readings-*.zip', 'jmdict': 'JMdict.gz',
    'kanjidic': 'kanjidic2.xml.gz', 'kyuji': 'kyujipy-0.6.8-*.whl',
    'keng': 'kengdic.tsv', 'hanjadic': 'hanjadic.sql', 'u': 'Unihan.zip'
}
CHINESE = re.compile(r'^(\S+) (\S+) \[([^]]*)\]\s*(?:\{([^}]*)\})?\s*(?:/(.*)/)?$')


def chinese_rows(path):
    with zipfile.ZipFile(path) as archive:
        with io.TextIOWrapper(archive.open(archive.namelist()[0]), encoding='utf-8-sig') as lines:
            for line in lines:
                line = line.strip().partition('/ #')[0].rstrip('/')
                # Unbalanced Jyutping braces in the 2017 release.
                line = line.replace('{can4 wai6} lam4}', '{can4 wai6 lam4}')
                match = CHINESE.match(line + '/' if ' /' in line else line)
                if match:
                    yield match.groups()


def chinese(path, readings=None):
    cantonese = {}
    if readings:
        for trad, simp, pin, jyut, _ in chinese_rows(readings):
            if jyut:
                cantonese.setdefault((trad,simp,build.fold(pin)), set()).add(jyut)
        if not cantonese:
            raise ValueError('Empty Cantonese readings')
    for trad, simp, pin, jyut, meaning in chinese_rows(path):
        if not meaning:
            continue
        if readings:
            jyut = '/'.join(sorted(cantonese.get((trad,simp,build.fold(pin)), ())))
        yield Entry('z', unique((simp,trad),'/'), pin, meaning.replace('/', ' · '), 'en', extra=jyut or '')


def kyujitai(path):
    # Read only the pinned wheel's two data tables. No package code is executed.
    with zipfile.ZipFile(path) as wheel:
        simple = wheel.read('kyujipy/data/kyujitai_simplified.cson').decode()
        contextual = wheel.read('kyujipy/data/kakikae_simplified.cson').decode()
    table = str.maketrans(dict(re.findall(r'\["(.)", "(.)"\]', simple)))
    rules = {}
    for new, old, words in re.findall(r'new: "(.*?)"\s+old: (\[.*?\])\s+words: (\[.*?\])',contextual):
        for word in json.loads(words):
            rules[word] = [word.replace(new, before) for before in json.loads(old)]
    if not table or not rules:
        raise ValueError('Unsupported kyujipy data format')

    def convert(word):
        for form in rules.get(word, [word]):
            old = form.translate(table).replace('缺缺','欠缺')
            if old != word:
                yield old
    return convert


def japanese(path, convert):
    with gzip.open(path) as f:
        for doc in importers.jmdict(f):
            i = doc['items'][0]
            forms = i['text'].split('/')
            old = unique((o for s in forms for o in convert(s) if o not in forms),'/')
            if doc['ru'] or doc['en']:
                yield Entry('j',i['text'],i['reading'],doc['en'] or doc['ru'],
                            'en' if doc['en'] else 'ru',han=old,pos=doc['pos'],
                            translation=doc['ru'] if doc['en'] else '')


def kengdic(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        for row in csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE):
            text, meaning = row['surface'].strip(), row['gloss'].strip()
            def expand(s):
                if '~' not in s:
                    return s
                if len(s)==len(text):
                    return ''.join(t if c=='~' else c for c,t in zip(s,text))
                return ''
            han = unique((expand(s.strip()) for s in re.split('[,;/]',row['hanja']) if HAN.search(s)),'/')
            if text and (meaning or han):
                yield Entry('k',text,'',meaning,'en',han=han)


def hanjadic(path):
    # Parse literal rows, never execute a downloaded SQL script.
    pattern = re.compile(r"INSERT INTO `(hanjas|hanja_definition)` VALUES\s*\((.*)\);")
    with path.open(encoding='utf-8-sig') as f:
        for line in f:
            match = pattern.fullmatch(line.strip())
            if not match:
                continue
            fields = next(csv.reader([match[2]],quotechar="'",skipinitialspace=True))
            if match[1]=='hanjas':
                han, text, meaning, _ = fields
                yield Entry('k',text,'',meaning,'en',han=han)
            else:
                han, definition = fields
                if not HAN.fullmatch(han):
                    continue
                # A line may have several Korean glosses, then English, then stroke count.
                definition = re.sub(r'\s*\(\d+\)\s*$', '', definition)
                parts = re.split(r',\s*(?=[a-zA-Z])', definition, maxsplit=1)
                reading = parts[0].strip()
                meaning = parts[1].strip() if len(parts)>1 else ''
                if reading or meaning:
                    yield Entry('k',han,reading,meaning,'en')


def sound_index(db, files):
    # Keep identifiers from the original Kaikki import stable for bookmarks.
    db.execute('CREATE TABLE sounds(uid TEXT PRIMARY KEY,lang TEXT,text TEXT,han TEXT,reading TEXT,ipa TEXT)')
    for lang in ('k','v'):
        if lang not in files:
            continue
        db.executemany('INSERT OR IGNORE INTO sounds VALUES (?,?,?,?,?,?)',
                       ((index_local.word_id(e),lang,e.text,e.han or e.etym,e.reading,e.ipa)
                        for e in kaikki(files[lang],lang) if e.ipa or e.han or e.etym))
    db.execute('CREATE INDEX by_sound ON sounds(lang,text,han)')
    db.execute('CREATE INDEX by_han ON sounds(lang,han)')


def assemble(db, files):
    convert = kyujitai(files['kyuji'])
    db.executescript(index_local.SCHEMA)
    db.execute('ALTER TABLE words ADD COLUMN translation TEXT')
    sound_index(db,files)
    streams = [('cedict',chinese(files['cedict'],files['jyut'])), ('canto',chinese(files['canto'])),
               ('jmdict',japanese(files['jmdict'],convert)), ('hanjadic',hanjadic(files['hanjadic'])),
               ('keng',kengdic(files['keng']))]
    index_local.load_words(db, files, streams)
    index_local.indexes(db)
    with gzip.open(files['kanjidic']) as f:
        crosslinks.finish(db,files['kanjidic'],importers.kanjidic(f,build.RADICALS))
    db.commit()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--output',type=Path,default=index_local.LOCAL)
    args = parser.parse_args()
    files = {}
    for key, pattern in PATTERNS.items():
        matches = sorted(args.directory.glob(pattern))
        if not matches:
            parser.error('Missing input: ' + pattern)
        files[key] = matches[-1]
    args.output.mkdir(exist_ok=True,parents=True)
    target = args.output/'supplements.db'
    temp = target.with_suffix('.tmp')
    temp.unlink(missing_ok=True)
    with closing(sqlite3.connect(temp)) as db:
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA cache_size=-128000;')
        assemble(db,files)
        if db.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise ValueError('Index failed verification')
    temp.replace(target)
    print(target)


if __name__ == '__main__':
    main()
