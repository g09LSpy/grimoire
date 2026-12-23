#!/usr/bin/env python3
"""The art library: fetch originals, check each licence, make the pictures.
Needs Python 3, Pillow and NumPy. Never runs in a normal build, because the finished pictures are committed.

  python3 scripts/art.py fetch <work>   get every source in docs/design/art.json into <work>, outside the repository
  python3 scripts/art.py build <work>   make public/art, src/ui/art-plates.ts and the picture part of ASSETS.md

A museum work must be CC0 or public domain in the museum's own record; portraits show sitters it does not name. A Battle for Wesnoth file must have a row in the
release's copyrights.csv that names a Creative Commons licence and the file's own MD5. Flare's art is CC BY-SA 3.0 as a whole.
A file from a public repository is read at one fixed commit, whose own licence text must grant CC BY-SA for that folder and must
not list the file as an exception. A book plate must be public domain in the Biodiversity Heritage Library's own item list.
fetch stops when a check fails, and writes what it read, with the date, into docs/design/art.json."""
import csv,datetime,gzip,hashlib,io,json,os,re,subprocess,sys,tarfile,time
import urllib.parse
from concurrent.futures import ProcessPoolExecutor,ThreadPoolExecutor
from PIL import Image,ImageOps
import art_paint as paint
import art_items as things

ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
SPEC=f'{ROOT}/docs/design/art.json'
BUCKET='https://smithsonian-open-access.s3-us-west-2.amazonaws.com'
UNITS={'CHSDM':('chndm','chsdm','Cooper Hewitt, Smithsonian Design Museum'),'SAAM':('saam','saam','Smithsonian American Art Museum'),'NMAH':('nmah','nmah','National Museum of American History, Smithsonian')}
AIC='https://api.artic.edu/api/v1/artworks'
TODAY=datetime.date.today().isoformat()
BUDGET={'header':270_000,'scene':86_000,'creature':62_000,'kind':80_000,'portrait':38_000,'ornament':50_000,'item':25_000}
WESNOTH='https://sourceforge.net/projects/wesnoth/files/wesnoth-1.18/wesnoth-1.18.4/wesnoth-1.18.4.tar.bz2'
FLARE='http://archive.ubuntu.com/ubuntu/pool/universe/f/flare-game/flare-game_1.14-1_all.deb'
MODS={'flare':'fantasycore','flare2':'empyrean_campaign'}
# Public repositories, each at one commit. grant is a sentence that its licence file must contain, and folder is what that sentence covers.
REPOS={
    'arcmage':dict(repo='wtactics/art',commit='04d860676567986882adc94675da4e2e0a31feb8',file='README.MD',folder='WT/',museum='Arcmage (WTactics) art collection',
        grant='The art is licensed under a Creative Commons Attribution-ShareAlike 4.0 International License',licence='CC BY-SA 4.0'),
    'archaic':dict(repo='doofus-01/wesnoth-Archaic_Era',commit='726a3bbd353730fd1f59749085dc556e5a024db6',file='ART_LICENSE',folder='images/portraits/',museum='Archaic Era, an add-on for Battle for Wesnoth',
        grant='All art images in the "portraits" and "units" are original work under the CC BY-SA v4 license',licence='CC BY-SA 4.0'),
    'badmoon':dict(repo='doofus-01/wesnoth-Bad_Moon_Rising',commit='92dbd34d52aec7ceba9dbbdb27c261b2b7dd6df7',file='ART_LICENSE',folder='images/portraits/',museum='Bad Moon Rising, an add-on for Battle for Wesnoth',
        grant='All art images in the "portraits", "units", and "terrain" are original work under the CC BY-SA v4 license',licence='CC BY-SA 4.0'),
    # Version 0.3 of March 2017. Later versions hold newer pictures whose making we cannot check.
    'beast':dict(repo='FreezingMoon/AncientBeast',commit='b6050958504bb692e38e682dbe9c1f522bb31b1d',file='README.md',folder='media/artwork/',museum='Ancient Beast 0.3',
        grant='Artwork and audio can be remixed and shared under the same license',licence='CC BY-SA 3.0')}
BHL='https://bhl-open-data.s3.us-east-2.amazonaws.com'
LICENCES={'CC0 1.0':'https://creativecommons.org/publicdomain/zero/1.0/','Public domain':'https://creativecommons.org/publicdomain/mark/1.0/','CC BY-SA 3.0':'https://creativecommons.org/licenses/by-sa/3.0/',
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

def plain(text): return ' '.join(re.sub(r'<[^>]+>','',text).split())

def repository(work,key):
    """A file from a public repository. Its own licence text says who made it and on what terms."""
    name,_,path=key.partition(':'); r=REPOS[name]; base=f"https://raw.githubusercontent.com/{r['repo']}/{r['commit']}"
    text=curl(f"{base}/{r['file']}").decode(); said=plain(text)
    if r['grant'] not in said or (name=='beast' and 'CC-BY-SA 3.0: '+r['grant'] not in said): raise SystemExit(f"{r['file']} of {r['repo']} no longer grants {r['licence']}")
    stem=os.path.splitext(os.path.basename(path))[0]
    if not path.startswith(r['folder']) or f'portraits/{stem}.' in text: raise SystemExit(f'{key} is not covered by the grant')
    file=original(work,key); url=f'{base}/{urllib.parse.quote(path)}'
    if not os.path.exists(file): os.makedirs(os.path.dirname(file),exist_ok=True); open(file,'wb').write(curl(url))
    title=nice(path); check={r['file']:r['grant'],'commit':r['commit']}
    if name=='arcmage':
        # The README credits one artist for everything except the pieces it lists by name.
        artist='Santiago Iborra'; who=''
        for line in text.partition('except for the pieces below')[2].splitlines():
            if m:=re.match(r'\s*-\s*(.+)',line):
                if m[1].strip().lower()==stem.lower(): artist=re.split(r',| \(',who)[0]
            elif line.strip(): who=line.strip()
        if 'Santiago Iborra' not in text: raise SystemExit('The artist list has moved')
    elif name=='beast': title,_,artist=stem.partition('_by_'); title=title.replace('_',' '); artist=', '.join(artist.replace('_',' ').split(' and '))
    else: artist='doofus-01'
    date={'beast':'in version 0.3, 2017'}.get(name,'in commit '+r['commit'][:7])
    return dict(title=title,artist=artist,names=f'{artist} (as named in the repository)',date=date,museum=r['museum'],credit='',path=path,
        record=f"https://github.com/{r['repo']}/tree/{r['commit']}",image=url,licence=r['licence'],
        check={**check,'MD5':hashlib.md5(open(file,'rb').read()).hexdigest()},checked=TODAY)

def books(work,keys,signed):
    """Plates from old books. A key is bhl:<bar code>/<image>/<page id>. The library's item list says which books are in the public domain."""
    def table(name):
        for line in gzip.decompress(curl(f'{BHL}/data/{name}.txt.gz')).decode('utf-8-sig').splitlines(): yield line.split('\t')
    codes={k[4:].split('/')[0] for k in keys}; items={c[3]:c for c in table('item') if len(c)>17 and c[3] in codes}
    titles={c[0]:c for c in table('title') if c[0] in {i[1] for i in items.values()}}; found={}
    for key in keys:
        code,image,page=key[4:].split('/'); item=items[code]; status=item[16]
        if not re.match('public domain|not in copyright',status,re.I): raise SystemExit(f'{key}: {status}')
        curl(f'{BHL}/ocr/item-{int(item[0]):06d}/item-{int(item[0]):06d}-{int(page):08d}-{image}.txt') # the page number belongs to this image
        url=f'{BHL}/images/{code}/{code}_{image}.jp2'; data=curl(url); file=original(work,key)
        os.makedirs(os.path.dirname(file),exist_ok=True); Image.open(io.BytesIO(data)).convert('RGB').save(file,quality=95)
        book=re.split(r' : | / |, ein |; ',titles[item[1]][3])[0].strip(' :;'); title,artist=signed[key]
        found[key]=dict(title=title,artist=artist or 'Unknown artist',names=(f'{artist} (named on the plate or the title page)' if artist else 'Unknown artist')+f', in {book}'+(f', {item[6]}' if item[6] else ''),
            date=(re.findall(r'\((\d{4}(?:-\d{4})?)\)',item[6]) or [item[12]])[0],museum='Biodiversity Heritage Library',credit=f'{item[13]}',record=f'https://www.biodiversitylibrary.org/page/{page}',image=url,
            licence='Public domain',check={'item.txt CopyrightStatus':status,'BarCode':code,'MD5':hashlib.md5(data).hexdigest()},checked=TODAY)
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
    if key.startswith('bhl:'): return f'{work}/bhl/'+key[4:].replace('/','_')+'.jpg'
    if (name:=key.partition(':')[0]) in REPOS: return f'{work}/repos/{name}/{key[len(name)+1:]}'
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
    # The server redirects some works from 1686 pixels to 843. It serves some of them at 1200, and refuses others any width but its own.
    for width in dict.fromkeys((min(1686,native),min(1200,native),min(843,native))):
        time.sleep(1)
        try: got=curl(f'{base}/full/{width},/0/default.jpg')
        except IOError: continue
        url,data=f'{base}/full/{width},/0/default.jpg',got
        if Image.open(io.BytesIO(data)).width==width: break
    return dict(title=d['title'],artist=d['artist_title'] or 'Unknown maker',names=' '.join(d['artist_display'].split('\n')),
        date=d['date_display'],museum='Art Institute of Chicago, '+d['main_reference_number'],credit=d['credit_line'],
        record=f'https://www.artic.edu/artworks/{key[4:]}',image=url,data=data,
        licence='CC0 1.0',check={'is_public_domain':True,'copyright_notice':None},checked=TODAY)

def sources(p): return list(dict.fromkeys([p['source'],*p.get('also',[]),*(m['source'] for m in p.get('more',[])),*([p['ground']] if 'ground' in p else [])]))

def fetch(work):
    spec=json.load(open(SPEC)); wanted={s for p in spec['plates'] for s in sources(p)}
    os.makedirs(work,exist_ok=True); plates={s for s in wanted if s.startswith('bhl:')}
    shared={s for s in wanted if s.partition(':')[0] in REPOS}; games={s for s in wanted if ':' in s}-plates-shared
    unpack(work,{s.split(':')[0] for s in games})
    old=spec['sources']; records={s:package(work,s) for s in games}
    # A museum work is asked about once. Delete its entry, or its file in <work>, to ask again.
    known={s for s in wanted-games if s in old and os.path.exists(original(work,s))}
    for s in known: records[s]={'licence':'CC0 1.0',**old[s]}
    rest=wanted-games-known-plates-shared
    with ThreadPoolExecutor(8) as pool:
        todo=sorted(shared-known); records.update(zip(todo,pool.map(repository,[work]*len(todo),todo)))
    if todo:=sorted(plates-known): records.update(books(work,todo,spec['book_plates']))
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
    if im.mode=='P' or 'transparency' in im.info: im=im.convert('RGBA')
    if width: im.draft(None,(width,width)) # read a huge scan at the smallest scale that is enough
    return im if im.mode=='RGBA' else im.convert('RGB')

def make(p,work):
    kind=p['make']
    if kind=='stage':
        figure=opened(work,p['source'])
        if 'turn' in p: figure=figure.rotate(p['turn'],expand=True)
        if 'only' in p: figure=paint.only(figure,p['only'])
        if 'crop' in p: figure=paint.crop(figure,p['crop'])
        if 'paper' in p: figure=paint.unpaper(figure,p['paper'],p.get('holes',0))
        figure=figure.convert('RGBA')
        if 'colour' in p: figure=Image.merge('RGBA',(*paint.lift(figure,1.05,p['colour']).split(),figure.getchannel('A')))
        if 'scales' in p: figure=paint.scales(figure,p['scales'])
        im=paint.stage(figure,opened(work,p['ground'],1600).convert('RGB'),p)
    elif kind=='item':
        parts=[p,*p.get('more',[])]
        figures=[(things.cutout(opened(work,m['source'],3000),m.get('cut',{})),{} if m is p else m) for m in parts]
        im=things.item(figures,opened(work,p['ground'],1600).convert('RGB') if 'ground' in p else None,p['look'])
    else:
        need=round(p['width']/min(p['crop'][2:])); im=opened(work,p['source'],need*2)
        if 'turn' in p: im=im.rotate(p['turn'],expand=True)
        if im.mode=='RGBA' and kind=='cut': im=Image.alpha_composite(Image.new('RGBA',im.size,p.get('behind','#101418')),im).convert('RGB')
        if kind=='hero': im=paint.hero(im,opened(work,p['also'][0]))
        im=paint.shrink(paint.crop(im,p['crop']),p['width'])
        if kind=='tint': im=paint.tint(im,opened(work,p['ground'],1600).convert('RGB'),p)
        if 'scales' in p: im=paint.scales(im,p['scales'],'blue')
        if 'lift' in p: im=paint.lift(im,*p['lift'])
        if 'dusk' in p: im=paint.dusk(im,p['dusk'])
        if p.get('mirror'): im=ImageOps.mirror(im)
    limit=BUDGET[p['roles'][0]]
    # A smaller sharp picture looks better than a large smeared one.
    while True:
        for quality in range(74 if p['roles'][0]=='item' else 86,65,-4):
            out=io.BytesIO(); im.save(out,'WEBP',quality=quality,method=6)
            if out.tell()<=limit: break
        else:
            im=im.resize((round(im.width*.93),round(im.height*.93)),Image.LANCZOS); continue
        break
    open(f"{ROOT}/public/art/{p['id']}.webp",'wb').write(out.getvalue())
    return im.size,out.tell(),quality

def cached(p,work):
    """Making every picture takes minutes, so <work> remembers which entries have not changed."""
    code=hashlib.md5(open((things if p['make']=='item' else paint).__file__,'rb').read()).hexdigest() if p['make']!='cut' or 'scales' in p or 'dusk' in p else ''
    file=f"{work}/{p['id']}.cut.json"
    key=json.dumps([{k:v for k,v in p.items() if k not in('alt','title','focus','creatures','types','kinds','people','sitter','scenes','tabs','emptyTabs','items','gear','shops')},BUDGET[p['roles'][0]],code],sort_keys=True)
    if os.path.exists(file) and os.path.exists(f"{ROOT}/public/art/{p['id']}.webp"):
        old=json.load(open(file))
        if old['key']==key: return old['result']
    result=make(p,work); json.dump({'key':key,'result':result},open(file,'w')); return result

def changes(p):
    done={'cut':'cropped and resized','tint':'cropped, resized and tinted over a softened painting','stage':'set on a painted background with new light and shadow, and resized',
        'item':'cut out of its photograph, lit and coloured anew in painted strokes, and set on a new ground','hero':'turned to night, mirrored and cropped, with a red moon and the recoloured wyrm added'}[p['make']]
    return done+(', turned' if 'turn' in p else '')+((', brightened' if p['lift'][0]>=1 else ', darkened') if 'lift' in p else '')+(', taken out of a group' if 'only' in p else '')+(', given evening light' if 'dusk' in p else '')+(', recoloured' if 'scales' in p else '')+(', mirrored' if p.get('mirror') else '')+(', with '+' and '.join(w for k,w in(('flame','magical fire or frost'),('dye','a new colour'),('aura','a glow'),('motes','sparks')) if k in p['look'])+' added' if any(k in p.get('look',{}) for k in('flame','dye','aura','motes')) else '')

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
        extra=''.join(f',{k}:{ts(p[k])}' for k in('tabs','emptyTabs','scenes','creatures','types','kinds','people','sitter','items','gear','shops') if k in p)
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
    groups={'Works under Creative Commons Attribution-ShareAlike':[],'Works in the public domain (CC0 1.0 and public domain mark)':[]}
    for key,made in sorted(uses.items(),key=lambda x:(src[x[0]]['museum'],src[x[0]]['title'])):
        s=src[key]; checks=', '.join(f'`{k}` = `{json.dumps(v,ensure_ascii=False)}`' for k,v in s['check'].items())
        used=', '.join(f"`{p['id']}` ({changes(p)}; {licence(p,src)})" for p in made)
        where=f"File `{s['path']}` in [{s['museum']}]({s['image']})" if 'path' in s else f"{s['museum']}. {s['credit']}. [Record]({s['record']}), [original]({s['image']})"
        # A museum may spell a maker's name in two ways. The app shows the first, so the credit has to hold it too.
        maker=re.split(r',| \(| and ',s['artist'].removeprefix('after '))[0]; names=s['names'] if maker in s['names'] or maker.startswith('Unknown') else f"{s['artist']}: {s['names']}"
        groups[list(groups)[s['licence'] in('CC0 1.0','Public domain')]].append(f"- **{s['title']}**. {names}. {s['date']}. {where}\n"
            f"  [{s['licence']}]({LICENCES[s['licence']]}), checked {s['checked']}: {checks}. Used in {used}.")
    text='\n\n'.join(f'### {name}\n'+'\n'.join(rows) for name,rows in groups.items())
    file=f'{ROOT}/ASSETS.md'; old=open(file).read(); a,b='<!-- art:start -->','<!-- art:end -->'
    head,_,rest=old.partition(a); tail=rest.partition(b)[2]
    open(file,'w').write(f"{head}{a}\n{text}\n{b}{tail}")

if __name__=='__main__':
    if len(sys.argv)!=3 or sys.argv[1] not in('fetch','build'): raise SystemExit(__doc__)
    {'fetch':fetch,'build':build}[sys.argv[1]](sys.argv[2])
