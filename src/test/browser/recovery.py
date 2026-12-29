import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
attempts=[]
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        status=200
        mime="text/html"
        if self.path=='/startup.js':
            mime='text/javascript'
            body=Path('src/main/resources/static/startup.js').read_bytes()
        elif self.path=='/actuator/health':
            mime='application/json'
            body=b'{"status":"UP"}'
        elif self.path=='/':
            attempts.append(self.headers.get('Sec-Fetch-Mode'))
            status=502 if len(attempts) in (2,3) else 200
            body=b'''<h1>Login</h1><!-- /app.js --><script>navigator.serviceWorker.register('/startup.js')</script>''' if status==200 else b'Bad gateway'
        else:
            status=404
            body=b''
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(body)
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    p=b.new_page()
    p.goto('http://127.0.0.1:'+str(server.server_port))
    p.wait_for_function('navigator.serviceWorker.controller !== null')
    p.reload(wait_until='domcontentloaded')
    expect(p.locator('h1')).to_have_text('Opening your workspace')
    expect(p.locator('h1')).to_have_text('Login',timeout=16000)
    print(attempts)
    assert len(attempts)==5 and attempts[2:4]==['cors','cors']
    b.close()
server.shutdown()
