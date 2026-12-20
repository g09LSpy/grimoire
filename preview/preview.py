"""Start a loopback-only browser preview. No files outside dist are served."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json, mimetypes, sys, webbrowser
from urllib.request import urlopen
import threading

root = Path(__file__).resolve().parent / "dist"
if not root.is_dir(): root = root.parent.parent / "dist"
paths = {"/" + p.relative_to(root).as_posix():p for p in root.rglob("*") if p.is_file() and root in p.resolve().parents}
paths["/"] = paths["/index.html"]
address = "127.0.0.1:48964"
mime = {".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".json":"application/json"}

class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if self.headers.get("Host") != address or path not in paths:
            return self.send_error(404)
        item = paths[path]
        data = item.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type",mime.get(item.suffix) or mimetypes.guess_type(str(item))[0] or "application/octet-stream")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-cache")
        self.send_header("Cross-Origin-Resource-Policy","same-origin")
        self.end_headers()
        self.wfile.write(data)
    def log_message(self,*args): pass

url = "http://" + address
with ThreadingHTTPServer(("127.0.0.1",48964), Site) as server:
    if "--check" in sys.argv:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        manifest = json.loads((root / "sw.js").read_text(encoding="utf-8").split("files=",1)[1].split(", version=",1)[0])
        for p in manifest + ["/sw.js"]:
            with urlopen(url+p,timeout=4) as res:
                assert res.read() == paths[p].read_bytes(),p
        print("Verified",len(manifest)+1,"responses")
        server.shutdown()
    else:
        print("Grimoire 0.5.0 preview",url,"  Close this window to stop serving.")
        webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
