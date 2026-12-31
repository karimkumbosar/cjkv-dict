"""Build the portable character reference from BabelStone IDS and Unicode Unihan."""
import argparse
import gzip
import json
import re
import zipfile
from tools.build import fold
from collections import defaultdict
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / 'data/glyphs.json.gz'
REGIONS = {'G':'c','T':'t','J':'j','K':'k','V':'v'}
FIELDS = ('kRSUnicode','kTotalStrokes','kMandarin','kJapanese','kHangul','kVietnamese',
          'kDefinition','kCantonese','kKorean','kSimplifiedVariant','kTraditionalVariant',
          'kJapaneseNewVariant','kJapaneseOldVariant')


def descriptions(path):
    ids = {}
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        if not line.startswith('U+'):
            continue
        cp, g, *values = line.split('\t')
        if ord(g) != int(cp[2:],16) or g in ids:
            raise ValueError(cp)
        forms = []
        for v in values:
            if v.startswith('^'):
                match = re.fullmatch(r'\^(.+?)\$\((.+?)\)',v)
                if not match:
                    raise ValueError(line)
                forms.append(list(match.groups()))
        if not forms:
            raise ValueError(line)
        ids[g] = forms
    return ids


def build(path, unihan):
    ids = descriptions(path)
    sources = {'kIRG_'+key+'Source':region for key,region in REGIONS.items()}
    data = defaultdict(dict)
    with zipfile.ZipFile(unihan) as z:
        for name in ('IRGSources','Readings','Variants'):
            for line in z.open('Unihan_'+name+'.txt'):
                if not line.startswith(b'U+'):
                    continue
                cp, key, value = line.decode().strip().split('\t')
                if key in FIELDS or key in sources:
                    data[chr(int(cp[2:],16))][key] = value
    rows = {}
    terms = defaultdict(list)
    for g, row in data.items():
        def variants(field):
            return ''.join(chr(int(cp,16)) for cp in re.findall(r'U\+([A-F0-9]+)',row.get(field,'')))
        if 'kRSUnicode' not in row:
            continue
        keys = list(dict.fromkeys(int(k) for k in re.findall(r"(?:^| )(\d+)'*\.",row['kRSUnicode'])))
        if not keys or not all(1<=n<=214 for n in keys):
            raise ValueError(g)
        sound = [row.get(k,'') for k in FIELDS[2:6]]
        sound[2] = ' '.join(s.split(':')[0] for s in sound[2].split()) or row.get('kKorean','')
        rows[g] = [keys,row.get('kTotalStrokes','0'),sound,row.get('kDefinition',''),
                   row.get('kCantonese',''),row.get('kKorean',''),ids.get(g,[]),
                   ''.join(v for k,v in sources.items() if k in row),
                   *[variants(field) for field in FIELDS[9:]]]
        for lang, readings in zip('zjkvzk', [*sound, row.get('kCantonese',''),row.get('kKorean','')]):
            for word in readings.split():
                key = fold(word)
                if key:
                    terms[key].append(lang+g)
    missing = ids.keys()-rows.keys()
    if missing:
        raise ValueError(f'No Unihan key for {len(missing)} entries')
    print(len(rows),'characters,',len(ids),'IDS,',sum(map(len,ids.values())),'sequences')
    index = {k:''.join(dict.fromkeys(v)) for k,v in sorted(terms.items())}
    OUTPUT.write_bytes(gzip.compress(json.dumps([rows,index],ensure_ascii=False,separators=(',',':')).encode(),mtime=0))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ids',type=Path)
    parser.add_argument('unihan',type=Path)
    args = parser.parse_args()
    build(args.ids,args.unihan)
