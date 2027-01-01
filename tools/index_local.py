"""Build the optional desktop index. Large inputs and outputs stay outside Git."""
import argparse
import hashlib
import re
import sqlite3
import time
import zipfile
from pathlib import Path

from tools.build import DATA, compact, fold
from tools.lexicons import HAN, bkrs, nyars, kaikki
from tools.pronunciation import kana

LOCAL = DATA / 'raw'
DATABASE = LOCAL / 'siyu.db'
PATTERNS = {'z':'dabkrs_*.gz', 'j':'nyars_json_*.zip', 'k':'kaikki.org-dictionary-Korean.jsonl',
            'v':'kaikki.org-dictionary-Vietnamese.jsonl', 'u':'Unihan.zip'}
SCHEMA = """
CREATE TABLE words(id INTEGER PRIMARY KEY, uid TEXT, lang TEXT, text TEXT, reading TEXT, meaning TEXT,
                   ml TEXT, example TEXT, han TEXT, pos TEXT, extra TEXT);
CREATE TABLE terms(term TEXT, lang TEXT, rank INTEGER, id INTEGER);
CREATE TABLE members(g TEXT, lang TEXT, priority INTEGER, id INTEGER);
CREATE TABLE candidates(k TEXT, lang TEXT, id INTEGER);
CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT);
CREATE VIRTUAL TABLE gloss USING fts5(meaning, content='words', content_rowid='id', detail=none);
"""


def variants(path):
    rename = {'kTraditionalVariant':'z', 'kJapaneseOldVariant':'j'}
    maps = {'z':{}, 'j':{}, 'k':{}, 'v':{}}
    with zipfile.ZipFile(path) as archive:
        for line in archive.open('Unihan_Variants.txt'):
            parts = line.decode().strip().split('\t')
            if len(parts) != 3 or parts[1] not in rename:
                continue
            targets = [target for target in re.findall(r'U\+([A-F0-9]+)', parts[2])
                       if target != parts[0][2:]]
            if len(targets) == 1:
                maps[rename[parts[1]]][int(parts[0][2:], 16)] = chr(int(targets[0],16))
    return maps


def word_id(e):
    key = '\0'.join([e.lang,e.text,e.reading,e.han,e.meaning,e.pos,e.example])
    return 'w:ext:' + hashlib.blake2b(key.encode(),digest_size=12).hexdigest()


def load_words(db, files, streams=None, *, maps=None, public=False):
    if maps is None:
        maps = variants(files['u']) if 'u' in files else {k:{} for k in 'zjkv'}
    words, terms, members, candidates = [], [], [], []
    extended = any(row[1]=='translation' for row in db.execute('PRAGMA table_info(words)'))
    insert = 'INSERT INTO words VALUES(' + ','.join('?' * (12 if extended else 11)) + ')'
    def flush():
        db.executemany(insert, words)
        db.executemany('INSERT INTO terms VALUES(?,?,?,?)', terms)
        db.executemany('INSERT INTO members VALUES(?,?,?,?)', members)
        db.executemany('INSERT INTO candidates VALUES(?,?,?)', candidates)
        words.clear()
        terms.clear()
        members.clear()
        candidates.clear()

    start = time.monotonic()
    count = db.execute('SELECT coalesce(max(id),0) FROM words').fetchone()[0]
    if streams is None:
        streams = [('j', nyars(files['j'])), ('k', kaikki(files['k'],'k')),
                   ('v', kaikki(files['v'],'v')), ('z', bkrs(files['z']))]
    for source, stream in streams:
        before = count
        for e in stream:
            count += 1
            lang = e.lang
            if source == 'j':
                e.extra = '/'.join(dict.fromkeys(filter(None, (kana(r) for r in e.reading.split(' / ')))))
                e.reading = ' / '.join(dict.fromkeys(r.replace('!', '') for r in e.reading.split(' / ')))
            uid = word_id(e)
            if public and source in ('k','v'):
                # Preserve bookmark IDs, but never ship quotations from third-party works.
                e.example = ''
            if source != lang:
                uid = 'w:ext:' + source + ':' + uid[6:]
            words.append((count,uid,lang,e.text,e.reading,e.meaning,e.ml,e.example,e.han,e.pos,e.extra) + ((e.translation,) if extended else ()))
            forms = e.text.split('/') + (e.han.split('/') if e.han else [])
            aliases = {}
            if e.reading:
                for r in re.split(r'\s*/\s*|[,，;]\s*',e.reading):
                    aliases[fold(r)] = 1
                    if source in ('cedict','canto'):
                        aliases[fold(re.sub('[0-6]', '', r).replace('u:', 'ü'))] = 1
                    if ':' in r:
                        aliases[fold(r.replace('o:', 'ou').replace(':',''))] = 1
                        aliases[fold(r.replace(':',''))] = 1
            if e.extra:
                for r in e.extra.split('/'):
                    aliases[fold(r)] = 1
                    if source in ('cedict','canto'):
                        aliases[fold(re.sub('[0-6]', '', r))] = 1
            chars, keys = set(), set()
            for s in forms:
                glyphs = HAN.findall(s)
                chars.update(glyphs)
                if glyphs and len(glyphs) == len(s):
                    aliases[s] = 0
                    canonical = s.translate(maps[lang])
                    if s != canonical:
                        aliases[canonical] = 0
                    if 1 < len(s) <= 16 and (lang in 'zj' or s in e.han.split('/')):
                        keys.add(canonical)
                else:
                    aliases[fold(s)] = 0
            terms.extend((k, lang, rank, count) for k,rank in aliases.items() if k)
            score = min(len(forms[0]), 100) + (0 if e.reading or lang == 'v' else 200) + (0 if e.ml != 'zh' else 400)
            members.extend((g,lang,score,count) for g in chars)
            candidates.extend((k,lang,count) for k in keys)
            if count % 5000 == 0:
                flush()
            if count % 250000 == 0:
                print(count, round(time.monotonic()-start), 's',flush=True)
        flush()
        print(source, count-before, flush=True)
        if count == before:
            raise ValueError(f'No entries in {files[source]}')
        db.execute('INSERT INTO metadata VALUES(?,?)', (source,compact([files[source].name,count-before])))
        db.commit()


def indexes(db):
    for statement in (
        'CREATE INDEX by_term ON terms(term,lang,rank,id)',
        'CREATE INDEX by_member ON members(g,lang,priority,id)',
        'CREATE INDEX by_uid ON words(uid)',
        'CREATE INDEX by_spelling ON candidates(k,lang,id)',
        "INSERT INTO gloss(gloss) VALUES('rebuild')",
    ):
        print(statement, flush=True)
        db.execute(statement)
        db.commit()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('--stage',choices=['all','index','finish'], default='all')
    parser.add_argument('--output',type=Path,default=LOCAL)
    args = parser.parse_args()
    files = {}
    for lang,pattern in PATTERNS.items():
        matches = sorted(args.directory.glob(pattern))
        if not matches:
            parser.error('Missing input: ' + pattern)
        files[lang] = matches[-1]
    args.output.mkdir(exist_ok=True,parents=True)
    target = args.output/DATABASE.name
    temp = target.with_suffix('.tmp')
    if args.stage == 'all':
        temp.unlink(missing_ok=True)
    elif not temp.exists():
        parser.error('No partial build')
    db = sqlite3.connect(temp)
    try:
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA cache_size=-128000;')
        if args.stage == 'all':
            db.executescript(SCHEMA)
            load_words(db, files)
        if args.stage != 'finish':
            indexes(db)
        from tools.crosslinks import finish
        finish(db, files['u'])
        db.commit()
        if db.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise ValueError('Integrity check failed')
    finally:
        db.close()
    temp.replace(target)
    print(target, flush=True)


if __name__ == '__main__':
    main()
