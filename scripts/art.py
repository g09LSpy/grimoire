#!/usr/bin/env python3
"""The art library: fetch originals, check each licence, make the pictures.
Needs Python 3, Pillow and NumPy. Never runs in a normal build, because the finished pictures are committed.

  python3 scripts/art.py fetch <work>   get every source in docs/design/art.json into <work>, outside the repository
  python3 scripts/art.py build <work>   make public/art, src/ui/art-plates.ts and the picture part of ASSETS.md

A museum work must be CC0 or public domain in the museum's own record. A Battle for Wesnoth file must have a row in the
release's copyrights.csv that names a Creative Commons licence and the file's own MD5. Flare's art is CC BY-SA 3.0 as a whole.
fetch stops when a check fails, and writes what it read, with the date, into docs/design/art.json."""
import csv,datetime,hashlib,io,json,os,re,subprocess,sys,tarfile,time
from concurrent.futures import ProcessPoolExecutor,ThreadPoolExecutor
from PIL import Image,ImageOps
import art_paint as paint

ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
SPEC=f'{ROOT}/docs/design/art.json'
BUCKET='https://smithsonian-open-access.s3-us-west-2.amazonaws.com'
UNITS={'CHSDM':('chndm','chsdm','Cooper Hewitt, Smithsonian Design Museum'),'SAAM':('saam','saam','Smithsonian American Art Museum')}
AIC='https://api.artic.edu/api/v1/artworks'
TODAY=datetime.date.today().isoformat()
BUDGET={'header':270_000,'scene':86_000,'creature':62_000,'portrait':38_000,'ornament':50_000}
WESNOTH='https://sourceforge.net/projects/wesnoth/files/wesnoth-1.18/wesnoth-1.18.4/wesnoth-1.18.4.tar.bz2'
FLARE='http://archive.ubuntu.com/ubuntu/pool/universe/f/flare-game/flare-game_1.14-1_all.deb'
MODS={'flare':'fantasycore','flare2':'empyrean_campaign'}
LICENCES={'CC0 1.0':'https://creativecommons.org/publicdomain/zero/1.0/','CC BY-SA 3.0':'https://creativecommons.org/licenses/by-sa/3.0/',
    'CC BY-SA 4.0':'https://creativecommons.org/licenses/by-sa/4.0/'}

def curl(url):
    r=subprocess.run(['curl','-sSfL','--retry','3','-m','900','-H','User-Agent: art-research/1.0',url],capture_output=True)
    if r.returncode: raise IOError(f'{url}: {r.stderr.decode()[:200]}')
    return r.stdout

def short(name):
    """'After: Jan van der Straet, called Stradanus, Flemish, 1523–1605' becomes 'after Jan van der Straet'."""
    role,_,rest=name.partition(': ')
    who=re.split(r', | \(',rest or role)[0].strip()
    return ('after ' if role=='After' else '')+who

def smithsonian(wanted):
    """Read the metadata shards of each museum and return the record of every wanted image, each marked CC0 by its own record."""
    found={}
    def scan(job):
        (index,media,museum),url=job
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
                    museum=museum,credit=(text.get('creditLine') or [{'content':''}])[0]['content'],
                    record=about.get('record_link') or about.get('guid'),image=f"{BUCKET}/media/{media}/{m['idsId']}.jpg",
                    licence='CC0 1.0',check={'usage.access':'CC0','metadata_usage':about['metadata_usage']['access']},checked=TODAY)
    jobs=[]
    for unit in {i.split('-')[0] for i in wanted}:
        jobs+=[(UNITS[unit],url) for url in curl(f'{BUCKET}/metadata/edan/{UNITS[unit][0]}/index.txt').decode().split()]
    with ThreadPoolExecutor(12) as pool: list(pool.map(scan,jobs))
    return found

def package(work,key):
    """A file from a released game. The release says who made it and on what terms."""
    name,_,path=key.partition(':')
    if name=='wesnoth':
        root=f'{work}/wesnoth-1.18.4'
        rows={r[1]:r for r in csv.reader(open(f'{root}/copyrights.csv',encoding='utf8'))}
        _,_,licence,author,note,_,md5=rows[path]
        if hashlib.md5(open(f'{root}/{path}','rb').read()).hexdigest()!=md5: raise SystemExit(f'{path} is not the file its licence row describes')
        if licence!='CC BY-SA 4.0': raise SystemExit(f'{path} is {licence}')
        who=', '.join(re.sub(r'^\s*(.*?)\s*\((.*)\)$',lambda m:f'{m[1]} ({m[2]})' if m[1] else m[2],a) for a in author.split(';'))
        return dict(title=nice(path),artist='Unknown artist, Battle for Wesnoth' if who=='unknown' else who,
            names=f'{who} (as named in the release)',date='in release 1.18.4',museum='Battle for Wesnoth 1.18.4',credit='',path=path,record=WESNOTH,
            image=WESNOTH,licence=licence,check={'copyrights.csv licence':licence,'copyrights.csv author':author,'MD5':md5},checked=TODAY)
    file=flare(work,key); mod=MODS[name]
    return dict(title=nice(path),artist='Clint Bellanger, Justin Nichol and the Flare artists',
        names='Clint Bellanger and Justin Nichol (lead artists), Blarumyrran, Jessica Cox, Sarah Benalene, Scrittl, Stefan Beller',
        date='in release 1.14',museum='Flare: Empyrean Campaign 1.14',credit='',path=f'mods/{mod}/{path}',record='https://flarerpg.org/',image=FLARE,licence='CC BY-SA 3.0',
        check={'debian/copyright, Files: *':'CC-BY-SA-3.0+','MD5':hashlib.md5(open(file,'rb').read()).hexdigest()},checked=TODAY)

def nice(path):
    words=re.sub(r'^trow[_ ](story|intro)[_ ]\w+?(-|$)',lambda m:'' if m[2] else m[0],os.path.splitext(os.path.basename(path))[0])
    words=re.sub(r'[-_]+',' ',words or os.path.basename(path)).strip()
    return words[:1].upper()+words[1:]

def flare(work,key):
    name,_,path=key.partition(':'); return f'{work}/flare/usr/share/games/flare/mods/{MODS[name]}/{path}'

def original(work,key):
    if key.startswith('wesnoth:'): return f'{work}/wesnoth-1.18.4/{key[8:]}'
    return flare(work,key) if key.startswith('flare') else f'{work}/{key}.jpg'

def unpack(work,names):
    if 'wesnoth' in names and not os.path.exists(f'{work}/wesnoth-1.18.4'):
        open(f'{work}/wesnoth.tar.bz2','wb').write(curl(WESNOTH+'/download'))
        with tarfile.open(f'{work}/wesnoth.tar.bz2') as tar: tar.extractall(work,filter='data')
    if 'flare' in names and not os.path.exists(f'{work}/flare'):
        open(f'{work}/flare.deb','wb').write(curl(FLARE)); subprocess.run(['dpkg-deb','-x',f'{work}/flare.deb',f'{work}/flare'],check=True)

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
        licence='CC0 1.0',check={'is_public_domain':True,'copyright_notice':None},checked=TODAY)

def sources(p): return [p['source'],*p.get('also',[]),*([p['ground']] if 'ground' in p else [])]

def fetch(work):
    spec=json.load(open(SPEC)); wanted={s for p in spec['plates'] for s in sources(p)}
    os.makedirs(work,exist_ok=True); games={s for s in wanted if ':' in s}
    unpack(work,{s.split(':')[0] for s in games})
    old=spec['sources']; records={s:package(work,s) for s in games}
    # A museum work is asked about once. Delete its entry, or its file in <work>, to ask again.
    known={s for s in wanted-games if s in old and os.path.exists(original(work,s))}
    for s in known: records[s]={'licence':'CC0 1.0',**old[s]}
    rest=wanted-games-known
    if smith:={i for i in rest if not i.startswith('aic-')}: records.update(smithsonian(smith))
    for key in sorted(rest):
        if key.startswith('aic-'): records[key]=chicago(key)
    if missing:=wanted-records.keys(): raise SystemExit(f'No record found for {missing}')
    for key in rest:
        r=records[key]; data=r.pop('data',None); file=original(work,key)
        if data or not os.path.exists(file): open(file,'wb').write(data or curl(r['image']))
    spec['sources']=dict(sorted(records.items()))
    json.dump(spec,open(SPEC,'w'),indent=1,ensure_ascii=False)
    print(len(records),'licences checked')

def opened(work,key,width=None):
    im=Image.open(original(work,key))
    if width: im.draft(None,(width,width)) # read a huge scan at the smallest scale that is enough
    return im if im.mode=='RGBA' else im.convert('RGB')

def make(p,work):
    kind=p['make']
    if kind=='stage':
        figure=opened(work,p['source']).convert('RGBA')
        if 'colour' in p: figure=Image.merge('RGBA',(*paint.lift(figure,1.05,p['colour']).split(),figure.getchannel('A')))
        im=paint.stage(figure,opened(work,p['ground'],1600).convert('RGB'),p)
    else:
        need=round(p['width']/p['crop'][2]); im=opened(work,p['source'],need*2)
        if kind=='hero': im=paint.hero(im,opened(work,p['also'][0]))
        im=paint.shrink(paint.crop(im,p['crop']),p['width'])
        if kind=='tint': im=paint.tint(im,opened(work,p['ground'],1600).convert('RGB'),p)
        if 'lift' in p: im=paint.lift(im,*p['lift'])
        if p.get('mirror'): im=ImageOps.mirror(im)
    limit=BUDGET[p['roles'][0]]
    # A smaller sharp picture looks better than a large smeared one.
    while True:
        for quality in range(86,65,-4):
            out=io.BytesIO(); im.save(out,'WEBP',quality=quality,method=6)
            if out.tell()<=limit: break
        else:
            im=im.resize((round(im.width*.93),round(im.height*.93)),Image.LANCZOS); continue
        break
    open(f"{ROOT}/public/art/{p['id']}.webp",'wb').write(out.getvalue())
    return im.size,out.tell(),quality

def cached(p,work):
    """Making every picture takes minutes, so <work> remembers which entries have not changed."""
    code=hashlib.md5(open(paint.__file__,'rb').read()).hexdigest() if p['make']!='cut' else ''
    file=f"{work}/{p['id']}.cut.json"
    key=json.dumps([{k:v for k,v in p.items() if k not in('alt','title','focus','creatures','types','people','scenes','tabs','emptyTabs')},BUDGET[p['roles'][0]],code],sort_keys=True)
    if os.path.exists(file) and os.path.exists(f"{ROOT}/public/art/{p['id']}.webp"):
        old=json.load(open(file))
        if old['key']==key: return old['result']
    result=make(p,work); json.dump({'key':key,'result':result},open(file,'w')); return result

def changes(p):
    done={'cut':'cropped and resized','tint':'cropped, resized and tinted over a softened painting','stage':'set on a painted background with new light and shadow, and resized',
        'hero':'turned to night, mirrored and cropped, with a red moon and the recoloured wyrm added'}[p['make']]
    return done+(', brightened' if 'lift' in p else '')+(', mirrored' if p.get('mirror') else '')

def licence(p,all_sources):
    """The strictest licence among the parts. CC BY-SA parts keep the whole picture CC BY-SA, in the newest version used."""
    found={all_sources[s]['licence'] for s in sources(p)}
    return max(found,key=list(LICENCES).index)

def ts(v): return json.dumps(v,ensure_ascii=False).replace('\\"','\0').replace("'","\\'").replace('"',"'").replace('\0','"')

def credit(s): return {'title':s['title'],'artist':s['artist'],'date':s['date'],'from':s['museum'],'source':s['record'],'licence':s['licence'],**({'path':s['path']} if 'path' in s else {})}

def build(work):
    spec=json.load(open(SPEC)); src=spec['sources']; rows=[]; total=0; os.makedirs(f'{ROOT}/public/art',exist_ok=True)
    keep={p['id']+'.webp' for p in spec['plates']}
    for old in os.listdir(f'{ROOT}/public/art'):
        if old.endswith('.webp') and old not in keep: os.remove(f'{ROOT}/public/art/{old}')
    with ProcessPoolExecutor(3) as pool: done=list(pool.map(cached,spec['plates'],[work]*len(spec['plates'])))
    names=[]; index={}
    for p in spec['plates']:
        for s in sources(p):
            if s not in index: index[s]=len(names); names.append(' '+ts(credit(src[s])))
    for p,((w,h),size,q) in zip(spec['plates'],done):
        total+=size; s=src[p['source']]
        print(f"{p['id']:<28}{w}x{h}  {size//1024} KB  q{q}")
        extra=''.join(f',{k}:{ts(p[k])}' for k in('tabs','emptyTabs','scenes','creatures','types','people') if k in p)
        rows.append(f""" {{id:{ts(p['id'])},file:{ts('/art/'+p['id']+'.webp')},width:{w},height:{h},
  alt:{ts(p['alt'])},
  title:{ts(p.get('title',s['title']))},artist:{ts(s['artist'])},date:{ts(s['date'])},
  source:{ts(s['record'])},licence:{ts(licence(p,src))},changes:{ts(changes(p))},parts:{[index[x] for x in sources(p)]},
  focus:{ts(p.get('focus','50% 50%'))},roles:{ts(p['roles'])}{extra}}}""")
    open(f'{ROOT}/src/ui/art-plates.ts','w').write('// Written by scripts/art.py from docs/design/art.json. Edit that file, not this one.\n'
        "import type {Credit,Plate} from './art.ts'\n\n// The works the pictures are made from. A picture's parts are positions in this list.\nexport const works:Credit[]=[\n"+',\n'.join(names)+
        '\n]\n\nexport const plates:Plate[]=[\n'+',\n'.join(rows)+'\n]\n')
    credits(spec); print(len(rows),'pictures,',total//1024,'KB')

def credits(spec):
    uses={}; src=spec['sources']
    for p in spec['plates']:
        for s in sources(p): uses.setdefault(s,[]).append(p)
    groups={'Works under Creative Commons Attribution-ShareAlike':[],'Works in the public domain (CC0 1.0)':[]}
    for key,made in sorted(uses.items(),key=lambda x:(src[x[0]]['museum'],src[x[0]]['title'])):
        s=src[key]; checks=', '.join(f'`{k}` = `{json.dumps(v,ensure_ascii=False)}`' for k,v in s['check'].items())
        used=', '.join(f"`{p['id']}` ({changes(p)}; {licence(p,src)})" for p in made)
        where=f"File `{s['path']}` in [{s['museum']}]({s['image']})" if 'path' in s else f"{s['museum']}. {s['credit']}. [Record]({s['record']}), [original]({s['image']})"
        groups[list(groups)[s['licence']=='CC0 1.0']].append(f"- **{s['title']}**. {s['names']}. {s['date']}. {where}\n"
            f"  [{s['licence']}]({LICENCES[s['licence']]}), checked {s['checked']}: {checks}. Used in {used}.")
    text='\n\n'.join(f'### {name}\n'+'\n'.join(rows) for name,rows in groups.items())
    file=f'{ROOT}/ASSETS.md'; old=open(file).read(); a,b='<!-- art:start -->','<!-- art:end -->'
    head,_,rest=old.partition(a); tail=rest.partition(b)[2]
    open(file,'w').write(f"{head}{a}\n{text}\n{b}{tail}")

if __name__=='__main__':
    if len(sys.argv)!=3 or sys.argv[1] not in('fetch','build'): raise SystemExit(__doc__)
    {'fetch':fetch,'build':build}[sys.argv[1]](sys.argv[2])
