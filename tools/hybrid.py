"""Build the redistributable indexes exclusively from the specified raw sources."""
import argparse
from contextlib import closing
import gzip
import zipfile
from pathlib import Path
import shutil
import sqlite3
import tempfile

from tools import crosslinks, importers, index_local as idx, kolobok, packages, supplements as sup
from tools.build import RADICALS
from tools.lexicons import bkrs, nyars, kaikki

PUBLIC = {'siyu.db': {'u','k','v'}, 'supplements.db': {'cedict','canto'}}
EXTRAS = {'siyu.db': {'z':('z',), 'j':('j',)},
          'supplements.db': {'jmdict':('jmdict','kyuji'), 'kanjidic':('kanjidic',),
                             'keng':('keng',), 'hanjadic':('hanjadic',)}}
RAW = ('u','k','v','cedict','jyut','canto')


def check(db):
    db.commit()
    if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':
        raise ValueError('SQLite integrity check failed')


def create(path, files):
    with closing(sqlite3.connect(path)) as db:
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;'+idx.SCHEMA)
        db.execute('CREATE TABLE mappings(lang TEXT,cp INTEGER,g TEXT)')
        maps=idx.variants(files['u'])
        db.executemany('INSERT INTO mappings VALUES(?,?,?)',
                       ((l,n,g) for l,m in maps.items() for n,g in m.items()))
        if path.name=='siyu.db':
            streams=[(l,kaikki(files[l],l)) for l in ('k','v')]
        else:
            db.execute('ALTER TABLE words ADD COLUMN translation TEXT')
            sup.sound_index(db,files)
            streams=[('cedict',sup.chinese(files['cedict'],files['jyut'])),
                     ('canto',sup.chinese(files['canto']))]
        idx.load_words(db,files,streams,maps=maps,public=True)
        idx.indexes(db)
        if path.name=='siyu.db':
            crosslinks.finish(db,files['u'])
        else:
            # Empty character tables until a local KANJIDIC2 is installed.
            crosslinks.finish(db,files['u'],())
            db.execute("DELETE FROM metadata WHERE key='kanjidic'")
        check(db)


def extend(path,files):
    """Add local-only sources to a working copy and refresh dependent indexes."""
    with closing(sqlite3.connect(path)) as db:
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA cache_size=-128000;')
        existing={k for k, in db.execute('SELECT key FROM metadata')}
        keys=set(files)-existing
        streams=[]
        if 'j' in keys:
            streams.append(('j',nyars(files['j'])))
        if 'z' in keys:
            streams.append(('z',bkrs(files['z'])))
        if 'jmdict' in keys:
            streams.append(('jmdict',sup.japanese(files['jmdict'],sup.kyujitai(files['kyuji']))))
        for key,adapter in [('hanjadic',sup.hanjadic),('keng',sup.kengdic)]:
            if key in keys:
                streams.append((key,adapter(files[key])))
        if streams:
            maps={l:{} for l in 'zjkv'}
            for lang,cp,g in db.execute('SELECT * FROM mappings'):
                maps[lang][cp]=g
            for index in ('by_term','by_member','by_uid','by_spelling','by_language'):
                db.execute('DROP INDEX '+index)
            idx.load_words(db,files,streams,maps=maps)
            idx.indexes(db)
            db.executescript('CREATE INDEX by_language ON words(lang,id);'
                             'DELETE FROM lmembers; DELETE FROM lterms; DELETE FROM links;')
            crosslinks.index_links(db)
        if 'kanjidic' in keys:
            with gzip.open(files['kanjidic']) as stream:
                crosslinks.index_characters(db,files['kanjidic'],importers.kanjidic(stream,RADICALS))
        check(db)


def build(directory, output):
    patterns=idx.PATTERNS | sup.PATTERNS
    files={}
    for key in RAW:
        matches=sorted(directory.glob(patterns[key]))
        if not matches:
            raise FileNotFoundError(patterns[key])
        files[key]=matches[-1]
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        base=Path(tmp)
        for name,keys in PUBLIC.items():
            create(base/name,files)
            with closing(sqlite3.connect(base/name)) as db:
                if {k for k, in db.execute('SELECT key FROM metadata')} != keys | {'links'}:
                    raise ValueError('Unexpected public sources')
        kolobok.build(directory,base,public=True)
        packages.pack(packages.NAMES,base,output)
        notices=('LICENSE.unicode','THIRD_PARTY_LICENSES.md')
        for name in notices:
            shutil.copyfile(idx.DATA/name,output/name)
        bundle=output.parent/'Siyu-open-data-v1.zip'
        with zipfile.ZipFile(bundle,'w') as archive:
            for name in (*notices,'packages.json',*(n+'.gz' for n in packages.NAMES)):
                archive.write(output/name,name)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    args=parser.parse_args()
    build(args.directory,idx.LOCAL/'release')
