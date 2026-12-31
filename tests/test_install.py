"""Exercise setup without external network access or private databases."""
import gzip
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tools import install, lookup


def reply(data):
    response = io.BytesIO(data)
    response.url = 'https://example.org/download'
    response.headers = {'Content-Length': str(len(data))}
    return response


class Setup(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def test_partial_file_not_cached(self):
        bad = reply(b'abc')
        bad.headers['Content-Length'] = '9'
        with patch.object(install, 'urlopen', side_effect=[bad, reply(b'bad archive')]):
            for _ in range(2):
                with self.assertRaises(ValueError):
                    install.acquire('u', self.root)
                self.assertEqual(list(self.root.iterdir()), [])

    def test_dated_file_and_repeat_offline(self):
        listing = b'<a href="https://invalid.org/dabkrs_261231.gz"><a href=/downloads/dabkrs_261211.gz>'
        data = gzip.compress(b'example')
        with patch.object(install, 'urlopen', side_effect=[reply(listing), reply(data)]) as fetch:
            target = install.acquire('z', self.root)
            self.assertEqual(target.name, 'dabkrs_261211.gz')
            self.assertEqual(install.acquire('z', self.root).read_bytes(), data)
            self.assertEqual(fetch.call_count, 2)

    def test_repair_only_missing_index(self):
        root = self.root
        base = root / 'siyu.db'
        extra = root / 'supplements.db'
        base.touch()
        self.assertFalse(install.ready(base, {'z'}))
        (root / 'pen.ttf').write_bytes(b'font')
        model = root / install.translate_local.MODEL
        for name in ['model/model.bin','model/config.json','model/shared_vocabulary.json','sentencepiece.model']:
            dest = model / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(b'fixture')
        source = root / 'inputs'
        source.mkdir()
        for pattern in install.supplements.PATTERNS.values():
            (source / pattern.replace('*', '123')).touch()

        def build(*args):
            self.assertEqual(args[1], 'tools.supplements')
            self.assertEqual(len(list(Path(args[2]).iterdir())), len(install.supplements.PATTERNS))
            (Path(args[2])/extra.name).touch()

        with (patch.object(install.desktop, 'installed_database', return_value=base),
              patch.object(install, 'ready', side_effect=lambda path, keys: path.exists()),
              patch.object(install, 'PEN_HASH', install.digest(root / 'pen.ttf')),
              patch.object(install.translate_local, 'Translator'),
              patch.object(install, 'urlopen', side_effect=AssertionError('network')),
              patch.object(install, 'run', side_effect=build) as run):
            install.setup(source)
            install.setup()
            run.assert_called_once()

    def test_nom_gloss(self):
        body = {'id':'c:unihan:𡗶','head':'𡗶','en':''}
        self.assertIn('sky', lookup.character(json.dumps(body))['en'])
        body['en'] = 'existing'
        self.assertEqual(lookup.character(json.dumps(body))['en'], 'existing')
