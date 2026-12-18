"""Grimoire private host · Python 3.10+
Run in a dedicated Debian LXC as an unprivileged user.
Set GRIMOIRE_PASSWORD to a strong unique secret (16+ characters).
python3 Grimoire.py
Listens on localhost:8787. Use a private HTTPS reverse proxy on the same
container to access it from your devices. Login name is dm.
Export a JSON backup from the original app, import on the new host and
enable sync there. Back up the journal.json next to this file.
"""
import base64,hmac,json,os,pathlib,http.server,mimetypes,uuid
root=pathlib.Path(__file__).parent
page=(root/'index.html').read_bytes()
dist=root/'dist'
assets={}
if (dist/'sw.js').is_file():
 # Serve only files listed by the build. Never expose the journal or project tree.
 manifest=(dist/'sw.js').read_text(encoding='utf-8').splitlines()[0]
 for url in json.loads(manifest.removeprefix('const files=').split(', version=')[0])+['/sw.js']:
  target=(dist/(url[1:] or 'index.html')).resolve()
  if target.is_relative_to(dist.resolve()) and target.is_file():
   assets[url]=target
path=pathlib.Path(__file__).with_name('journal.json')
os.umask(0o077)
password=os.environ.get('GRIMOIRE_PASSWORD','')
if len(password)<16:raise SystemExit(__doc__)
auth='Basic '+base64.b64encode(('dm:'+password).encode()).decode()
class Handler(http.server.BaseHTTPRequestHandler):
 def reply(self,status,body=b'',kind='application/json'):
  self.send_response(status)
  if status==401:self.send_header('WWW-Authenticate','Basic realm="Grimoire"')
  self.send_header('Content-Type',kind)
  self.send_header('Content-Length',str(len(body)))
  self.send_header('Cache-Control','no-store')
  self.end_headers()
  self.wfile.write(body)
 def do_GET(self):
  if not hmac.compare_digest(self.headers.get('Authorization',''),auth):return self.reply(401)
  if self.command=='GET' and self.path in assets:
   asset=assets[self.path]
   kind={'.js':'text/javascript','.css':'text/css','.html':'text/html;charset=utf-8','.svg':'image/svg+xml','.md':'text/plain;charset=utf-8'}.get(asset.suffix)
   return self.reply(200,asset.read_bytes(),kind or mimetypes.guess_type(asset.name)[0] or 'application/octet-stream')
  static={'/seal192.png': 'image/png', '/seal512.png': 'image/png', '/manifest.webmanifest': 'application/manifest+json', '/sw.js': 'application/javascript', '/keep.png': 'image/png'}
  if self.path in static:return self.reply(200,(root/self.path[1:]).read_bytes(),static[self.path])
  if self.path=='/':return self.reply(200,page,'text/html;charset=utf-8')
  if self.path!='/journal':return self.reply(404)
  old=path.read_bytes() if path.exists() else b'null'
  if self.command=='GET':return self.reply(200,old)
  if self.headers.get('X-Grimoire')!='1':return self.reply(403)
  try:
   n=int(self.headers['Content-Length'])
   if not 0<n<=25000000:return self.reply(413)
   obj=json.loads(self.rfile.read(n))
   if obj['base']!=(json.loads(old) or {}).get('rev',''):return self.reply(409)
   if not isinstance(obj['data'],list) or not obj['rev']:return self.reply(400)
  except Exception:return self.reply(400)
  if path.exists():
   folder=root/'backups'
   folder.mkdir(exist_ok=True)
   (folder/(uuid.uuid4().hex+'.json')).write_bytes(old)
  tmp=path.with_suffix('.tmp')
  tmp.write_text(json.dumps(obj))
  tmp.replace(path)
  self.reply(200)
 do_PUT=do_GET
http.server.HTTPServer(('127.0.0.1',8787),Handler).serve_forever()
