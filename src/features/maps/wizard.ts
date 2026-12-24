import {shoreGrounds} from './shore.ts'
import {blueprints,preset,compose} from './scenes.ts'
import {styleNames} from './styles.ts'
import {render} from './render.ts'
import {ready} from './pictures.ts'
import {floorScene} from './floors.ts'
import {migrateChart,type Chart} from './model.ts'

async function readPlate(file:File){
  if(file.size>16000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP under 16 MB.')
  const bitmap=await createImageBitmap(file)
  try{
    const c=document.createElement('canvas'),r=Math.min(1,2048/Math.max(bitmap.width,bitmap.height))
    c.width=Math.max(1,Math.round(bitmap.width*r));c.height=Math.max(1,Math.round(bitmap.height*r))
    c.getContext('2d')!.drawImage(bitmap,0,0,c.width,c.height)
    return c.toDataURL()
  }finally{bitmap.close()}
}

export function wizard(root:HTMLElement,create:(title:string,chart:Chart)=>Promise<void>){
  const d=document.createElement('dialog')
  d.id='mapWizard';d.setAttribute('aria-label','New map')
  d.innerHTML=`<style>
  #mapWizard{width:min(920px,94vw);max-height:92vh;background:#21262d;color:#ede8df;border:1px solid #857254;border-radius:8px;padding:22px;font:14px system-ui}
  #mapWizard::backdrop{background:#080b10b8}
  #mapWizard form{display:grid;grid-template-columns:310px minmax(0,1fr);gap:22px}
  #mapWizard section{display:grid;gap:10px;align-content:start}
  #mapWizard label{display:grid;gap:3px;min-width:0;color:#e4d7bf;font:13px system-ui}
  #mapWizard :is(select,input,button){width:100%;min-width:0;margin:0;padding:6px;border:1px solid #51565b;border-radius:4px;background:#171b20;color:#fff;font:14px system-ui;box-sizing:border-box}
  #mapWizard input[type=color]{height:33px;padding:2px}
  #mapWizard .twins{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #mapWizard img{width:100%;height:min(40vh,350px);object-fit:contain;background:#121518}
  #mapWizard strong{color:#ebc783;font:22px Georgia}
  #mapWizard [type=submit]{background:#e2ba76;color:#191512;font-weight:600}
  #mapWizard output{min-height:1.6em;color:#d9bd8f}
  </style><form><section>
  <strong>New map</strong>
  <label>Map name<input id="sceneName" maxlength="100" required></label>
  <div class="twins"><label>Map type<select id="sceneType"></select></label>
  <label>Start with<select id="sceneStart"><option value="example">Editable example</option><option value="blank">Blank canvas</option></select></label></div>
  <div class="twins"><label>Ratio<select id="sceneRatio"><option>Custom</option><option>16:9</option><option>4:3</option><option>1:1</option><option>3:2</option><option>2:1</option></select></label>
  <label>Orientation<select id="sceneOrientation"><option>Landscape</option><option>Portrait</option></select></label></div>
  <div class="twins"><label>Columns<input type="number" id="sceneCols" required min="4" max="128"></label>
  <label>Rows<input type="number" id="sceneRows" required min="4" max="128"></label></div>
  <div class="twins"><label>Units per cell<input id="sceneScale" type="number" step="any" min=".001" max="1000000" required></label>
  <label>Units<select id="sceneUnit"><option>mi</option><option>km</option><option>ft</option><option>m</option></select></label></div>
  <div class="twins"><label>Grid<select id="sceneGrid"><option>Off</option><option>square</option><option>hex</option><option>isometric</option></select></label>
  <label>Paper<input id="scenePaper" type="color" value="#e7d199"></label></div>
  <label>Import underlay · PNG, JPG or WebP<input type="file" id="plateFile" accept="image/png,image/jpeg,image/webp"></label>
  <small>Underlays fit inside the map on a locked layer, up to 2,048 px. Import starts a blank canvas.</small>
  </section><section>
  <div class="twins"><label>Art style<select id="sceneStyle"></select></label><label>Seed<input id="sceneSeed" maxlength="64"></label></div>
  <img alt="Map preview"><output aria-live="polite"></output>
  <div class="twins"><button type="button">Cancel</button><button type="submit">Create map</button></div>
  </section></form>`
  d.onkeydown=ev=>ev.stopPropagation()
  root.append(d)
  const field=(id:string)=>d.querySelector<HTMLInputElement>('#'+id)!
  const form=d.querySelector('form')!,status=d.querySelector('output')!,preview=d.querySelector('img')!,submit=d.querySelector<HTMLButtonElement>('[type=submit]')!
  const type=d.querySelector<HTMLSelectElement>('#sceneType')!,start=field('sceneStart')
  const style=d.querySelector<HTMLSelectElement>('#sceneStyle')!,cols=field('sceneCols'),rows=field('sceneRows')
  const ratio=field('sceneRatio'),orientation=field('sceneOrientation'),paper=field('scenePaper'),grid=field('sceneGrid')
  blueprints.forEach(([name],i)=>type.add(new Option(name,String(i))))
  for(const [id,name] of Object.entries(styleNames))style.add(new Option(name,id))
  let url='',image='',custom=false,scene:Chart|undefined,pending=false,saving=false
  function select(){
    const base=preset(type.selectedIndex)
    field('sceneName').value=field('sceneSeed').value=base.seed
    style.value=base.styleId;cols.value=String(base.cols);rows.value=String(base.rows)
    grid.value=base.grid?'square':'Off';field('sceneUnit').value=base.unit;field('sceneScale').value=String(base.scale)
    ratio.value='Custom';orientation.value='Landscape';custom=false
  }
  function update(waited=false){
    scene=undefined;submit.disabled=true
    if(pending||saving||!form.checkValidity())return
    try{
      const i=type.selectedIndex
      const base={...preset(i),cols:+cols.value,rows:+rows.value,grid:grid.value!=='Off',gridType:(grid.value==='Off'?'square':grid.value) as Chart['gridType'],
        unit:field('sceneUnit').value,scale:+field('sceneScale').value,seed:field('sceneSeed').value,styleId:style.value,background:custom?paper.value:undefined}
      const c=compose(base,i,start.value==='example')
      if(image){
        const layer=crypto.randomUUID()
        c.sheets=[{id:layer,name:'Reference',locked:true},{id:crypto.randomUUID(),name:'Drawing'}]
        c.shapes.unshift({kind:'custom',id:crypto.randomUUID(),layer,points:[[c.cols/2,c.rows/2]],image,imageWidth:c.cols,imageHeight:c.rows})
      }
      if(!custom)paper.value=c.background??'#e7d199'
      const pictures=waited?undefined:ready(c.shapes,shoreGrounds(c))
      if(pictures){status.textContent='Loading pictures…';pictures.then(()=>{if(d.isConnected)update(true)});return}
      if(url)URL.revokeObjectURL(url)
      url=URL.createObjectURL(new Blob([render(floorScene(c,false),false)],{type:'image/svg+xml'}))
      preview.src=url;scene=c
      status.textContent=c.shapes.length+' editable marks · '+(c.floors?.length??1)+' floor(s) · '+c.cols+' × '+c.rows
      submit.disabled=false
    }catch(error){preview.removeAttribute('src');status.textContent=String(error)}
  }
  form.onchange=async ev=>{
    ev.stopPropagation()
    const node=ev.target as HTMLInputElement
    if(node.id==='sceneType')select()
    if(node===paper)custom=true
    if(node===cols||node===rows){ratio.value='Custom';orientation.value=+cols.value>=+rows.value?'Landscape':'Portrait'}
    if(node===ratio||node===orientation){
      let x=Math.max(+cols.value,+rows.value),y=Math.min(+cols.value,+rows.value)
      if(ratio.value!=='Custom'){
        const [a,b]=ratio.value.split(':').map(Number)
        const n=Math.ceil(48/a);x=n*a;y=n*b
      }
      if(orientation.value==='Portrait')[x,y]=[y,x]
      cols.value=String(x);rows.value=String(y)
    }
    if(node.id==='plateFile'){
      image=''
      if(node.files?.[0]){
        pending=true;submit.disabled=true;node.disabled=true;status.textContent='Reading image…'
        try{image=await readPlate(node.files[0]);start.value='blank'}
        catch(err){node.value='';status.textContent=String(err);return}
        finally{pending=false;node.disabled=false}
      }
    }
    if(node===start&&start.value==='example'){image='';field('plateFile').value=''}
    update()
  }
  form.oninput=ev=>{ev.stopPropagation();if((ev.target as HTMLInputElement).type==='text')submit.disabled=false}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(saving||pending)return
    update()
    const name=field('sceneName').value.trim()
    if(!name){status.textContent='Enter a map name.';return}
    if(!scene)return
    saving=true;submit.disabled=true
    try{await create(name,migrateChart(scene));d.close()}
    catch(err){status.textContent=String(err);saving=false;submit.disabled=false}
  }
  d.querySelector('button')!.onclick=()=>d.close()
  d.onclose=()=>{if(url)URL.revokeObjectURL(url);d.remove()}
  select();d.showModal();update()
}
