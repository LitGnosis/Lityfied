from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
  super().end_headers()
ThreadingHTTPServer(('127.0.0.1',19187),partial(Handler,directory='public')).serve_forever()
