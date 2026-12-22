#!/usr/bin/env python3
"""The art library: fetch originals, check each licence, cut the plates.
Needs Python 3 and Pillow. Never runs in a normal build, because the finished plates are committed.

  python3 -I scripts/art.py fetch <work>   download every source in docs/design/art.json into <work>, outside the repository
  python3 -I scripts/art.py build <work>   cut public/art, src/ui/art-plates.ts and the artwork part of ASSETS.md

fetch reads the museum's own record for every work and stops when that record does not say CC0 or public domain.
It writes what it read, with the date, into docs/design/art.json.
Plates are stored as grey ink on white paper. The theme's CSS gives them their colour."""
import datetime,io,json,os,re,subprocess,sys,time
from concurrent.futures import ProcessPoolExecutor,ThreadPoolExecutor
from PIL import Image,ImageOps
Image.MAX_IMAGE_PIXELS=None

ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
SPEC=f'{ROOT}/docs/design/art.json'
BUCKET='https://smithsonian-open-access.s3-us-west-2.amazonaws.com'
AIC='https://api.artic.edu/api/v1/artworks'
TODAY=datetime.date.today().isoformat()
BUDGET={'header':205_000,'plate':200_000,'empty':64_000,'scene':78_000,'creature':30_000,'ornament':50_000}

def curl(url):
    r=subprocess.run(['curl','-sSfL','--retry','3','-m','180','-H','User-Agent: art-research/1.0',url],capture_output=True)
    if r.returncode: raise IOError(f'{url}: {r.stderr.decode()[:200]}')
    return r.stdout

def short(name):
    """'After: Jan van der Straet, called Stradanus, Flemish, 1523–1605' becomes 'after Jan van der Straet'."""
    role,_,rest=name.partition(': ')
    who=re.split(r', | \(',rest or role)[0].strip()
    return ('after ' if role=='After' else '')+who

def smithsonian(wanted):
    """Read the unit's metadata shards and return the record of every wanted image, each marked CC0 by its own record."""
    found={}
    shards=curl(f'{BUCKET}/metadata/edan/chndm/index.txt').decode().split()
    def scan(url):
        for line in curl(url).decode('utf8','replace').splitlines():
            if not any(i in line for i in wanted): continue
            row=json.loads(line); body=row['content']; about=body['descriptiveNonRepeating']
            for m in about.get('online_media',{}).get('media',[]):
                if m.get('idsId') not in wanted: continue
                if m['usage']['access']!='CC0': raise SystemExit(f"{m['idsId']} is not CC0")
                text=body.get('freetext',{})
                names=[f"{n['label']}: {n['content']}" for n in text.get('name',[])]
                found[m['idsId']]=dict(title=row['title'],artist=short(names[0]) if names else 'Unknown maker',
                    names='; '.join(names) or 'Unknown maker',date=(text.get('date') or [{'content':'undated'}])[0]['content'],
                    museum='Cooper Hewitt, Smithsonian Design Museum',credit=(text.get('creditLine') or [{'content':''}])[0]['content'],
                    record=about.get('record_link') or about.get('guid'),image=f"{BUCKET}/media/chsdm/{m['idsId']}.jpg",
                    check={'usage.access':'CC0','metadata_usage':about['metadata_usage']['access']},checked=TODAY)
    with ThreadPoolExecutor(12) as pool: list(pool.map(scan,shards))
    return found

def chicago(key):
    fields='title,artist_title,artist_display,date_display,image_id,is_public_domain,copyright_notice,credit_line,main_reference_number'
    d=json.loads(curl(f'{AIC}/{key[4:]}?fields={fields}'))['data']
    if d['is_public_domain'] is not True or d['copyright_notice']: raise SystemExit(f'{key} is not public domain')
    base=f"https://www.artic.edu/iiif/2/{d['image_id']}"
    native=json.loads(curl(base+'/info.json'))['width']
    # The server redirects some works from 1686 pixels to 843, though it serves the same work at 1200.
    for width in (min(1686,native),min(1200,native)):
        url=f'{base}/full/{width},/0/default.jpg'; time.sleep(1)
        data=curl(url)
        if Image.open(io.BytesIO(data)).width==width: break
    return dict(title=d['title'],artist=d['artist_title'] or 'Unknown maker',names=' '.join(d['artist_display'].split('\n')),
        date=d['date_display'],museum='Art Institute of Chicago, '+d['main_reference_number'],credit=d['credit_line'],
        record=f'https://www.artic.edu/artworks/{key[4:]}',image=url,data=data,
        check={'is_public_domain':True,'copyright_notice':None},checked=TODAY)

def fetch(work):
    spec=json.load(open(SPEC)); wanted={p['source'] for p in spec['plates']}
    records=smithsonian({i for i in wanted if not i.startswith('aic-')})
    for key in sorted(wanted):
        if key.startswith('aic-'): records[key]=chicago(key)
    if missing:=wanted-records.keys(): raise SystemExit(f'No record found for {missing}')
    os.makedirs(work,exist_ok=True)
    for key,r in records.items():
        file=f'{work}/{key}.jpg'; data=r.pop('data',None)
        if data or not os.path.exists(file): open(file,'wb').write(data or curl(r['image']))
    spec['sources']=dict(sorted(records.items()))
    json.dump(spec,open(SPEC,'w'),indent=1,ensure_ascii=False)
    print(len(records),'licences checked')

def cut(p,work):
    im=Image.open(f"{work}/{p['source']}.jpg"); x,y,w,h=p['crop']; size=im.size
    im.draft(None,(round(p['width']/w),round(p['width']/w*size[1]/size[0]))) # read a huge scan at the smallest scale that is enough
    colour=p.get('tone')=='colour'
    im=im.convert('RGB' if colour else 'L'); W,H=im.size
    im=im.crop((round(x*W),round(y*H),round((x+w)*W),round((y+h)*H)))
    if im.width>p['width']: im=im.resize((p['width'],round(im.height*p['width']/im.width)),Image.LANCZOS)
    # Paintings and dark mezzotints keep their greys. Line prints get their paper levelled to white.
    if not colour: im=ImageOps.autocontrast(im,cutoff=(1,1 if p.get('tone')=='paint' else 18))
    limit=BUDGET[p['roles'][0]]
    # Dense hatching compresses badly. A smaller sharp plate looks better than a large smeared one.
    while True:
        for quality in range(72,41,-6):
            out=io.BytesIO(); im.save(out,'WEBP',quality=quality,method=6)
            if out.tell()<=limit: break
        else:
            im=im.resize((round(im.width*.92),round(im.height*.92)),Image.LANCZOS); continue
        break
    open(f"{ROOT}/public/art/{p['id']}.webp",'wb').write(out.getvalue())
    return im.size,out.tell(),quality

def cached(p,work):
    """Cutting every plate takes minutes, so <work> remembers which entries have not changed."""
    file=f"{work}/{p['id']}.cut.json"; key=json.dumps([p['source'],os.path.getsize(f"{work}/{p['source']}.jpg"),p['crop'],p['width'],p.get('tone'),BUDGET[p['roles'][0]]])
    if os.path.exists(file) and os.path.exists(f"{ROOT}/public/art/{p['id']}.webp"):
        old=json.load(open(file))
        if old['key']==key: return old['result']
    result=cut(p,work); json.dump({'key':key,'result':result},open(file,'w')); return result

def ts(v): return json.dumps(v,ensure_ascii=False).replace('\\"','\0').replace("'","\\'").replace('"',"'").replace('\0','"')

def build(work):
    spec=json.load(open(SPEC)); rows=[]; total=0; os.makedirs(f'{ROOT}/public/art',exist_ok=True)
    keep={p['id']+'.webp' for p in spec['plates']}
    for old in os.listdir(f'{ROOT}/public/art'):
        if old.endswith('.webp') and old not in keep: os.remove(f'{ROOT}/public/art/{old}')
    with ProcessPoolExecutor(3) as pool: done=list(pool.map(cached,spec['plates'],[work]*len(spec['plates'])))
    for p,((w,h),size,q) in zip(spec['plates'],done):
        total+=size; s=spec['sources'][p['source']]
        print(f"{p['id']:<24}{w}x{h}  {size//1024} KB  q{q}")
        extra=''.join(f',{k}:{ts(p[k])}' for k in('tabs','emptyTabs','scenes','creatures','types') if k in p)
        rows.append(f""" {{id:{ts(p['id'])},file:{ts('/art/'+p['id']+'.webp')},width:{w},height:{h},
  alt:{ts(p['alt'])},
  title:{ts(s['title'])},artist:{ts(s['artist'])},date:{ts(s['date'])},
  source:{ts(s['record'])},licence:'CC0 1.0',focus:{ts(p.get('focus','50% 50%'))},
  roles:{ts(p['roles'])}{extra}}}""")
    open(f'{ROOT}/src/ui/art-plates.ts','w').write('// Written by scripts/art.py from docs/design/art.json. Edit that file, not this one.\n'
        "import type {Plate} from './art.ts'\n\nexport const plates:Plate[]=[\n"+',\n'.join(rows)+'\n]\n')
    credits(spec); print(len(rows),'plates,',total//1024,'KB')

def credits(spec):
    uses={}
    for p in spec['plates']: uses.setdefault(p['source'],[]).append(p['id'])
    text=[]
    for key,ids in sorted(uses.items(),key=lambda x:spec['sources'][x[0]]['title']):
        s=spec['sources'][key]; checks=', '.join(f'`{k}` = `{json.dumps(v)}`' for k,v in s['check'].items())
        text.append(f"- **{s['title']}**. {s['names']}. {s['date']}. {s['museum']}. {s['credit']}\n"
            f"  [Record]({s['record']}), [original]({s['image']}). CC0 1.0, checked {s['checked']}: {checks}. Used in {', '.join(f'`{i}`' for i in ids)}.")
    file=f'{ROOT}/ASSETS.md'; old=open(file).read(); a,b='<!-- art:start -->','<!-- art:end -->'
    head,_,rest=old.partition(a); tail=rest.partition(b)[2]
    open(file,'w').write(f"{head}{a}\n"+'\n'.join(text)+f"\n{b}{tail}")

if __name__=='__main__':
    if len(sys.argv)!=3 or sys.argv[1] not in('fetch','build'): raise SystemExit(__doc__)
    {'fetch':fetch,'build':build}[sys.argv[1]](sys.argv[2])
