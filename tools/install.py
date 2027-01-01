"""Opt-in desktop setup. Default application startup never calls this module."""
import argparse
import gzip
import time
from http.client import IncompleteRead
from tools.packages import digest
import json
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import zipfile
from contextlib import closing
from urllib.request import urlopen, Request
from urllib.parse import urljoin, urlsplit

from tools import desktop, hybrid, index_local, supplements, translate_local

ROOT = index_local.LOCAL.parents[1]
PEN_HASH = '97c2d6e856e8363f6a0e170dac27d395a6fba76b908c8a6a81c38f2a6953313b'
URLS = {
    'u':'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
    'k':'https://kaikki.org/dictionary/Korean/kaikki.org-dictionary-Korean.jsonl',
    'v':'https://kaikki.org/dictionary/Vietnamese/kaikki.org-dictionary-Vietnamese.jsonl',
    'canto':'https://www.cc-canto.org/cccanto-170202.zip',
    'jyut':'https://www.cc-canto.org/cccedict-canto-readings-150923.zip',
    'cedict':'https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.zip',
    'kanjidic':'https://www.edrdg.org/pub/Nihongo/kanjidic2.xml.gz',
    'jmdict':'https://www.edrdg.org/pub/Nihongo/JMdict.gz',
    'keng':'https://raw.githubusercontent.com/garfieldnate/kengdic/master/kengdic.tsv',
    'hanjadic':'https://raw.githubusercontent.com/amadeusine/hanja-dictionary/master/hanjadic.sql',
    'kyuji':'https://files.pythonhosted.org/packages/83/a6/c8f3cee03b9be95292f332ac7c0b571f50ad3f67a3f5f00fac0e43f4f90b/kyujipy-0.6.8-py3-none-any.whl',
    'model':'https://argos-net.com/v1/translate-en_ru-1_9.argosmodel',
    'font':'https://cdn.qatt.org/fonts/pen.ttf',
}
LISTINGS = {'z':('https://bkrs.info/p47',r'dabkrs_\d{6}\.gz'),
            'j':('https://nyars.moe/downloads',r'nyars_json_\d{8}\.zip')}


def remote(key):
    if key in URLS:
        return URLS[key]
    page, pattern = LISTINGS[key]
    with urlopen(Request(page,headers={'User-Agent':'Siyu/1.0'}),timeout=45) as response:
        html = response.read(4000000).decode('utf-8','replace')
    urls = [urljoin(page,u) for u in re.findall(r'''href\s*=\s*["']?([^\s"'>]+)''',html,re.I)]
    candidates = [u for u in urls if urlsplit(u).netloc==urlsplit(page).netloc and
                  u.startswith('https://') and re.fullmatch(pattern, u.split('/')[-1])]
    if not candidates:
        raise ValueError(f'Выгрузка не найдена на {page}')
    return max(candidates)


def download(url,target,validate):
    partial=target.with_suffix(target.suffix+'.part')
    for attempt in range(3):
        try:
            offset=partial.stat().st_size if partial.exists() else 0
            headers={'User-Agent':'Siyu/1.0','Accept-Encoding':'identity'}
            if offset:
                headers['Range']=f'bytes={offset}-'
            print('Загрузка',target.name, 'с байта',offset,flush=True)
            with urlopen(Request(url,headers=headers),timeout=150) as r:
                if not r.url.startswith('https://') or 'text/html' in r.headers.get('Content-Type',''):
                    raise ValueError('Ожидался файл словаря: '+url)
                resumed=getattr(r,'status',200)==206
                span=r.headers.get('Content-Range','')
                if resumed and not span.startswith(f'bytes {offset}-'):
                    raise ValueError('Неверный диапазон')
                if not resumed:
                    offset=0
                expected=int(r.headers.get('Content-Length',0))
                with partial.open('ab' if resumed else 'wb') as out:
                    while chunk:=r.read(256*1024):
                        out.write(chunk)
                    size=out.tell()
                if not size or expected and size!=expected+offset or resumed and not span.endswith('/'+str(size)):
                    raise ValueError('Неполный файл '+target.name)
            if not validate(partial):
                raise ValueError('Неожиданный формат или контрольная сумма '+target.name)
            partial.replace(target)
            return target
        except ValueError:
            partial.unlink(missing_ok=True)
            raise
        except (OSError,IncompleteRead) as exc:
            if getattr(exc,'code',None)==416:
                partial.unlink(missing_ok=True)
            elif getattr(exc,'code',None) in (401,403,404) or attempt==2:
                raise
            print('Сбой передачи, повторная попытка',attempt+2,flush=True)
            time.sleep(2**attempt)
    raise OSError('Загрузка не завершена')


def unpack_index(name,local,source,check):
    # Only use assets pinned in this checkout, or explicitly provided local packages.
    configs=[source/'packages.json'] if source else []
    configs.append(ROOT/'data/packages.json')
    for config in configs:
        if not config.is_file():
            continue
        spec=json.loads(config.read_text(encoding='utf-8')).get(name)
        if not spec:
            continue
        def verified(p):
            return digest(p)==spec['sha256']
        asset=name+'.gz'
        if source and config.parent==source:
            path=source/asset
            if not verified(path):
                raise ValueError('Повреждён архив '+asset)
        else:
            tag=spec.get('tag')
            route='download/'+tag if tag else 'latest/download'
            url='https://github.com/karimkumbosar/cjkv-dict/releases/'+route+'/'+asset
            path=local/'downloads'/asset
            if not path.exists() or not verified(path):
                download(url,path,verified)
        with tempfile.TemporaryDirectory(dir=local) as folder:
            temp=Path(folder)/name
            with gzip.open(path) as src,temp.open('wb') as dst:
                while chunk:=src.read(1024*1024):
                    if dst.tell()+len(chunk)>spec['size']:
                        raise ValueError('Размер базы превышен')
                    dst.write(chunk)
            if temp.stat().st_size!=spec['size'] or not check(temp):
                raise ValueError('Ошибка проверки '+name)
            temp.replace(local/name)
        print('Установлен пакет',name,flush=True)
        return True
    return False


def valid_download(key, path):
    if not path.is_file() or not path.stat().st_size:
        return False
    if key=='font':
        return digest(path)==PEN_HASH
    if key in {'u','j','canto','jyut','cedict','kyuji','model'}:
        return zipfile.is_zipfile(path)
    with path.open('rb') as f:
        start=f.read(512).lstrip()
    if key in {'z','kanjidic','jmdict'}:
        return start.startswith(b'\x1f\x8b')
    if key in {'k','v'}:
        return start.startswith(b'{')
    return not start.startswith(b'<')


def acquire(key, directory, source=None):
    pattern = (index_local.PATTERNS | supplements.PATTERNS).get(key)
    if not pattern:
        pattern = URLS[key].split('/')[-1]
    if source:
        candidates = sorted(source.glob(pattern))
        if candidates:
            return candidates[-1]
    for cached in sorted(directory.glob(pattern),reverse=True):
        if valid_download(key,cached):
            return cached
    url = remote(key)
    target = directory / url.split('/')[-1]
    return download(url,target,lambda p:valid_download(key,p))


def ready(path, keys):
    if not path.is_file():
        return False
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True)) as db:
            meta = {k:json.loads(v)[1] for k,v in db.execute('SELECT * FROM metadata')}
            tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            required = {'words','terms','chars','cterms','links','gloss','members','lterms','lmembers','cforms'}
            if 'keng' in keys:
                required.add('sounds')
            return required<=tables and all(meta.get(k,0)>0 for k in keys) and bool(db.execute('SELECT 1 FROM words LIMIT 1').fetchone())
    except (sqlite3.Error,ValueError,TypeError,IndexError,KeyError):
        return False


def runtime_args(source):
    packages = ['ctranslate2==4.8.3','sentencepiece==0.2.3']
    if source and sys.platform=='win32' and sys.version_info[:2]==(3,14):
        hashes = {
            'ctranslate2-4.8.3-cp314-cp314-win_amd64.whl':'03b0ad8c6325f142341a7a7431b5ab693b51f43918be1c116b80ebb6e3c1f85e',
            'sentencepiece-0.2.3-cp314-cp314-win_amd64.whl':'0d1235ccd36c3e8c2021355258b47866c694a55003a89f00701c513eac1aef06',
        }
        if all((source/p).is_file() and digest(source/p)==sha for p,sha in hashes.items()):
            packages = [str((source/p).resolve()) for p in hashes]
            try:
                import numpy, yaml
            except ImportError:
                pass  # Resolve missing dependencies through pip.
            else:
                return ['--no-index','--no-deps',*packages]
    return packages


def run(*args):
    subprocess.run([sys.executable,*args],cwd=ROOT,check=True)


def setup(source=None,open_only=False):
    base = (desktop.installed_database() or index_local.DATABASE).resolve()
    local = base.parent
    local.mkdir(parents=True,exist_ok=True)
    downloads = local/'downloads'
    downloads.mkdir(exist_ok=True)
    errors=[]
    def attempt(name, callback):
        try:
            callback()
            print(name,'— готово',flush=True)
        except Exception as exc:
            errors.append(name)
            print(name,'— ошибка:',exc,flush=True)

    def font():
        dest=local/'pen.ttf'
        if dest.exists() and digest(dest)==PEN_HASH:
            return
        src=acquire('font',downloads,source)
        if digest(src)!=PEN_HASH:
            raise ValueError('Неизвестная версия Pen. Проверьте файл на сайте QATT.')
        tmp=dest.with_suffix('.tmp')
        shutil.copyfile(src,tmp)
        tmp.replace(dest)

    cache={}
    def fetch(key):
        if key not in cache:
            try:
                cache[key]=acquire(key,downloads,source)
            except Exception as exc:
                cache[key]=exc
        if isinstance(cache[key],Exception):
            raise cache[key]
        return cache[key]

    def package(name,check):
        try:
            return unpack_index(name,local,source,check)
        except (OSError,ValueError,EOFError,IncompleteRead,sqlite3.Error) as exc:
            if source and open_only and (source/'packages.json').exists():
                raise
            print('Пакет',name,'недоступен, пробую исходники:',exc,flush=True)
            return False

    def dictionary(module,path,patterns):
        core=hybrid.PUBLIC[path.name]
        extra=set(hybrid.EXTRAS[path.name])
        if ready(path,core if open_only else core|extra):
            return
        # A local directory with all raw files also supports the original offline workflow.
        if (not open_only and source and not (source/'packages.json').exists()
                and all(next(source.glob(p),None) for p in patterns.values())):
            with tempfile.TemporaryDirectory(dir=local) as folder:
                for k in patterns:
                    src=fetch(k)
                    dest=Path(folder)/src.name
                    try:
                        dest.hardlink_to(src)
                    except OSError:
                        shutil.copyfile(src,dest)
                run('-m',module,folder,'--output',folder)
                staged=Path(folder)/path.name
                if not ready(staged,core|extra):
                    raise ValueError('Новый индекс не прошёл проверку')
                staged.replace(path)
            return
        if ready(path,core):
            return
        if package(path.name,lambda p:ready(p,core)):
            return
        inputs=('u','k','v') if path==base else hybrid.RAW
        with tempfile.TemporaryDirectory(dir=local) as folder:
            staged=Path(folder)/path.name
            hybrid.create(staged,{k:fetch(k) for k in inputs})
            if not ready(staged,core):
                raise ValueError('Проверка базового индекса не пройдена')
            staged.replace(path)

    def complete(path):
        core=hybrid.PUBLIC[path.name]
        groups=hybrid.EXTRAS[path.name]
        if ready(path,core|set(groups)) or not ready(path,core):
            return
        files={}
        for key,deps in groups.items():
            if ready(path,{key}):
                continue
            try:
                files[key]={k:fetch(k) for k in deps}
            except Exception as exc:
                errors.append(key)
                print(key,'— ошибка загрузки:',exc,flush=True)
        def merge(batch):
            with tempfile.TemporaryDirectory(dir=local) as folder:
                staged=Path(folder)/path.name
                shutil.copyfile(path,staged)
                hybrid.extend(staged,{k:p for group in batch.values() for k,p in group.items()})
                if not ready(staged,core|set(batch)):
                    raise ValueError('Проверка дополнений не пройдена')
                staged.replace(path)
        if files:
            try:
                merge(files)
            except Exception:
                if len(files)==1:
                    raise
                # A malformed dump must not block other sources.
                for k,v in files.items():
                    attempt(k,lambda:merge({k:v}))

    def translator():
        model=local/translate_local.MODEL
        files=['model/model.bin','model/config.json','model/shared_vocabulary.json','sentencepiece.model']
        if not all((model/name).is_file() and (model/name).stat().st_size for name in files):
            translate_local.install(acquire('model',downloads,source),local)
        try:
            translate_local.Translator(local).load()
        except (ImportError,OSError):
            run('-m','pip','install','--upgrade','--only-binary=:all:','--target',str(local/'runtime'),
                *runtime_args(source))
            run('-c','from tools.translate_local import Translator; from pathlib import Path; import sys; Translator(Path(sys.argv[1])).load()',str(local))

    def context():
        def valid(p):
            with closing(sqlite3.connect(p)) as db:
                return db.execute('SELECT 1 FROM evidence LIMIT 1').fetchone() or db.execute('SELECT 1 FROM words LIMIT 1').fetchone()
        target=local/'context.db'
        if not target.exists():
            package(target.name,valid)
        from tools.kolobok import build
        folder=source or downloads
        if not open_only and next(folder.glob('jp-ru-kolobok-*-mdict.zip'),None):
            if target.exists():
                with closing(sqlite3.connect(target)) as db:
                    if db.execute("SELECT 1 FROM metadata WHERE key='kolobok'").fetchone():
                        return
            build(folder,local,folder if (folder/index_local.PATTERNS['v']).exists() else downloads)
        elif not target.exists():
            for candidate in (folder,downloads):
                if any((candidate/index_local.PATTERNS[k]).is_file() and
                       (candidate/index_local.PATTERNS[k]).stat().st_size for k in 'kv'):
                    build(candidate,local,public=open_only)
                    break
            if not target.is_file():
                raise FileNotFoundError('Нет данных для context.db')

    if not open_only and source and (source/'nomnaviet-contrib-main.zip').exists():
        from tools.nom import classifications
        attempt('Nôm Na Việt',lambda: classifications(source/'nomnaviet-contrib-main.zip',local/'nom-classes.json'))
    addon=local/'supplements.db'
    attempt('Основные словари',lambda:dictionary('tools.index_local',base,index_local.PATTERNS))
    attempt('Дополнительные словари',lambda:dictionary('tools.supplements',addon,supplements.PATTERNS))
    attempt('Примеры и связи',context)
    if not open_only:
        attempt('НЯРС и БКРС',lambda:complete(base))
        attempt('Японские и корейские дополнения',lambda:complete(addon))
        attempt('Pen',font)
        attempt('Переводчик',translator)
    if errors:
        raise SystemExit('Не установлено: '+', '.join(errors))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,help='Папка локальных выгрузок')
    parser.add_argument('--open-only', action='store_true',help='Только открытый комплект')
    args=parser.parse_args()
    setup(args.source,args.open_only)
