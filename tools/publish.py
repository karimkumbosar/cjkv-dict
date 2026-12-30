import os
import subprocess
from pathlib import Path

os.chdir(Path(__file__).resolve().parents[1])
URL = 'https://github.com/karimkumbosar/cjkv-dict.git'
def git(*args):
    return subprocess.check_output(['git', *args], text=True, encoding='utf8').strip()

def check(test, why):
    if not test:
        raise SystemExit(why)

print('Publish project to', URL,flush=True)
remote = git('ls-remote','--symref',URL)
branch = next((line.split()[1][11:] for line in remote.splitlines() if line.startswith('ref: refs/heads/')), 'main')
check(branch in ('main','master'), 'Unexpected default branch. Stopped.')
if not Path('.git').exists():
    git('init','-b',branch)
check(git('branch','--show-current')==branch,'Unexpected local branch.')
if 'origin' not in git('remote').splitlines():
    git('remote','add','origin',URL)
check(git('remote','get-url','--push','--all','origin')==URL and git('remote','get-url','origin')==URL,'Check origin URL.')
local=git('branch','--list',branch)
if remote:
    git('fetch','origin',branch)
    if not local:
        files=git('ls-tree','-r','--name-only','FETCH_HEAD').splitlines()
        check(set(files)<= {'README.md','LICENSE'},'Remote contains existing project files. Stopped.')
        check(not git('ls-files'),'Index is not empty.')
        if 'LICENSE' in files:
            check(not Path('LICENSE').exists(),'Local license already exists.')
            git('checkout','FETCH_HEAD','--','LICENSE')
        git('update-ref','HEAD',git('rev-parse','FETCH_HEAD'),'0'*40)
        git('read-tree','HEAD')
if local:
    check(git('log','-1','--format=%s')=='Initial CJKV dictionary' and git('rev-list','--count','HEAD') in ('1','2'),'Local history already exists. Stopped.')
else:
    check(not git('diff','--cached','--name-only'),'Existing staged changes. Stopped.')
    files = """.github/workflows/mobile.yml
.gitignore
README.md
Siyu.html
data/characters.tsv
data/strokes.json
data/words.tsv
docs/desktop.png
docs/detail.png
docs/import.md
docs/mobile.png
icon.svg
manifest.webmanifest
mobile/assets/dictionary.db
mobile/assets/icon.png
mobile/assets/view.html
mobile/assets/web/app.js
mobile/assets/web/index.html
mobile/assets/web/landscape.svg
mobile/assets/web/style.css
mobile/lib/main.dart
mobile/lib/store.dart
mobile/pubspec.yaml
mobile/test/store_test.dart
sw.js
tests/test_data.py
tests/ui.cjs
tests/web.cjs
tools/build.py
tools/importers.py
tools/platforms.py
tools/preview.py""".splitlines()
    git('add','--',*files)
    check(set(git('diff','--cached','--name-only').splitlines())<=set(files),'Unexpected files.')
    print(git('-c','user.name=karimkumbosar','-c','user.email=karimkumbosar@users.noreply.github.com','commit','-m','Initial CJKV dictionary'))
git('push','-u','origin',branch)
check(git('ls-remote',URL,'refs/heads/'+branch).split()[0]==git('rev-parse','HEAD'),'Remote verification failed.')
print('Published and verified:',URL,branch)
