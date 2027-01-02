"""Loopback-only desktop launcher. No external API or file browsing."""
import argparse
import http.client
import json
import os
import subprocess
import time
import webbrowser
from contextlib import closing
from http.server import ThreadingHTTPServer
from pathlib import Path

from tools import lookup
from tools.index_local import DATABASE, LOCAL
from tools.preview import Page
from tools.translate_local import MODEL, Translator

PORT = 14893


class Desktop(Page):
    def log_message(self, *args):
        # Do not log searches or depend on stderr under pythonw.exe.
        pass

    def valid_host(self):
        if self.headers.get('Host') != self.server.address:
            self.send_error(403)
            return False
        return True

    def content(self, name):
        data = super().content(name)
        if name == 'Siyu.html':
            mode = b'desktop' if self.server.database else b'portable'
            attrs = b' data-'+mode+b'="true"'
            if (self.server.assets/'pen.ttf').is_file():
                attrs += b' data-pen="true"'
            if (self.server.assets/'nom-classes.json').is_file():
                attrs += b' data-classes="true"'
            data = data.replace(b'<html lang="ru">', b'<html lang="ru"'+attrs+b'>',1)
        return data

    def reply(self, body):
        data = json.dumps(body,ensure_ascii=False,separators=(',',':')).encode()
        self.send_response(200)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.valid_host():
            return
        if self.path in ('/pen.ttf','/nom-classes.json'):
            path=self.server.assets/self.path[1:]
            if not path.is_file():
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type','font/ttf' if path.suffix=='.ttf' else 'application/json')
            self.send_header('Content-Length',str(path.stat().st_size))
            self.send_header('Cross-Origin-Resource-Policy','same-origin')
            self.send_header('Cache-Control','private, max-age=3600')
            self.end_headers()
            import shutil
            with path.open('rb') as stream:
                shutil.copyfileobj(stream,self.wfile)
            return
        if self.path == '/status':
            self.server.active = time.monotonic()
            self.reply('Siyu desktop v1')
        else:
            super().do_GET()

    def stream(self,catalog,options):
        from itertools import islice
        self.send_response(200)
        self.send_header('Content-Type','application/x-ndjson; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Connection','close')
        self.end_headers()
        self.close_connection=True
        rows=catalog.scan(options)
        try:
            while batch:=list(islice(rows,96)):
                self.server.active=time.monotonic()
                docs=lookup.decorate([catalog.enrich(d) for d in batch],self.server.translator,preview=True)
                self.wfile.write(json.dumps(docs,ensure_ascii=False).encode()+b'\n')
        except ConnectionError:
            pass
        finally:
            rows.close()

    def do_POST(self):
        if not self.valid_host():
            return
        if (not self.server.database or self.path != '/api' or self.headers.get('Origin') != 'http://'+self.server.address
                or self.headers.get_content_type() != 'application/json'):
            self.send_error(403)
            return
        self.server.active = time.monotonic()
        try:
            n = int(self.headers.get('Content-Length','0'))
            if not 0 < n <= 65536:
                raise ValueError()
            o = json.loads(self.rfile.read(n))
            if not isinstance(o,dict):
                raise ValueError()
            with lookup.library(self.server.database) as catalog:
                if o['action']=='scan':
                    return self.stream(catalog,o)
                if o['action']=='info':
                    result = catalog.info()
                    result['translator'] = (self.server.assets/MODEL/'model/model.bin').is_file()
                elif o['action']=='article':
                    result = catalog.article(o['terms'])
                elif o['action']=='find':
                    result = lookup.decorate(catalog.search(o),self.server.translator,preview=True)
                elif o['action'] in ('get','translate'):
                    d = catalog.fetch(o['id'])
                    result = lookup.decorate([d],self.server.translator,o['action']=='translate')[0] if d else None
                else:
                    raise ValueError()
        except (ValueError,TypeError,KeyError,AttributeError):
            self.send_error(400)
            return
        except (ImportError,RuntimeError,OSError):
            self.send_error(503)
            return
        self.reply(result)


def server(port, database=DATABASE):
    if database:
        with lookup.library(database) as catalog:
            catalog.info()
    service = ThreadingHTTPServer(('127.0.0.1',port),Desktop)
    service.address = '127.0.0.1:'+str(service.server_port)
    service.database = database
    service.assets = database.parent if database else LOCAL
    service.translator = Translator(database.parent) if database else None
    service.active = time.monotonic()
    return service


def installed_database():
    # A second checkout can reuse the user's existing local installation.
    roots = [LOCAL, Path.home() / 'cjkv-dict' / 'data' / 'raw']
    if os.environ.get('SIYU_DATA'):
        roots.insert(0, Path(os.environ['SIYU_DATA']))
    return next((root/'siyu.db' for root in roots if (root/'siyu.db').is_file()), None)


def window(address):
    url = 'http://'+address+'/'
    for root in ('PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'):
        for index in ('Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'):
            if os.environ.get(root):
                exe = Path(os.environ[root])/index
                if exe.is_file():
                    subprocess.Popen([str(exe), '--app='+url, '--no-first-run'])
                    return
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=PORT)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    database = installed_database()
    if database is None and args.port == PORT:
        # Keep the portable app separate from the private API and its storage.
        args.port += 1
    if args.open:
        address = '127.0.0.1:'+str(args.port)
        try:
            with closing(http.client.HTTPConnection(address,timeout=2)) as c:
                c.request('GET','/status')
                if c.getresponse().read(64)==b'"Siyu desktop v1"':
                    window(address)
                    return
        except (OSError,http.client.HTTPException):
            pass
    with server(args.port,database) as service:
        if args.open:
            window(service.address)
            service.timeout = 5
            while time.monotonic()-service.active < 600:
                service.handle_request()
        else:
            print('http://'+service.address+'/',flush=True)
            service.serve_forever()


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        LOCAL.mkdir(parents=True,exist_ok=True)
        (LOCAL/'desktop-error.log').write_text(traceback.format_exc(),encoding='utf8')
        if os.name=='nt':
            import ctypes
            ctypes.windll.user32.MessageBoxW(None,'Не удалось запустить словарь. Подробности в data/raw/desktop-error.log.','Siyu',16)
        raise
