"""Preview the dictionary without exposing other files from the repository."""
import argparse
import socket
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
FILES = {'/': ('Siyu.html','text/html; charset=utf-8'),
         '/Siyu.html': ('Siyu.html','text/html; charset=utf-8'),
         '/manifest.webmanifest': ('manifest.webmanifest','application/manifest+json'),
         '/sw.js': ('sw.js','application/javascript'),
         '/icon.svg': ('icon.svg','image/svg+xml')}


class Page(BaseHTTPRequestHandler):
    def content(self, name):
        return (ROOT / name).read_bytes()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path not in FILES:
            self.send_error(404)
            return
        name, mime = FILES[path]
        body = self.content(name)
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-cache')
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--lan',action='store_true',help='Allow other devices on this network to load the dictionary')
    parser.add_argument('--port',type=int,default=8090)
    args = parser.parse_args()
    host='0.0.0.0' if args.lan else '127.0.0.1'
    with ThreadingHTTPServer((host,args.port), Page) as server:
        ips=socket.gethostbyname_ex(socket.gethostname())[2] if args.lan else [host]
        for ip in ips:
            print(f'http://{ip}:{server.server_port}/',flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
