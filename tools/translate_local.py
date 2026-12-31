"""Lazy, offline EN→RU inference and a cache independent of dictionary rebuilds."""
import re
import sqlite3
import sys
import threading
import zipfile
from contextlib import closing
from pathlib import Path

from tools.index_local import LOCAL

MODEL = 'translate-en_ru-1_9'


def install(archive, base=LOCAL):
    """Extract only the model and vocabulary. Never execute package scripts."""
    with zipfile.ZipFile(archive) as z:
        for name in ('sentencepiece.model','model/model.bin','model/config.json',
                     'model/shared_vocabulary.json','metadata.json','README.md'):
            z.extract(MODEL+'/'+name, base)


class Translator:
    def __init__(self, base=LOCAL):
        self.base = base
        self.model = None
        self.lock = threading.Lock()
        self.path = base / 'translations.db'
        with closing(sqlite3.connect(self.path)) as db:
            db.execute('CREATE TABLE IF NOT EXISTS cache(en TEXT PRIMARY KEY,ru TEXT NOT NULL)')
            db.commit()

    def cached(self, texts):
        with closing(sqlite3.connect(self.path)) as db:
            return dict(db.execute('SELECT en,ru FROM cache WHERE en IN ('+
                                   ','.join('?'*len(texts))+')', texts)) if texts else {}

    def load(self):
        if self.model is not None:
            return
        if (self.base/'runtime').is_dir():
            sys.path.insert(0,str(self.base/'runtime'))
        import ctranslate2
        import sentencepiece
        root = self.base / MODEL
        self.tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(root/'sentencepiece.model'))
        self.model = ctranslate2.Translator(str(root/'model'),device='cpu',compute_type='int8',intra_threads=4)

    def translate(self, text):
        if not text:
            return ''
        with self.lock:
            cached = self.cached([text])
            if text in cached:
                return cached[text]
            self.load()
            lines = []
            for line in text.splitlines():
                line = line.strip()
                while len(line)>420:
                    cut = line.rfind(' ',0,420)
                    if cut < 1:
                        cut = 420
                    lines.append(line[:cut])
                    line = line[cut:].lstrip()
                if line:
                    lines.append(line)
            parts = [s for s in lines if re.search('[a-zA-Z]',s)]
            output = self.model.translate_batch(self.tokenizer.encode(parts,out_type=str),
                                                beam_size=3,max_batch_size=16,max_decoding_length=384)
            pairs = {s:self.tokenizer.decode(r.hypotheses[0]) for s,r in zip(parts,output)}
            result = '\n'.join(pairs.get(s) or s for s in lines)
            with closing(sqlite3.connect(self.path)) as db:
                db.execute('INSERT OR REPLACE INTO cache VALUES (?,?)',(text,result))
                db.commit()
            return result


if __name__ == '__main__':
    install(Path(sys.argv[1]))
    print(Translator().translate('dictionary'))
