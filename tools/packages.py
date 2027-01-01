"""Prepare individual dictionary assets locally. Never upload anything."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
from tools.index_local import LOCAL

NAMES = ('siyu.db','supplements.db','context.db')


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as src:
        for chunk in iter(lambda: src.read(1024*1024), b''):
            h.update(chunk)
    return h.hexdigest()


def pack(names, base=LOCAL, folder=None):
    folder=folder or base/'packages'
    folder.mkdir(exist_ok=True,parents=True)
    assets={}
    for name in names:
        if name not in NAMES:
            raise ValueError(name)
        src=base/name
        dst=folder/(name+'.gz')
        with src.open('rb') as inp, dst.open('wb') as out, gzip.GzipFile(
                filename='',fileobj=out,mode='wb',mtime=0,compresslevel=1) as gz:
            shutil.copyfileobj(inp,gz,1024*1024)
        if dst.stat().st_size>=2**31:
            raise ValueError('Asset exceeds 2 GiB')
        assets[name]={'sha256':digest(dst),'size':src.stat().st_size}
        print(dst,dst.stat().st_size,flush=True)
    (folder/'packages.json').write_text(json.dumps(assets,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names',nargs='+',choices=NAMES)
    pack(parser.parse_args().names)
