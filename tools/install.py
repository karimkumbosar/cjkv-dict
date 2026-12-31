"""Opt-in desktop setup. Default application startup never calls this module."""
import argparse
import hashlib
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

from tools import desktop, index_local, supplements, translate_local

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


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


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
    print('Загрузка', target.name, flush=True)
    partial = target.with_suffix('.part')
    try:
        with urlopen(Request(url,headers={'User-Agent':'Siyu/1.0'}),timeout=120) as r, partial.open('wb') as out:
            if not r.url.startswith('https://') or 'text/html' in r.headers.get('Content-Type',''):
                raise ValueError('Ожидался файл словаря: '+url)
            shutil.copyfileobj(r,out,1024*1024)
            if not out.tell() or int(r.headers.get('Content-Length',out.tell()))!=out.tell():
                raise ValueError('Неполный файл '+target.name)
        if not valid_download(key,partial):
            raise ValueError('Неожиданный формат или версия файла '+target.name)
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)
    return target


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


def setup(source=None):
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

    def dictionary(module, path, keys, patterns):
        if ready(path,keys):
            return
        with tempfile.TemporaryDirectory(dir=local) as folder:
            for k in patterns:
                src=acquire(k,downloads,source)
                dest=Path(folder)/src.name
                try:
                    dest.hardlink_to(src)
                except OSError:
                    shutil.copyfile(src,dest)
            run('-m',module,folder,'--output',folder)
            staged = Path(folder)/path.name
            if not ready(staged,keys):
                raise ValueError('Новый индекс не прошёл проверку, прежний файл сохранён')
            staged.replace(path)
        if not ready(path,keys):
            raise ValueError('Индекс не прошёл проверку')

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

    attempt('Pen',font)
    if source and (source/'nomnaviet-contrib-main.zip').exists():
        from tools.nom import classifications
        attempt('Nôm Na Việt',lambda: classifications(source/'nomnaviet-contrib-main.zip',local/'nom-classes.json'))
    attempt('Основные словари',lambda:dictionary('tools.index_local',base,{'z','j','k','v','u'},index_local.PATTERNS))
    attempt('Дополнительные словари',lambda:dictionary('tools.supplements',local/'supplements.db',
            {'cedict','canto','kanjidic','jmdict','keng','hanjadic'},supplements.PATTERNS))
    attempt('Переводчик',translator)
    if errors:
        raise SystemExit('Не установлено: '+', '.join(errors))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,help='Папка локальных выгрузок')
    setup(parser.parse_args().source)
