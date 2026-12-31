"""Reading helpers. Keep source romanizations alongside generated kana."""
import re

KANA = {'shi':'し','chi':'ち','tsu':'つ','fu':'ふ','ji':'じ','wo':'を','wa':'わ',
        'ya':'や','yu':'ゆ','yo':'よ','ye':'いぇ','wi':'うぃ','we':'うぇ','vu':'ゔ'}
for consonant, letters in zip(('', 'k','g','s','z','t','d','n','h','b','p','m','r'),
        ('あいうえお','かきくけこ','がぎぐげご','さしすせそ','ざじずぜぞ','たちつてと',
         'だぢづでど','なにぬねの','はひふへほ','ばびぶべぼ','ぱぴぷぺぽ','まみむめも','らりるれろ')):
    KANA.update((consonant+v, ch) for v,ch in zip('aiueo',letters))
for prefix, ch in zip(('ky','gy','sh','sy','j','zy','ch','ty','ny','hy','by','py','my','ry'),
                      'きぎししじじちちにひびぴみり'):
    KANA.update((prefix+v,ch+y) for v,y in zip('auo','ゃゅょ'))
for prefix,ch in [('f','ふ'),('v','ゔ'),('ts','つ')]:
    KANA.update((prefix+v,ch+y) for v,y in zip('aieo','ぁぃぇぉ'))
KANA.update({'she':'しぇ','che':'ちぇ','je':'じぇ'})


def kana(source):
    text = re.sub(r'[\s-]', '', source.lower())
    katakana = source.startswith('!')
    text = text.replace('!', '')
    out = last = ''
    while text:
        if text[0] == ':' and out:
            out += 'ー' if katakana else {'a':'あ','i':'い','u':'う','e':'い','o':'う'}.get(last, '')
            text = text[1:]
        elif text[0] == 'n' and (len(text)==1 or text[1] not in 'aiueoy'):
            out += 'ん'
            text = text[1:].lstrip("'")
        elif len(text)>1 and (text[0]==text[1] and text[0] not in 'aiueo' or text.startswith('tch')):
            out += 'っ'
            text = text[1:]
        else:
            token = next((text[:n] for n in (3,2,1) if text[:n] in KANA), None)
            if not token:
                return ''
            out += KANA[token]
            last = token[-1]
            text = text[len(token):]
    return ''.join(chr(ord(c)+96) if 'ぁ'<=c<='ゖ' else c for c in out) if katakana else out
