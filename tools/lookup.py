"""Read-only lookups for the desktop dictionary. Each request owns its connection."""
from functools import lru_cache
import gzip
import json
from pathlib import Path
import re
import sqlite3
from contextlib import ExitStack, closing, contextmanager

from tools.build import fold
from tools.lexicons import HAN

SOURCES = {
    'kolobok': ('Колобок', 'Колобок 1.0.1 · Юрий Катков · Jitendex, JMdict, Tatoeba · русская редакция CC BY-SA 4.0'),
    'z': ('БКРС', 'Локальная выгрузка БКРС · bkrs.info'),
    'j': ('НЯРС', 'Локальная выгрузка НЯРС · nyars.moe/downloads'),
    'k': ('Wiktionary · Korean (Kaikki)', 'English Wiktionary contributors · Kaikki.org · CC BY-SA 4.0 · обработано для Siyu'),
    'v': ('Wiktionary · Vietnamese (Kaikki)', 'English Wiktionary contributors · Kaikki.org · CC BY-SA 4.0 · обработано для Siyu'),
    'cedict': ('CC-CEDICT', 'MDBG · CC BY-SA 4.0 · mdbg.net · кантонские чтения Pleco, CC BY-SA 3.0'),
    'canto': ('CC-Canto', 'Pleco Software · CC BY-SA 3.0 · cc-canto.org'),
    'jmdict': ('JMdict', 'EDRDG · edrdg.org · CC BY-SA 4.0 · старые формы по таблицам kyujipy 0.6.8, MIT, Emmanuel Ternon'),
    'kanjidic': ('KANJIDIC2', 'EDRDG · edrdg.org · CC BY-SA 4.0'),
    'keng': ('kengdic', 'Joe Speigle · github.com/garfieldnate/kengdic · MPL 2.0'),
    'hanjadic': ('hanjadic', 'Архив 2016 · github.com/amadeusine/hanja-dictionary · engdic, nabi, Unihan и NIKL'),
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
                       for k,(name,license) in SOURCES.items() if k in result],
            'names':[name for key,(name,_) in SOURCES.items() if key in result]}


def item(row):
    lang = row['lang']
    parts = row['uid'].split(':')
    key = parts[2] if len(parts)==4 else lang
    source, license = SOURCES[key]
    read = row['reading']
    if key in ('cedict','canto') and row['extra']:
        mandarin = '普通话 ' + read
        cantonese = '粵 ' + row['extra'].replace('/', ' / ')
        read = ' · '.join([mandarin,cantonese] if key=='cedict' else [cantonese,mandarin])
    elif lang=='j' and row['extra']:
        read = row['extra'].replace('/', ' / ')
    elif row['extra']:
        read = row['extra'].replace('/', ' / ') + ' · ' + read
    if lang in ('j','k'):
        pattern = r'[ぁ-ヿー]' if lang=='j' else r'[가-힣]'
        read = ' / '.join(dict.fromkeys(t for t in re.split(r'[/ ·]+',read)
                                        if re.search(pattern,t) and not re.search('[a-zA-Z]',t)))
    result = dict(lang=lang,text=row['text'],reading=read,source=source,license=license,
                han=row['han'],uid=row['uid'],**{row['ml']:row['meaning']})
    if 'translation' in row.keys() and row['translation']:
        result['ru'] = row['translation']
    return result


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


@lru_cache(maxsize=1)
def vietnamese_glosses():
    path = Path(__file__).resolve().parents[1] / 'data' / 'nom.json.gz'
    if not path.exists():
        return {}
    with gzip.open(path, 'rt', encoding='utf-8') as stream:
        senses = json.load(stream)[2]
    result = {}
    for g, readings in senses.items():
        for meanings, _ in readings.values():
            gloss = next((s for s in meanings if not s.lower().startswith('chữ nôm form of ')), None)
            if gloss:
                result[g] = gloss
                break
    return result


def character(body):
    doc = json.loads(body)
    doc['source'], doc['license'] = SOURCES['kanjidic' if doc['id'].startswith('c:kanjidic:') else 'u']
    if not doc.get('en') and not doc.get('ru'):
        doc['en'] = vietnamese_glosses().get(doc.get('head'), '')
        if doc['en']:
            doc['license'] += ' · ' + SOURCES['v'][1]
    return doc


def get(db, uid):
    if uid.startswith('w:ext:'):
        row = db.execute('SELECT * FROM words WHERE uid=?',(uid,)).fetchone()
        return word(row) if row else None
    if uid.startswith('w:shared:'):
        row = db.execute('SELECT * FROM links WHERE k=?',(uid[9:],)).fetchone()
        return linked(db,row) if row else None
    if uid.startswith(('c:unihan:', 'c:kanjidic:')):
        row = db.execute('SELECT body FROM chars WHERE head=?',(uid.rsplit(':',1)[1],)).fetchone()
        if row:
            doc = character(row[0])
            return doc if doc['id']==uid else None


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
    if len(tokens[-1]) >= 3:
        match += '*'
    sql = ('SELECT w.* FROM gloss JOIN words w ON w.id=gloss.rowid WHERE gloss MATCH ?'
           +(' AND w.lang=?' if lang else '')+' LIMIT ?')
    for row in db.execute(sql,[match,*params,limit]):
        yield word(row), 2 if fold(row['meaning'])==q else 3


def allowed(raw,lang):
    if not raw or not lang or re.search('[а-яё]',raw,re.I):
        return True
    scripts = {'j':'ぁ-ヿー','k':'가-힣ㄱ-ㆎᄀ-ᇿ','v':'a-zA-ZÀ-ỹ','z':'a-zA-ZÀ-ǿḀ-ỿㄅ-ㄩˊˋˇ˙0-6'}
    rest = HAN.sub('',raw)
    if lang in ('v','z') and re.search(r'[ぁ-ヿ가-힣ㄱ-ㆎᄀ-ᇿ]',rest):
        return False
    return lang in scripts and not re.search("[^"+scripts[lang]+r"\s'’.-]",rest)


def containing(db, glyphs, lang, limit):
    for g in glyphs:
        for l in lang or 'zjkv':
            for row in db.execute('SELECT w.* FROM members m JOIN words w USING(id) '
                                  'WHERE g=? AND m.lang=? ORDER BY priority,m.id LIMIT ?', (g,l,limit+20 if limit>=0 else -1)):
                if any(g in s and len(s)>1 for s in (row['text']+'/'+row['han']).split('/')):
                    yield word(row)


def find(db, o, context=False):
    limit = min(1000,max(1,int(o.get('limit',31))))
    raw = o.get('q','')[:100]
    q = fold(raw)
    kind, member, lang = o.get('kind'),o.get('member','')[:32],o.get('lang','')
    minimum = int(o.get('min',0))
    if not allowed(raw,lang):
        return []
    hits = {}
    def collect(stream):
        for d,rank in stream:
            if d['id'] not in hits or hits[d['id']]['rank']>rank:
                hits[d['id']] = dict(d,rank=rank)
    if not context and not member and not minimum and kind!='w':
        collect(characters(db,o,q,limit))
    if kind!='c' and not any(o.get(k) for k in ('n','region','part','rad')):
        if not minimum:
            collect(regional(db,q,raw,lang,member,limit))
        if not lang and not context:
            collect(comparisons(db,q,member,minimum,limit))
    return sorted(hits.values(),key=lambda d:d['rank'])[:limit]


@contextmanager
def library(path):
    with ExitStack() as stack:
        paths = [path]
        addon = path.with_name('supplements.db')
        if path.name == 'siyu.db' and addon.is_file():
            paths.append(addon)
        extra = path.with_name('context.db')
        ctx = stack.enter_context(closing(connect(extra))) if path.name=='siyu.db' and extra.exists() else None
        yield Library([stack.enter_context(closing(connect(p))) for p in paths],ctx)


class Library:
    def __init__(self, databases, context=None):
        self.databases = databases
        self.context = context
        self.all = databases + ([context] if context else [])

    def info(self):
        info = metadata(self.databases[0])
        for db in self.databases[1:]:
            addition = metadata(db)
            for key in ('count','shared','sources','names'):
                info[key] += addition[key]
            for key in ('n','rad'):
                info[key] = sorted(set(info[key]+addition[key]))
        if self.context:
            for k,v in self.context.execute('SELECT * FROM metadata'):
                file,count=json.loads(v)
                info['count']+=count
                info['names'].append(SOURCES[k][0])
                info['sources'].append(f'{SOURCES[k][0]} · {count:,} · {file} · {SOURCES[k][1]}')
        return info

    def article(self,terms):
        out = {'bkrs':[], 'definitions':{l:[] for l in 'zjkv'}, 'eumhun':[], 'examples':{l:[] for l in 'zjkv'}, 'syn':[], 'ant':[], 'japanese':[]}
        def put(items,value):
            if value and value not in items:
                items.append(value)
        for text,l in terms[:48]:
            if l not in ('','z','j','k','v') or not text or len(text)>120:
                continue
            if self.context:
                for row in self.context.execute('SELECT * FROM evidence WHERE term=?',(text,)):
                    if l and l!=row['lang']:
                        continue
                    if row['kind']=='ex':
                        put(out['examples'][row['lang']],row['value'])
                    else:
                        put(out[row['kind']],[row['lang'],row['value']])
            for db in self.all:
                for row in db.execute('SELECT w.* FROM terms t JOIN words w USING(id) WHERE t.term=? AND t.rank=0',(fold(text),)):
                    lang=row['lang']
                    if l and lang!=l:
                        continue
                    if not l and text in (row['text']+'/'+row['han']).split('/'):
                        info=item(row)
                        meaning=info.get('ru') or info.get('en') or info.get('zh')
                        if meaning:
                            put(out['definitions'][lang],[info['source'],row['text'],info['reading'],meaning])
                        if lang=='k' and row['text']==text:
                            for pair in re.split(r'[,/]',row['reading']):
                                m=re.fullmatch(r'([가-힣 ]+)\s+([가-힣])',pair.strip())
                                if m:
                                    put(out['eumhun'],[m[1],m[2]])
                    if db is self.context and lang=='j':
                        put(out['japanese'],[row['text'],row['reading'],row['meaning'],row['uid']])
                    if db is self.databases[0] and lang=='z':
                        put(out['bkrs'],[row['text'],row['reading'],row['meaning']])
                        for tag,other in re.findall(r'(?<!\w)(ант\.|син\.|антоним|синоним|近义词|反义词|同义词)\s*[:：]?\s*([一-鿿]+)',row['meaning'],re.I):
                            relation='ant' if tag.lower().startswith(('ант','反')) else 'syn'
                            put(out[relation],['z',other])
                    for s in row['example'].splitlines():
                        put(out['examples'][lang],s)
        return out

    def enrich(self, doc):
        if len(self.databases)<2:
            return doc
        db = self.databases[1]
        for i in doc.get('items',[]):
            lang, text = i['lang'], i['text']
            if lang not in ('k','v'):
                continue
            row = db.execute('SELECT * FROM sounds WHERE uid=?',(i['uid'],)).fetchone()
            if row:
                i['han'] = row['han']
                i['ipa'] = row['ipa']
            elif i['han']:
                # Transfer pronunciation only on an exact match of both scripts.
                sound = db.execute('SELECT reading,ipa FROM sounds WHERE lang=? AND text=? AND han=? '
                                   "AND ipa!='' LIMIT 1",(lang,text,i['han'])).fetchone()
                if sound:
                    i['reading'], i['ipa'] = sound
            if not i['reading'] and HAN.search(text):
                forms = [r[0] for r in db.execute('SELECT DISTINCT text FROM sounds WHERE lang=? AND han=? LIMIT 2',
                                                  (lang,text))]
                if len(forms)==1:
                    i['reading'] = forms[0]
        return doc

    def search(self, options):
        hits = {}
        for index, db in enumerate(self.all):
            if db is self.context and options.get('lang') not in ('j',None,''):
                continue
            for doc in find(db,options,db is self.context):
                key = doc['id']
                if index and key.startswith('w:shared:'):
                    # Resolve a bookmark to the same set of entries as its preview.
                    doc['id'] = 'w:shared:extra:' + doc['base']
                if key not in hits or doc['rank'] < hits[key]['rank']:
                    hits[key] = doc
        limit = min(1000,max(1,int(options.get('limit',31))))
        # Prioritize the character itself, but preserve dictionary order for readings.
        ordered = sorted(hits.values(), key=lambda d: (d['rank'], d['rank']==0 and d['kind']!='c'))
        q,lang=options.get('q',''),options.get('lang','')
        if (q and allowed(q,lang) and options.get('kind')!='c' and
                not any(options.get(k) for k in ('member','min','n','part','rad','region'))):
            glyphs = q if HAN.fullmatch(q) else options.get('readGlyphs','')[:12]
            if glyphs:
                from itertools import zip_longest
                streams=[containing(db,g,l,limit) for g in dict.fromkeys(glyphs)
                         for l in lang or 'zjkv' for db in self.all if db!=self.context or l=='j']
                more={}
                for group in zip_longest(*streams):
                    for d in group:
                        if d:
                            more[d['id']]=dict(d,rank=1)
                    if len(more)>=limit:
                        break
                cut=max(2,min(6,limit//3))
                first=list(more.values())[:max(2,limit//3)]
                merged={}
                for d in ordered[:cut]+first+ordered[cut:]+list(more.values()):
                    merged.setdefault(d['id'],d)
                ordered=list(merged.values())
        return [self.enrich(d) for d in ordered[:limit]]

    def scan(self, o):
        """Continue a ranked preview with an uncapped read-only cursor."""
        raw=o.get('q','')[:100]
        q,lang=fold(raw),o.get('lang','')
        kind,minimum=o.get('kind'),int(o.get('min',0))
        member=o.get('member','')[:32]
        if not allowed(raw,lang) or o.get('part'):
            return
        shape=any(o.get(k) for k in ('n','region','rad'))
        for index,db in enumerate(self.all):
            if kind!='w' and not minimum and not member and db!=self.context:
                for d,_ in characters(db,o,q,-1):
                    yield d
            if kind=='c' or shape:
                continue
            if not minimum and (db!=self.context or lang in ('','j')):
                if q and not member:
                    glyphs=raw if HAN.fullmatch(raw) else o.get('readGlyphs','')
                    yield from containing(db,glyphs,lang,-1)
                for d,_ in regional(db,q,raw,lang,member,-1):
                    yield d
            if not lang and db!=self.context:
                for d,_ in comparisons(db,q,member,minimum,-1):
                    if index:
                        d['id']='w:shared:extra:'+d['base']
                    yield d

    def fetch(self, uid):
        if uid.startswith('w:shared:extra:'):
            if len(self.databases) < 2:
                return None
            doc = get(self.databases[1], 'w:shared:' + uid.removeprefix('w:shared:extra:'))
            if doc:
                doc['id'] = uid
                return self.enrich(doc)
            return None
        for db in self.all:
            doc = get(db,uid)
            if doc:
                return self.enrich(doc)
