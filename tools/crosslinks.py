"""Derived character and shared-word indices for the private desktop database."""
import re
from tools import build, importers


def index_characters(db, path, records=None):
    known = {f['g'] for d in build.starter() for f in d.get('forms', [])}
    count = 0
    source = 'u' if records is None else 'kanjidic'
    if records is None:
        records = importers.unihan(path, build.RADICALS)
    for d in records:
        if source == 'u' and d['head'] in known:
            continue
        count += 1
        build.prepare(d)
        terms = d.pop('terms')
        db.execute('INSERT INTO chars VALUES (?,?,?)', (d['head'],d['langs'],build.compact(d)))
        db.executemany('INSERT INTO cterms VALUES (?,?,?)',
                       ((k, rank, d['head']) for k,rank in terms.items()))
        for f in d['forms']:
            for key, *_ in f['keys'] or [('',)]:
                db.execute('INSERT INTO cforms VALUES (?,?,?,?,?)', (d['head'],f['g'],key,f['n'],f['r']))
    db.execute('INSERT OR REPLACE INTO metadata VALUES (?,?)', (source,build.compact([path.name,count])))
    print(source, count, flush=True)


def index_links(db):
    # Discard ambiguous readings/spellings in each language, never pick a homophone.
    # Only candidates with a non-Chinese entry can produce a cross-language link.
    db.execute('CREATE TEMP TABLE roots(k TEXT PRIMARY KEY) WITHOUT ROWID')
    db.execute("INSERT OR IGNORE INTO roots SELECT k FROM candidates WHERE lang!='z'")
    query = """
    SELECT roots.k AS k, lang, group_concat(id) AS ids
    FROM roots CROSS JOIN candidates USING(k) GROUP BY roots.k,lang ORDER BY roots.k"""
    def matches():
        from itertools import groupby
        for key, group in groupby(db.execute(query),key=lambda row:row[0]):
            selected = {}
            for _, lang, ids in group:
                if ',' not in ids:
                    selected[lang] = ids
                elif lang == 'k':
                    # The hanja entry often explicitly names the standard hangul form.
                    refs = {s for (s,) in db.execute(
                        "SELECT reading FROM words JOIN terms USING(id) "
                        "WHERE term=? AND words.lang='k' AND text=?", (key,key))
                            for s in s.split(' / ') if re.fullmatch('[가-힣]+',s)}
                    exact = [uid for uid in ids.split(',') if db.execute(
                        'SELECT text FROM words WHERE id=?',(uid,)).fetchone()[0] in refs]
                    if len(exact)==1:
                        selected[lang]=exact[0]
            if len(selected)>=2:
                yield key,''.join(selected),','.join(selected.values())
    count = 0
    for k, langs, ids in matches():
        rows = list(db.execute('SELECT text,reading,meaning,han,extra FROM words WHERE id IN ('
                               + ','.join('?'*len(langs)) + ')', ids.split(',')))
        terms = {k:0}
        members = set(k)
        for text,reading,meaning,han,extra in rows:
            for s in (text+'/'+han).split('/'):
                if s:
                    terms[build.fold(s)] = 0
                    members.update(c for c in s if '\u3400' <= c <= '\u9fff' or ord(c) >= 0x20000)
            for s in (reading+'/'+extra).split('/'):
                if s:
                    terms.setdefault(build.fold(s),1)
            for s in re.findall(r'[а-яА-ЯёЁa-zA-Z]+',meaning):
                terms.setdefault(build.fold(s),2)
        count += 1
        db.execute('INSERT INTO links VALUES (?,?,?)',(k,langs,ids))
        db.executemany('INSERT INTO lterms VALUES (?,?,?)',((t,r,k) for t,r in terms.items() if t))
        db.executemany('INSERT INTO lmembers VALUES (?,?,?)',((g,len(langs),k) for g in members))
    print('Shared', count, flush=True)
    db.execute('INSERT OR REPLACE INTO metadata VALUES (?,?)', ('links',build.compact(['Сопоставления',count])))


def finish(db, path, records=None):
    db.executescript("""
    DROP TABLE IF EXISTS links;
    DROP TABLE IF EXISTS lterms;
    DROP TABLE IF EXISTS lmembers;
    DROP TABLE IF EXISTS chars;
    DROP TABLE IF EXISTS cterms;
    DROP TABLE IF EXISTS cforms;
    CREATE TABLE links(k TEXT PRIMARY KEY, langs TEXT, ids TEXT);
    CREATE TABLE lterms(term TEXT, rank INTEGER, k TEXT);
    CREATE TABLE lmembers(g TEXT, n INTEGER, k TEXT);
    CREATE TABLE chars(head TEXT PRIMARY KEY, langs TEXT, body TEXT);
    CREATE TABLE cterms(term TEXT, rank INTEGER, head TEXT);
    CREATE TABLE cforms(head TEXT, g TEXT, radical TEXT, strokes INTEGER, region TEXT);
    """)
    index_links(db)
    index_characters(db, path, records)
    db.executescript("""
    CREATE INDEX by_lterm ON lterms(term,rank,k);
    CREATE INDEX by_lmember ON lmembers(g,n DESC,k);
    CREATE INDEX by_cterm ON cterms(term,rank,head);
    CREATE INDEX by_cform ON cforms(head,g);
    CREATE INDEX by_key ON cforms(radical,strokes,region);
    CREATE INDEX by_strokes ON cforms(strokes);
    CREATE INDEX by_region ON cforms(region);
    CREATE INDEX by_language ON words(lang,id);
    PRAGMA user_version=1;
    """)
