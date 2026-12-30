"""Create only missing Flutter platform runners without changing the app code."""
import shutil
import subprocess
import tempfile
from pathlib import Path

MOBILE = Path(__file__).resolve().parents[1] / 'mobile'


def run():
    flutter = shutil.which('flutter')
    if not flutter:
        raise SystemExit('Flutter SDK not in PATH. Open Siyu.html for the offline browser version.')
    missing = [os for os in ('android','ios') if not (MOBILE / os).exists()]
    if missing:
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / 'siyu'
            subprocess.run([flutter,'create','--no-pub','--platforms='+','.join(missing),
                            '--org','org.cjkvdict','--project-name','siyu',str(src)],check=True)
            for name in missing:
                shutil.copytree(src/name,MOBILE/name)
        for name, old, new in [
            ('android/app/src/main/AndroidManifest.xml', 'android:label="siyu"', 'android:label="四语"'),
            ('ios/Runner/Info.plist','<string>Siyu</string>','<string>四语</string>')]:
            manifest=MOBILE/name
            if name.split('/')[0] in missing and manifest.exists():
                manifest.write_text(manifest.read_text(encoding='utf8').replace(old,new),encoding='utf8')
    subprocess.run([flutter,'pub','get'],cwd=MOBILE,check=True)
    if missing:
        subprocess.run([flutter,'pub','run','flutter_launcher_icons'],cwd=MOBILE,check=True)


if __name__ == '__main__':
    run()
