"""Read-only lookups for the desktop dictionary. Each request owns its connection."""
import json
import re
import sqlite3

from tools.build import fold
from tools.lexicons import HAN

SOURCES = {
    'z': ('БКРС', 'Локальная выгрузка БКРС · bkrs.info'),
    'j': ('НЯРС', 'Локальная выгрузка НЯРС · nyars.moe/downloads'),
    'k': ('Kaikki · Korean', 'English Wiktionary contributors · Kaikki.org · CC BY-SA 4.0 · обработано для Siyu'),
    'v': ('Kaikki · Vietnamese', 'English Wiktionary contributors · Kaikki.org · CC BY-SA 4.0 · обработано для Siyu'),
    'u': ('Unicode · Unihan', 'Unicode, Inc. · Unicode License v3 · unicode.org/license.txt')
}


def connect(path):
    db = sqlite3.connect(path.resolve().as_uri()+'?mode=ro', uri=True)
    db.row_factory = sqlite3.Row
    return db


def metadata(db):
    result = {k:json.loads(v) for k,v in db.execute('SELECT * FROM metadata')}
    return {'count':sum(v[1] for v in result.values()), 'shared':result['links'][1],
            'rad':[r[0] for r in db.execute('SELECT DISTINCT radical FROM cforms')],
            'n':[r[0] for r in db.execute('SELECT DISTINCT strokes FROM cforms')],
            'sources':[f'{name} · {result[k][1]:,} · {result[k][0]} · {license}'
                       for k,(name,license) in SOURCES.items()]}


def item(row):
    lang = row['lang']
    source, license = SOURCES[lang]
    read = row['reading']
    if row['extra']:
        read = row['extra'].replace('/', ' / ') + ' · ' + read
    return dict(lang=lang,text=row['text'],reading=read,source=source,license=license,
                han=row['han'],uid=row['uid'],**{row['ml']:row['meaning']})


def word(row):
    i = item(row)
    return dict(id=row['uid'],kind='w',langs=i['lang'],base=row['text'].split('/')[0],items=[i],
                ru=i.get('ru',''),en=i.get('en',''),zh=i.get('zh',''),example=row['example'],
                source=i['source'],license=i['license'],pos=row['pos'],status='unknown')


def linked(db, row):
    items = [item(db.execute('SELECT * FROM words WHERE id=?',(uid,)).fetchone())
             for uid in row['ids'].split(',')]
    return dict(id='w:shared:'+row['k'],kind='w',base=row['k'],langs=row['langs'],items=items,
                status='unknown',note='Совпадают написания. Значения в языках могут различаться.',
                source='Сопоставление по написанию',license='Источники указаны у каждого языка.')


def character(body):
    return dict(json.loads(body),source=SOURCES['u'][0],license=SOURCES['u'][1])


def get(db, uid):
    if uid.startswith('w:ext:'):
        row = db.execute('SELECT * FROM words WHERE uid=?',(uid,)).fetchone()
        return word(row) if row else None
    if uid.startswith('w:shared:'):
        row = db.execute('SELECT * FROM links WHERE k=?',(uid[9:],)).fetchone()
        return linked(db,row) if row else None
    if uid.startswith('c:unihan:'):
        row = db.execute('SELECT body FROM chars WHERE head=?',(uid[9:],)).fetchone()
        return character(row[0]) if row else None


def decorate(docs, translator, translate=False, preview=False):
    items = [obj for d in docs for obj in [d, *d.get('items', [])] if obj.get('en') and not obj.get('ru')]
    texts = list(dict.fromkeys(i['en'] for i in items))
    cache = translator.cached(texts)
    if translate:
        for text in texts:
            if text not in cache:
                cache[text] = translator.translate(text)
    for i in items:
        if i['en'] in cache:
            i.update(ru=cache[i['en']], machine=True)
    if preview:
        for d in docs:
            d.pop('example',None)
            for i in [d, *d.get('items',[])]:
                for k in ('ru','en','zh'):
                    if k in i:
                        i[k] = i[k][:220]
    return docs


def characters(db, o, q, limit):
    if o.get('part') or (len(q)>1 and HAN.search(q)):
        return
    params, conditions = [], []
    def add(condition, val):
        if val:
            conditions.append(condition)
            params.append(val)
    add('instr(c.langs,?)',o.get('lang'))
    add('f.radical=?',o.get('rad'))
    add('f.region=?',o.get('region'))
    add('f.strokes=?',o.get('n'))
    table = 'chars c'
    if any(o.get(k) for k in ('rad','region','n')):
        table += ' JOIN cforms f USING(head)'
        if HAN.fullmatch(q):
            add('f.g=?',q)
    if q:
        table += ' JOIN cterms t USING(head)'
        add('t.term=?',q)
    where = ' WHERE '+' AND '.join(conditions) if conditions else ''
    sql = 'SELECT DISTINCT c.head,c.body FROM '+table+where+' LIMIT ?'
    for head,body in db.execute(sql,params+[limit]):
        yield character(body), 0 if head==q or not q else 1


def comparisons(db, q, member, minimum, limit):
    size = max(2,minimum)
    if member:
        for g in dict.fromkeys(member):
            for row in db.execute('SELECT * FROM lmembers JOIN links USING(k) WHERE g=? AND n>=? '
                                  'ORDER BY n DESC,k LIMIT ?', (g,size,limit)):
                yield linked(db,row), 0
    elif q:
        condition = 'term=?' if not minimum else 'term>=? AND term<?'
        args = [q] if not minimum else [q,q+chr(0x10ffff)]
        for row in db.execute('SELECT * FROM lterms JOIN links USING(k) WHERE '+condition+
                              ' AND length(langs)>=? ORDER BY term,rank LIMIT ?', args+[size,limit]):
            yield linked(db,row), row['rank'] if row['term']==q else 4
    elif minimum:
        for row in db.execute('SELECT * FROM links WHERE length(langs)>=? LIMIT ?', (size,limit)):
            yield linked(db,row), 0


def regional(db, q, raw, lang, member, limit):
    if member:
        for g in dict.fromkeys(member):
            for row in db.execute('SELECT w.* FROM members m JOIN words w USING(id) '
                                  'WHERE g=? AND m.lang=? ORDER BY priority,m.id LIMIT ?', (g,lang,limit)):
                yield word(row), 0
        return
    where = ' AND t.lang=?' if lang else ''
    params = [lang] if lang else []
    if not q:
        for row in db.execute('SELECT * FROM words '+('WHERE lang=? ' if lang else '')+'LIMIT ?',params+[limit]):
            yield word(row), 0
        return
    sql = ('SELECT w.*,t.term,t.rank FROM terms t JOIN words w USING(id) '
           'WHERE term>=? AND term<?'+where+' ORDER BY term,t.lang,t.rank,t.id LIMIT ?')
    for row in db.execute(sql, [q,q+chr(0x10ffff),*params,limit]):
        yield word(row), row['rank'] if row['term']==q else 4
    tokens = re.findall(r'[а-яёa-z0-9]+',raw.lower())
    if not tokens or HAN.search(raw) or len(q)<2:
        return
    match = ' AND '.join('"'+s+'"' for s in tokens)
    sql = ('SELECT w.* FROM gloss JOIN words w ON w.id=gloss.rowid WHERE gloss MATCH ?'
           +(' AND w.lang=?' if lang else '')+' LIMIT ?')
    for row in db.execute(sql,[match,*params,limit]):
        yield word(row), 2 if fold(row['meaning'])==q else 3


def find(db, o):
    limit = min(1000,max(1,int(o.get('limit',31))))
    raw = o.get('q','')[:100]
    q = fold(raw)
    kind, member, lang = o.get('kind'),o.get('member','')[:32],o.get('lang','')
    minimum = int(o.get('min',0))
    hits = {}
    def collect(stream):
        for d,rank in stream:
            if d['id'] not in hits or hits[d['id']]['rank']>rank:
                hits[d['id']] = dict(d,rank=rank)
    if not member and not minimum and kind!='w':
        collect(characters(db,o,q,limit))
    if kind!='c' and not any(o.get(k) for k in ('n','region','part','rad')):
        if not minimum:
            collect(regional(db,q,raw,lang,member,limit))
        if not lang:
            collect(comparisons(db,q,member,minimum,limit))
    return sorted(hits.values(),key=lambda d:d['rank'])[:limit]
