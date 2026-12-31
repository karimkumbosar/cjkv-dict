"""Build the SQLite dictionary, the Flutter view and a standalone HTML copy."""
import argparse
import json
import re
import sqlite3
import unicodedata as ud
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
ASSETS = ROOT / 'mobile/assets'
WEB = ASSETS / 'web'
RADICALS = ('一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又口囗土士夂夊夕大女子宀寸小尢尸屮山巛工己巾干幺广廴廾弋弓彐彡彳'
            '心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾'
            '見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里金長門阜隶隹雨靑非面革韋韭音頁風飛食首香馬骨高髟鬥鬯鬲鬼魚鳥鹵鹿麥麻黃黍黑黹黽鼎鼓鼠鼻齊齒龍龜龠')
assert len(RADICALS) == 214
ALT = dict(zip('龙竜风车门马鱼鸟讠见爫乛', '龍龍風車門馬魚鳥言見爪乙'))
REGIONS = 'cthjokvn'
LANGS = 'zjkv'
SOURCE = 'Стартовая подборка 四语 · 1.0'


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def fold(value):
    out = []
    for c in ud.normalize('NFC', value.lower()):
        if c.isspace() or c in "-'’":
            continue
        base = ud.normalize('NFD', c)[0]
        if 'a' <= base <= 'z':
            c = base
        elif 'ァ' <= c <= 'ヶ':
            c = chr(ord(c) - 96)
        out.append(c)
    return ''.join(out).replace('đ', 'd').replace('ё', 'е')


def rows(name):
    for line in (DATA / name).read_text(encoding='utf-8-sig').splitlines():
        if line.strip() and not line.startswith('#'):
            yield line.split('|')


def load_senses():
    senses = {}
    for head, meaning, *pairs in rows('examples.tsv'):
        if not pairs or len(pairs) % 2:
            raise ValueError(f'Incomplete example for {head}')
        examples = []
        for raw, translation in zip(pairs[::2], pairs[1::2]):
            lang, text = raw[0], raw[1:]
            if lang not in LANGS or not text or not translation:
                raise ValueError(f'Invalid example for {head}')
            examples.append(dict(lang=lang, forms=text.split('/'), translation=translation))
        senses.setdefault(head, []).append(dict(meaning=meaning, examples=examples))
    return senses


def starter():
    senses = load_senses()
    paths = json.loads((DATA / 'strokes.json').read_text(encoding='utf8'))
    for spec, ru, en, *read in rows('characters.tsv'):
        assert len(read) == 4, spec
        forms = []
        for f in spec.split():
            g, regions, strokes, key, *parts = f.split(':')
            for region in regions:
                n = int(strokes)
                if (g == '骨' and region != 'c') or (g == '漢' and region != 'j'):
                    n += 1
                if g == '花' and region in 'thkv':
                    n = 8
                if g == '茶' and region in 'thkv':
                    n = 10
                keys = [[k, RADICALS.index(ALT.get(k,k)) + 1, 'Региональная форма'] for k in key]
                if g == '竜':
                    keys.append(['立', 117, 'Канси · 漢典'])
                forms.append(dict(g=g, r=region, n=n, keys=keys, parts=''.join(parts)))
        yield dict(id='c:'+forms[0]['g'], kind='c', ru=ru, en=en, read=read,
                   forms=forms, senses=senses.pop(forms[0]['g']), paths={f['g']: paths[f['g']] for f in forms if f['g'] in paths},
                   source=SOURCE)
    if senses:
        raise ValueError(f"Unknown examples: {list(senses)}")
    for base, ru, en, zh, ja, ko, vi, status, note in rows('words.tsv'):
        items = []
        for lang, entry in zip(LANGS, [zh,ja,ko,vi]):
            if not entry:
                continue
            spelling, _, reading = entry.partition(' ')
            items.append(dict(lang=lang, text=spelling.replace('_',' '), reading=reading))
        gloss = {
            '學生':['учащийся, студент','учащийся, студент','учащийся, студент','школьник'],
            '小心':['осторожно','робость','робость',''],
            '先生':['господин','учитель, наставник','учитель','господин'],
            '東西':['восток и запад, вещь','восток и запад','восток и запад','восток и запад'],
            '花火':['огненные искры','фейерверк','',''],
            '漢語':['китайский язык','китайская лексика','китайский язык','китайский язык'],
        }.get(base)
        for i in items:
            if i['lang'] in ('k','v'):
                i['han'] = base
            i['gloss'] = gloss[LANGS.index(i['lang'])] if gloss else ru
        yield dict(id='w:'+base, kind='w', base=base, ru=ru, en=en, items=items,
                   status=status, note=note, pos='существительное' if base not in ['小心','上學'] else '',source=SOURCE)


def prepare(d):
    terms = {}
    def add(s, weight):
        k = fold(s)
        if k:
            terms[k] = min(weight, terms.get(k, 100))
    if d['kind'] == 'c':
        for f in d['forms']:
            add(f['g'], 0 if f['g']==d.get('head',f['g']) else 1)
        d['langs'] = ''.join(l for l,r in zip(LANGS,d['read']) if r)
        for reading in d['read']:
            for t in re.split(r'[\s·,、;]+', reading):
                add(t, 1)
    else:
        add(d['base'],0)
        d['langs'] = ''.join(i['lang'] for i in d['items'])
        for i in d['items']:
            for s in i['text'].split('/'):
                add(s,0)
            add(i['reading'],1)
            for s in i['reading'].split():
                add(s,1)
        d['members'] = ''.join(dict.fromkeys(c for c in d['base']+''.join(i['text'] for i in d['items'])
                                               if ud.name(c,'').startswith('CJK ')))
    for gloss in [d.get('ru',''),d.get('en','')]+[i.get('gloss','') for i in d.get('items',[])]:
        add(gloss,2)
        for t in re.findall(r'\w+',gloss):
            add(t,2)
    for alt in d.get('aliases',[]):
        add(alt,1)
    d['terms'] = terms
    return d


SCHEMA = """
CREATE TABLE records(id TEXT PRIMARY KEY,kind TEXT,langs TEXT,body TEXT);
CREATE TABLE terms(term TEXT,id TEXT,rank INTEGER,PRIMARY KEY(term,id)) WITHOUT ROWID;
CREATE TABLE members(g TEXT,id TEXT,PRIMARY KEY(g,id)) WITHOUT ROWID;
CREATE TABLE forms(id TEXT,g TEXT,region TEXT,strokes INTEGER,radical TEXT,num INTEGER,parts TEXT,system TEXT);
CREATE INDEX by_radical ON forms(radical,strokes,region);
CREATE INDEX by_form ON forms(g,region);
CREATE INDEX by_id ON forms(id);
CREATE VIRTUAL TABLE translations USING fts5(id UNINDEXED,ru,en);
PRAGMA user_version=1;
"""


def insert(db, d):
    db.execute("INSERT INTO records VALUES (?,?,?,?)",(d['id'],d['kind'],d['langs'],compact(d)))
    db.executemany("INSERT INTO terms VALUES (?,?,?)",[(k,d['id'],v) for k,v in d['terms'].items()])
    db.executemany("INSERT INTO members VALUES (?,?)", [(g,d['id']) for g in d.get('members','')])
    db.execute("INSERT INTO translations VALUES (?,?,?)",(d['id'],d['ru'],d['en']))
    for f in d.get('forms',[]):
        for key,num,system in f['keys'] or [('',0,'')]:
            db.execute("INSERT INTO forms VALUES (?,?,?,?,?,?,?,?)",
                       (d['id'], f['g'],f['r'],f['n'],key,num,f['parts'],system))


def link_words(db):
    """Match only documented Han spellings. Never infer characters from sound."""
    variants = {}
    for d in starter():
        if d['kind']=='c':
            for f in d['forms']:
                variants.setdefault(f['g'],set()).add(d['forms'][0]['g'])
    canonical = {k:next(iter(v)) for k,v in variants.items() if len(v)==1}
    db.execute('CREATE TEMP TABLE candidates(k TEXT,id TEXT,lang TEXT)')
    for uid, body in db.execute("SELECT id,body FROM records WHERE kind='w' AND length(langs)=1"):
        d=json.loads(body)
        item=d['items'][0]
        spellings={d['base']}
        if item['lang'] in 'zj':
            spellings.update(item['text'].split('/'))
        keys={''.join(canonical.get(c,c) for c in w) for w in spellings
              if w and all(ud.name(c,'').startswith('CJK ') for c in w)}
        db.executemany('INSERT INTO candidates VALUES (?,?,?)',((k,uid,item['lang']) for k in keys))
    db.execute('CREATE INDEX by_key ON candidates(k)')
    # Ambiguous entries remain separate. Only unique per-language matches are compared.
    for k, in db.execute('SELECT k FROM candidates GROUP BY k HAVING count(DISTINCT lang)>1 AND count(*)=count(DISTINCT lang)'):
        docs = [json.loads(x[0]) for x in db.execute(
            'SELECT body FROM candidates JOIN records USING(id) WHERE k=? ORDER BY lang',(k,))]
        items=[dict(d['items'][0],source=d['source'],license=d['license']) for d in docs]
        yield prepare(dict(id='w:link:'+k,kind='w',base=k,ru='',en='',items=items,
                          status='unknown',note='Совпадение написаний. Значения требуют проверки.',
                          pos='',source='Сопоставление по написанию',license='Условия указаны для каждой статьи.'))


def build_db(path, records, preview=None):
    temp = path.with_suffix('.tmp')
    temp.unlink(missing_ok=True)
    db = sqlite3.connect(temp)
    try:
        db.executescript(SCHEMA)
        for d in records:
            insert(db,d)
        for link in link_words(db):
            insert(db,link)
            if preview is not None:
                preview.append(link)
        db.commit()
        assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        print('SQLite records:', db.execute('select count(*) from records').fetchone()[0])
    finally:
        db.close()
    temp.replace(path)


def render(records):
    page = (WEB/'index.html').read_text(encoding='utf8')
    for key, name in [('STYLE','style.css'),('SCRIPT','app.js'),('FOLIO_SCRIPT','folio.js'),('FOLIO_STYLE','folio.css'),('ART','landscape.svg'),('THEME_STYLE','themes.css'),('THEME_SCRIPT','themes.js')]:
        page = page.replace('@@'+key+'@@',(WEB/name).read_text(encoding='utf8'))
    motifs = ('common','china','japan','korea','viet')
    page = page.replace('@@MOTIFS@@','\n'.join((WEB/'art'/f'{name}.svg').read_text(encoding='utf8') for name in motifs))
    page = page.replace('@@READINGS@@',(WEB/'readings.js').read_text(encoding='utf8'))
    import base64
    page = page.replace('@@RADICALS@@', RADICALS)
    page = page.replace('@@UNICODE_LICENSE@@',(DATA/'LICENSE.unicode').read_text(encoding='utf8'))
    page = page.replace('@@STRUCTURES@@',(WEB/'structures.js').read_text(encoding='utf8'))
    page = page.replace('@@NOM_SCRIPT@@',(WEB/'nom.js').read_text(encoding='utf8'))
    page = page.replace('@@NOM_DATA@@',base64.b64encode((DATA/'nom.json.gz').read_bytes()).decode())
    page = page.replace('@@GLYPHS@@',base64.b64encode((DATA/'glyphs.json.gz').read_bytes()).decode())
    (ASSETS/'view.html').write_text(page.replace('@@DB@@','null'),encoding='utf8')
    data = compact(records).replace('<',r'\u003c')
    (ROOT/'Siyu.html').write_text(page.replace('@@DB@@',data),encoding='utf8')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--imports',type=Path,help='Directory of local dictionary files')
    parser.add_argument('--preview-all',action='store_true',help='Embed imports in HTML too (small inputs only)')
    args = parser.parse_args()
    base = list(map(prepare,starter()))
    records = base
    if args.imports:
        from importers import read_imports
        from itertools import chain
        records = chain(base, map(prepare,read_imports(args.imports, RADICALS)))
        if args.preview_all:
            records = base = list(records)
    build_db(ASSETS/'dictionary.db', records, base if args.preview_all else None)
    render(base)


if __name__ == '__main__':
    main()
