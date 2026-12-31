import gzip
import json
import os
import tempfile
import threading
from urllib.request import build_opener, ProxyHandler
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import build, desktop, structures


class Structures(unittest.TestCase):
    def test_reference(self):
        rows, terms = json.loads(gzip.decompress(structures.OUTPUT.read_bytes()))
        self.assertEqual(len(rows), 102999)
        self.assertEqual(sum(bool(v[6]) for v in rows.values()), 97680)
        self.assertEqual(sum(len(v[6]) for v in rows.values()), 108425)
        self.assertTrue(all(v[0] for v in rows.values()))
        self.assertEqual(set(range(1,215)), {n for v in rows.values() for n in v[0]})
        for d in build.starter():
            for f in d.get('forms',[]):
                for _, n, _ in f['keys']:
                    self.assertIn(n, rows[f['g']][0], f['g'])
        self.assertIn(['⿰宁字','V'], rows['𡨸'][6])
        self.assertIn('z龍', terms['lung4'])

    def test_clone(self):
        with tempfile.TemporaryDirectory() as td:
            home = Path(td)
            clone = home/'Копия словаря'
            raw = clone/'data'/'raw'
            with patch.object(desktop,'LOCAL',raw), patch.object(Path,'home',return_value=home), \
                    patch.dict(os.environ,SIYU_DATA=''):
                self.assertIsNone(desktop.installed_database())
                with desktop.server(0,None) as service:
                    worker = threading.Thread(target=service.handle_request,daemon=True)
                    worker.start()
                    with build_opener(ProxyHandler({})).open('http://'+service.address+'/',timeout=5) as response:
                        self.assertIn(b'data-portable="true"',response.read(500))
                    worker.join(5)
                installed = home/'cjkv-dict'/'data'/'raw'/'siyu.db'
                installed.parent.mkdir(parents=True)
                installed.touch()
                self.assertEqual(desktop.installed_database(),installed)
                raw.mkdir(parents=True)
                (raw/'siyu.db').touch()
                self.assertEqual(desktop.installed_database(),raw/'siyu.db')
