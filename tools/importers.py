"""Import local datasets. Never download or redistribute files implicitly."""
import csv
import gzip
from hashlib import sha256
import io
import json
import re
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path


def word(uid, base, lang, text, reading, en='', ru='', pos='', note='', example=''):
    item = dict(lang=lang,text=text,reading=reading,gloss=ru or en)
    return dict(id='w:'+uid,base=base,kind='w',items=[item],en=en,ru=ru,
                status='unknown',pos=pos,note=note,example=example)


def cedict(lines):
    pattern = re.compile(r'^(\S+) (\S+) \[([^]]*)\] /(.+)/$')
    seen=set()
    for line in lines:
        m = pattern.match(line.strip())
        if not m:
            continue
        traditional, simplified, pinyin, meaning = m.groups()
        text = '/'.join(dict.fromkeys([simplified,traditional]))
        uid = sha256(line.strip().encode('utf8')).hexdigest()
        if uid in seen:
            continue
        seen.add(uid)
        d = word('cedict:'+uid,traditional,'z',text,pinyin,meaning.replace('/',' · '))
        d['aliases'] = [re.sub('[0-5]','',pinyin).replace('u:','ü')]
        yield d


def jmdict(stream):
    context = ET.iterparse(stream,events=('start','end'))
    _, root = next(context)
    for event, elem in context:
        if event != 'end' or elem.tag != 'entry':
            continue
        written = [e.text for e in elem.findall('k_ele/keb') if e.text]
        readings = [e.text for e in elem.findall('r_ele/reb') if e.text]
        texts = written or readings
        if texts:
            meanings = defaultdict(list)
            for gloss in elem.findall('sense/gloss'):
                if gloss.text:
                    meanings[gloss.get('{http://www.w3.org/XML/1998/namespace}lang','eng')].append(gloss.text)
            yield word('jmdict:'+elem.findtext('ent_seq'),texts[0],'j','/'.join(texts),' / '.join(readings),
                       '; '.join(meanings['eng']),'; '.join(meanings['rus']),
                       ', '.join(dict.fromkeys(t.text for t in elem.findall('sense/pos') if t.text)))
        root.clear()


def kanjidic(stream, radicals):
    for event, elem in ET.iterparse(stream):
        if elem.tag!='character':
            continue
        g=elem.findtext('literal')
        keys=[]
        for k in elem.findall('radical/rad_value'):
            n=int(k.text)
            if 1<=n<=214:
                keys.append([radicals[n-1],n,'KANJIDIC2 · '+k.get('rad_type','')])
        reads=[r.text for r in elem.findall('.//reading') if r.get('r_type') in ('ja_on','ja_kun')]
        reads.extend(r.text for r in elem.findall('.//nanori'))
        meanings=[m.text for m in elem.findall('.//meaning') if m.get('m_lang','en')=='en']
        form=dict(g=g,r='j',keys=keys,n=int(elem.findtext('misc/stroke_count','0')),parts='')
        def reading(kind):
            return ' '.join(dict.fromkeys(r.text for r in elem.findall('.//reading') if r.get('r_type')==kind))
        yield dict(id='c:kanjidic:'+g,kind='c',head=g,forms=[form],paths={},
                   read=[reading('pinyin'),' '.join(reads),reading('korean_h') or reading('korean_r'),reading('vietnam')],
                   ru='',en='; '.join(meanings))
        elem.clear()


def unihan(path,radicals):
    fields = {'kMandarin','kJapaneseOn','kJapaneseKun','kHangul','kKorean','kVietnamese',
              'kDefinition','kTotalStrokes','kRSUnicode','kSimplifiedVariant','kTraditionalVariant',
              'kJapanese','kJapaneseNewVariant','kJapaneseOldVariant'}
    data=defaultdict(dict)
    with zipfile.ZipFile(path) as z:
        for name in z.namelist():
            if not name.endswith('.txt'):
                continue
            with z.open(name) as f:
                for raw in f:
                    if raw.startswith(b'#'):
                        continue
                    a=raw.decode('utf8').strip().split('\t')
                    if len(a)==3 and a[1] in fields:
                        data[chr(int(a[0][2:],16))][a[1]]=a[2]
    def make_form(g,region):
        row=data.get(g,{})
        keys=[]
        for token in row.get('kRSUnicode','').split():
            n=int(token.partition('.')[0].rstrip("'"))
            if 1<=n<=214:
                keys.append([radicals[n-1],n,'Unihan · '+token])
        counts=row.get('kTotalStrokes','0').split()
        count=int(counts[-1] if region=='t' else counts[0])
        return dict(g=g,r=region,keys=keys,n=count,parts='')
    for g, row in data.items():
        pairs=[]
        for prop,source,target in [('kTraditionalVariant','c','t'),('kSimplifiedVariant','t','c'),
                                   ('kJapaneseOldVariant','j','o'),('kJapaneseNewVariant','o','j')]:
            for token in re.findall(r'U\+([A-F0-9]+)',row.get(prop,'')):
                pairs.extend([(g,source),(chr(int(token,16)),target)])
        forms=[make_form(a,b) for a,b in dict.fromkeys(pairs or [(g,'u')])]
        get=lambda k:row.get(k,'')
        readings=[get('kMandarin'),get('kJapanese') or (get('kJapaneseOn')+' '+get('kJapaneseKun')).strip(),
                  ' '.join(x.split(':')[0] for x in get('kHangul').split()) or get('kKorean'),get('kVietnamese')]
        yield dict(id='c:unihan:'+g,kind='c',en=get('kDefinition'),ru='',forms=forms,paths={},read=readings,
                   head=g)


def additional(stream):
    for row in csv.DictReader(stream):
        if row['lang'] not in 'zjkv' or len(row['lang'])!=1:
            raise ValueError('Expected z/j/k/v')
        doc = word('local:'+row['id'],row['han'] or row['text'],row['lang'],row['text'],row['reading'],
                   row.get('en',''),row.get('ru',''),row.get('pos',''),row.get('note',''),row.get('example',''))
        doc['items'][0]['han'] = row['han']
        yield doc


def read_imports(directory: Path, radicals):
    sources = json.loads((directory/'sources.json').read_text(encoding='utf8'))
    for filename,meta in sources.items():
        path=directory/filename
        if not meta.get('license') or not meta.get('source'):
            raise ValueError('Source and license required: '+filename)
        fmt=meta['format']
        with (gzip.open if filename.endswith('.gz') else open)(path,'rb') as raw:
            if fmt=='unihan':
                articles=unihan(path,radicals)
            elif fmt=='jmdict':
                articles=jmdict(raw)
            elif fmt=='kanjidic':
                articles=kanjidic(raw,radicals)
            elif fmt in ('cedict','csv'):
                articles=(cedict if fmt=='cedict' else additional)(io.TextIOWrapper(raw,encoding='utf-8-sig'))
            else:
                raise ValueError('Unknown format: '+fmt)
            for article in articles:
                article.update(source=meta['source'],license=meta['license'])
                yield article
