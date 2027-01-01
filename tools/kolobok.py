"""Import the supplied unencrypted MDict 2.0 edition and structured usage data."""
import argparse
from contextlib import closing
import html
import json
from pathlib import Path
import re
import sqlite3
import struct
import zipfile
import zlib

from tools import index_local as idx
from tools.lexicons import Entry, unique


def records(stream):
    def number():
        return int.from_bytes(stream.read(4), 'big')
    header = stream.read(number()).decode('utf-16le')
    if 'Encrypted="No"' not in header or 'RequiredEngineVersion="2.0"' not in header:
        raise ValueError('Expected Kolobok MDX 2.0')
    stream.read(4)
    _, count, _, info, keys = struct.unpack('>5Q',stream.read(40))
    stream.read(4+info+keys)
    blocks, total, length, _ = struct.unpack('>4Q',stream.read(32))
    if total!=count or length!=blocks*16:
        raise ValueError('Invalid record table')
    tail = b''
    for size, raw in struct.iter_unpack('>QQ',stream.read(length)):
        block = stream.read(size)
        data = zlib.decompress(block[8:]) if block[:4]==b'\x02\0\0\0' else block[8:]
        if len(data)!=raw or zlib.adler32(data)!=int.from_bytes(block[4:8],'big'):
            raise ValueError('Damaged MDX record')
        *rows, tail = (tail+data).split(b'\0')
        for row in rows:
            if b'jr-variant' in row:
                yield row.decode()
    if tail.strip():
        raise ValueError('Truncated MDX')


def clean(value):
    return html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<rt>.*?</rt>', '', value))).strip()


def variants(article):
    for block in article.split('<section class="jr-variant">')[1:]:
        block = block.partition('</section>')[0]
        def fields(cls, tag):
            return re.findall(fr'class="{cls}"[^>]*>(.*?)</{tag}>',block,re.S)
        head = fields('jr-expression','span')
        if not head:
            continue
        text = clean(head[0])
        reading = unique((clean(r).strip('【】') for r in fields('jr-reading','span')))
        meanings = [unique(map(clean,re.findall(r'<li[^>]*>(.*?)</li>',ul,re.S)), '; ')
                    for ul in fields('sc-glossary','ul')]
        if not any(meanings):
            meanings = ['См. '+clean(v).lstrip('⟶') for v in fields('sc-redirect-glossary','div')]
        if not any(meanings):
            meanings = [clean(note) for note in fields('sc-sense-note-content','span')]
        if not text:
            continue
        examples = unique((' — '.join(map(clean,pair)) for pair in zip(
            fields('sc-example-sentence-a','div'), fields('sc-example-sentence-b','div'))),'\n')
        ant = [clean(a) for part in fields('sc-antonym-content','div')
               for a in re.findall(r'<a [^>]+>(.*?)</a>',part)]
        yield Entry('j',text,reading,unique(meanings,'\n'),'ru',examples), ant


def entries(archive,db):
    with zipfile.ZipFile(archive) as z, z.open(next(n for n in z.namelist() if n.endswith('.mdx'))) as stream:
        for article in records(stream):
            for entry, antonyms in variants(article):
                for other in antonyms:
                    db.executemany("INSERT INTO evidence VALUES('j',?,'ant',?)",
                                   [(entry.text,other),(other,entry.text)])
                yield entry


def evidence(path,lang,public=False):
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            doc=json.loads(line)
            if doc.get('lang_code')!={'v':'vi','k':'ko'}[lang]:
                continue
            word=doc['word']
            for sense in [doc,*doc.get('senses',[])]:
                for kind,field in [('syn','synonyms'),('ant','antonyms')]:
                    for link in sense.get(field,[]):
                        if link.get('word'):
                            yield lang,word,kind,link['word']
                            yield lang,link['word'],kind,word
                for ex in sense.get('examples',[]):
                    if public and (ex.get('type')!='example' or ex.get('ref')):
                        continue
                    if ex.get('text'):
                        yield lang,word,'ex',unique([ex['text'],ex.get('english') or ex.get('translation')],' — ')


def build(directory,local,kaikki=None,*,public=False):
    kaikki=kaikki or directory
    archive=None if public else next(directory.glob('jp-ru-kolobok-*-mdict.zip'),None)
    inputs={k:kaikki/p for k,p in idx.PATTERNS.items() if k in ('k','v') and (kaikki/p).exists()}
    if not archive and not inputs:
        return
    local.mkdir(parents=True,exist_ok=True)
    target=local/'context.db'
    temp=target.with_suffix('.tmp')
    temp.unlink(missing_ok=True)
    with closing(sqlite3.connect(temp)) as db:
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;'+idx.SCHEMA)
        db.executescript('CREATE TABLE evidence(lang TEXT,term TEXT,kind TEXT,value TEXT);'
                         'ALTER TABLE words ADD COLUMN translation TEXT;')
        if archive:
            idx.load_words(db,{'kolobok':archive},[('kolobok',entries(archive,db))])
        for lang,path in inputs.items():
            db.executemany('INSERT INTO evidence VALUES(?,?,?,?)',evidence(path,lang,public))
        if target.exists() and archive and len(inputs)<2:
            db.execute('ATTACH DATABASE ? AS prev',(str(target),))
            for lang in set('kv')-inputs.keys():
                db.execute('INSERT INTO evidence SELECT * FROM prev.evidence WHERE lang=?',(lang,))
        db.execute('CREATE INDEX by_term_evidence ON evidence(term,lang)')
        idx.indexes(db)
        print(db.execute('SELECT count(*),sum(example!="") FROM words').fetchone(),
              db.execute('SELECT kind,count(*) FROM evidence GROUP BY kind').fetchall())
        if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':
            raise ValueError('Index failed verification')
    temp.replace(target)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('--output',type=Path,default=idx.LOCAL)
    args=parser.parse_args()
    build(args.directory,args.output)
