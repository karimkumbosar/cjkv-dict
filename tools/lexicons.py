"""Streaming adapters for the private desktop dictionary."""
import gzip
import json
import re
import zipfile
from dataclasses import dataclass

HAN = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af]')
CYR = re.compile('[А-Яа-яЁё]')
TAGS = re.compile(r'\[/?(?:m\d*|ex|ref|i|b|u|p|c(?: [^]]+)?|\*|sup|sub|trn|com|url|t|s|!trs)\]')
EX = re.compile(r'\[ex\](.*?)\[/ex\]')


def clean(value):
    plain = TAGS.sub('', value.replace('[/m]', '\n')).replace(r'\[','[').replace(r'\]',']')
    return '\n'.join(s.strip() for s in plain.splitlines() if s.strip())


@dataclass
class Entry:
    lang: str
    text: str
    reading: str
    meaning: str
    ml: str
    example: str = ''
    han: str = ''
    pos: str = ''
    extra: str = ''
    translation: str = ''
    ipa: str = ''
    etym: str = ''


def bkrs(path):
    def article(head, lines):
        if not head or not lines:
            return
        reading = lines[0] if len(lines) > 1 and lines[0] != '_' else ''
        body = ' '.join(lines[1:] if len(lines) > 1 else lines)
        example = ''
        if '[ex]' in body:
            examples = EX.findall(body)
            if examples:
                example = '\n'.join(clean(s) for s in examples)
                body = EX.sub('', body) or body
        meaning = clean(body)
        ml = 'ru' if CYR.search(meaning) else 'en' if re.search('[a-zA-Z]', meaning) else 'zh'
        yield Entry('z', head, reading, meaning, ml, example)
    with gzip.open(path, 'rt', encoding='utf-8-sig') as f:
        head, lines = '', []
        for line in f:
            if line.isspace():
                yield from article(head, lines)
                head, lines = '', []
            elif line[0].isspace():
                lines.append(line.strip())
            elif not line.startswith('#'):
                yield from article(head, lines)
                head, lines = line.strip(), []
        yield from article(head, lines)


def unique(values, sep=' / '):
    return sep.join(dict.fromkeys(x for x in values if x))


def nyars(path):
    def content(block):
        return ''.join('\n' if i.get('t') == 'br' else i.get('v', '')
                       for i in block if i.get('t') != 'hide').strip()
    with zipfile.ZipFile(path) as archive:
        for name in sorted(archive.namelist()):
            if not re.fullmatch(r'(?:.*/)?terms_\d+\.json', name):
                continue
            for record in json.loads(archive.read(name)):
                jp = record.get('EntryJp')
                if not jp or record.get('isDeleted'):
                    continue
                meanings, examples = [], []
                for m in jp.get('meanings', []):
                    for sense in m.get('senses', []):
                        meanings.append(content(sense.get('content', [])))
                        for ex in sense.get('examples', []):
                            examples.append(' — '.join(filter(None, (content(ex.get(k, []))
                                                                     for k in ('sentence', 'translation')))))
                for word in jp.get('words', []):
                    forms = unique((i['value'] for i in word.get('spellings', [])), '/')
                    romaji = [i['value'] for i in word.get('readings', [])]
                    reading = unique(romaji)
                    if forms or reading:
                        yield Entry('j', forms or reading, reading, unique(meanings, '\n'), 'ru',
                                    unique(examples, '\n'))


def kaikki(path, lang):
    code = {'k': 'ko', 'v': 'vi'}[lang]
    with path.open(encoding='utf-8-sig') as f:
        for line in f:
            if not line.strip():
                continue
            record = json.loads(line)
            if record.get('lang_code') != code or not record.get('word'):
                continue
            forms = record.get('forms', [])
            def tagged(*tags):
                return [i['form'] for i in forms if 'form' in i and set(tags).intersection(i.get('tags', []))]
            han = tagged('hanja', 'Hán-Nôm', 'CJK')
            for t in record.get('etymology_templates', []):
                args = t.get('args', {})
                if t.get('name') == 'etymid' and args.get('1') == code:
                    han.append(args.get('2', ''))
                elif t.get('name') == 'vi-etym-sino' and not args.get('3'):
                    han.append(args.get('1', ''))
            han = unique((s for s in han if s and len(HAN.findall(s)) == len(s)), '/')
            readings = tagged('romanization', 'eumhun', 'hangeul')
            senses = record.get('senses', [])
            gloss = unique((' · '.join(s.get('glosses', [])) for s in senses), '\n')
            example = unique((' — '.join(filter(None, (e.get('text'), e.get('english'))))
                              for s in senses for e in s.get('examples', [])[:1]), '\n')
            ipa = next((s['ipa'] for s in record.get('sounds', []) if s.get('ipa')), '')
            etym = ''
            if not han and lang == 'k':
                for t in record.get('etymology_templates', []):
                    if t.get('name','').lower() != 'ko-etym-sino':
                        continue
                    args = t.get('args', {})
                    parts = [args[str(n)] for n in range(1,20,2) if args.get(str(n))]
                    if not parts:
                        continue
                    forms = []
                    for part in parts:
                        match = re.fullmatch(r'[^()]*\(([^()]+)\)',part)
                        forms.append(match[1] if match else part)
                    etym = unique((s for s in ''.join(forms).split('/') if len(s)==len(record['word'])
                                   and all(HAN.fullmatch(c) for c in s)), '/')
            yield Entry(lang, record['word'], unique(readings), gloss, 'en', example, han, record.get('pos',''),
                        ipa=ipa, etym=etym)
