"""Build the Nôm reading index from the supplied data and the Vietnamese Kaikki dump."""
import argparse
import csv
import gzip
import io
import json
import re
import zipfile
from collections import defaultdict
from pathlib import Path

from tools.build import DATA
from tools.lexicons import HAN, kaikki


def rows(archive, name):
    with archive.open('nomnaviet-contrib-main/'+name+'.csv') as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream,encoding='utf-8-sig'))


def classifications(archive, dest):
    # The prefilled Nguyễn Quang Hồng codes have separate terms. Keep them private.
    with zipfile.ZipFile(archive) as z:
        codes={i['character']:i['code'] for i in rows(z,'classifications/character-classifications') if i['code']}
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(codes,ensure_ascii=False),encoding='utf-8')
    return len(codes)


def build(directory, dictionary):
    archive=directory/'nomnaviet-contrib-main.zip'
    glyphs=json.loads(gzip.decompress((DATA/'glyphs.json.gz').read_bytes()))[0]
    types, extra, variants = {}, {}, defaultdict(dict)
    senses=defaultdict(dict)
    def add(g, reading, gloss='', forms=()):
        if not reading or not re.fullmatch(r'[^\W\d_]+',reading):
            return
        meanings, others=senses[g].setdefault(reading, [[],[]])
        if gloss and gloss not in meanings:
            meanings.append(gloss)
        for other in forms:
            if other!=g and other not in others:
                others.append(other)

    with zipfile.ZipFile(archive) as z:
        for name in ('classifications/character-classifications','variants/missing-variants',
                     'decompositions/missing-decompositions','decompositions/partial-decompositions'):
            for record in rows(z,name):
                r={k.lower():v for k,v in record.items()}
                g=r['character']
                if not g:
                    continue
                types.setdefault(g,r['type'])
                if g not in glyphs:
                    extra[g]=[r['radical'],int(r['strokecount' if 'strokecount' in r else 'stroke_count'] or 0)]
                add(g,r.get('reading'))
        for r in rows(z,'variants/example-variants'):
            a,b=r['Variant'],r['Canonical']
            for g,h in ((a,b),(b,a)):
                add(g,r['Reading'],forms=[h])
                variants[g][h]='Nôm Na Việt'

    def fields(name):
        for line in (directory/('Unihan_'+name+'.txt')).read_text(encoding='utf-8-sig').splitlines():
            if line.startswith('U+'):
                cp,key,val=line.split('\t')
                yield chr(int(cp[2:],16)),key,val

    for g,key,value in fields('Readings'):
        if key=='kVietnamese':
            for sound in value.split():
                add(g,sound)
    for entry in kaikki(dictionary,'v'):
        forms=entry.han.split('/')
        if len(entry.text)==1 and HAN.fullmatch(entry.text):
            for reading in entry.reading.split(' / '):
                add(entry.text,reading,entry.meaning)
        elif entry.han:
            for g in forms:
                if len(g)==1:
                    add(g,entry.text,entry.meaning,forms)
    for g,key,value in fields('Variants'):
        if (g in senses or g in types) and key in ('kZVariant','kSemanticVariant','kSpecializedSemanticVariant'):
            for cp in re.findall(r'U\+([A-F0-9]+)',value):
                variants[g].setdefault(chr(int(cp,16)),key)
    # This file contains Adobe Japan1 only. Do not assign those keys to Vietnamese forms.
    adobe={g:v for g,k,v in fields('RadicalStrokeCounts') if k=='kRSAdobe_Japan1_6'}
    public=[types,extra,senses,variants,adobe]
    data=json.dumps(public,ensure_ascii=False,separators=(',',':')).encode()
    (DATA/'nom.json.gz').write_bytes(gzip.compress(data,mtime=0))
    print('types',len(types),'extra',len(extra),'readings',sum(map(len,senses.values())),
          'characters with readings',len(senses),'with gloss',sum(any(m for m,_ in s.values()) for s in senses.values()),
          'with variants',len(variants),'Adobe',len(adobe))
    print('classifications',classifications(archive,DATA/'raw/nom-classes.json'))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('dictionary',type=Path)
    args=parser.parse_args()
    build(args.directory,args.dictionary)
