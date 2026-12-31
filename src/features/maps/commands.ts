import {searchStamps} from './palette.ts'

type Preset={title:string,level:string,generator:string,style:string,tool:string,extra?:[string,string]}
export const starters:Preset[]=[
  {title:'The Shattered Sea',level:'World',generator:'World',style:'watercolour',tool:'coast'},
  {title:'Border kingdoms',level:'Continent',generator:'Realm',style:'illuminated',tool:'border'},
  {title:'Sovereign lands',level:'Country',generator:'Realm',style:'parchment',tool:'city'},
  {title:'Green marches',level:'Province',generator:'Wilderness',style:'vibrant',tool:'Forests'},
  {title:'City of bells',level:'City',generator:'Settlement',style:'copperplate',tool:'street',extra:['townLayout','City']},
  {title:'Salt harbour',level:'Town/Village',generator:'Settlement',style:'watercolour',tool:'ship',extra:['townLayout','Coastal']},
  {title:'Mill quarter',level:'District',generator:'Settlement',style:'blueprint',tool:'roof',extra:['townLayout','Riverside']},
  {title:'At the crossroads',level:'Street',generator:'Settlement',style:'modern',tool:'road',extra:['townLayout','Crossroads']},
  {title:'Lantern inn',level:'Building interior',generator:'Interior',style:'battle',tool:'light',extra:['buildingType','Tavern']},
  {title:'Forgotten vaults',level:'Dungeon level',generator:'Stronghold',style:'occult',tool:'door',extra:['dungeonTheme','Crypt']},
  {title:'Ambush in the snow',level:'Battle map',generator:'Wilderness',style:'frozen',tool:'token'}
]

const steps=[
  ['Map & scale','Choose a name, map level and distance per cell. Use the starter menu for a suggested setup.'],
  ['Cartographer','Choose a generator. Generate adds editable marks to the current map. Undo restores the previous scene.'],
  ['Drawing desk','Drag Land + to build a coast. Shift-wheel changes size. Brush paints textures and Erase removes paint.'],
  ['Stamp library','Search for a feature. Select a stamp, then tap the map. Trail and Area place several copies at once.'],
  ['Living atlas','Place a settlement. Zoom in and add an interior to a roof. Fit brings you back to the full map.'],
  ['Campaign links','Select a mark and find a campaign record to link. Keep secret details in the private note.'],
  ['History & recovery','Name a checkpoint and keep it. Use Save map to persist the map and its checkpoints together.']
]

export type Choice={label:string,run:()=>void}
export const dialogStyle='max-width:min(36rem,94vw);width:100%;max-height:86dvh;overflow:auto;background:var(--leaf,#f4e3ba);color:var(--ink,#402c21);border:4px double var(--rule,#8a6e49);padding:1rem'
export function matchesCommand(label:string,query:string){
  const text=label.toLowerCase()
  return query.toLowerCase().trim().split(/\s+/).every(word=>text.includes(word))
}
export function bindings(raw:string,allowed:string[]){
  const result=new Map<string,string>()
  try{
    const data=JSON.parse(raw)
    if(Array.isArray(data))for(const pair of data){
      if(Array.isArray(pair)&&typeof pair[0]==='string'&&/^[a-z0-9]$/.test(pair[0])&&allowed.includes(pair[1]))result.set(pair[0],pair[1])
    }
  }catch{/* Corrupt preferences must not block drawing. */}
  return result
}

const listeners=new WeakMap<HTMLElement,AbortController>()
export function installCommands(root:HTMLElement,labels:()=>Choice[]=()=>[],elsewhere:()=>Choice[]=()=>[]){
  const select=(name:string)=>root.querySelector<HTMLSelectElement>('#'+name)!
  const changed=(node:Element)=>node.dispatchEvent(new Event('change',{bubbles:true}))
  const set=(name:string,value:string)=>{
    const node=select(name)
    if(!node||!Array.from(node.options).some(o=>o.value===value))return
    node.value=value;changed(node)
  }
  const sections=()=>Array.from(root.querySelectorAll<HTMLElement>('.atlas-tools summary'))
  function reveal(target:HTMLElement){
    for(let n:HTMLElement|null=target;n&&n!==root;n=n.parentElement)if(n instanceof HTMLDetailsElement)n.open=true
    const dock=target.closest('.atlas-tools')
    if(dock){
      const toggle=root.querySelector<HTMLButtonElement>('[aria-controls="'+dock.id+'"]')
      if(toggle?.getAttribute('aria-expanded')==='false')toggle.click()
    }
    target.scrollIntoView({block:'nearest'})
    target.focus({preventScroll:true})
  }
  const toolIds=Array.from(select('tool').options,o=>o.value)
  const keyName='grimoire.atlas.keys.v1'
  let raw=''
  try{raw=localStorage.getItem(keyName)??''}catch{}
  const keys=bindings(raw,toolIds)
  const button=(name:string,run:()=>void)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=name;b.onclick=run
    return b
  }
  const hint=document.createElement('div')
  hint.hidden=true
  root.querySelector('.atlas-layout')!.before(hint)
  function teach(index:number){
    hint.hidden=false;hint.className='atlas-bar'
    const [title,copy]=steps[index]
    const header=document.createElement('strong')
    header.textContent=(index+1)+' / '+steps.length+' · '+title
    hint.replaceChildren(header,document.createTextNode(copy))
    if(index)hint.append(button('Back',()=>teach(index-1)))
    if(index+1<steps.length)hint.append(button('Next',()=>teach(index+1)))
    hint.append(button(index+1===steps.length?'Finish':'End tour',()=>{hint.hidden=true;hint.className=''}))
    const section=sections().find(s=>s.textContent===title)
    if(section)reveal(section)
  }
  function preset(item:Preset){
    set('level',item.level)
    set('styleId',item.style)
    set('generator',item.generator)
    if(item.extra)set(...item.extra)
    const grid=root.querySelector<HTMLInputElement>('#grid')!
    const tactical=['Building interior','Dungeon level','Battle map'].includes(item.level)
    if(grid.checked!==tactical){grid.checked=tactical;changed(grid)}
    set('tool',item.tool)
    reveal(select('generator'))
    root.querySelector<HTMLElement>('.atlas-status')!.textContent=item.title+' · Setup applied. Choose Generate to add marks, or draw by hand.'
  }
  function open(){
    const dialog=document.createElement('dialog')
    dialog.setAttribute('aria-label','Atlas commands')
    dialog.style.cssText=dialogStyle
    dialog.innerHTML=`<h2>Atlas commands</h2>
      <label>Find a place, map, tool, stamp, layer or record<input type="search" autocomplete="off" autofocus></label>
      <div role="group" aria-label="Results" style="display:grid;max-height:32dvh;overflow:auto;gap:.25rem"></div>
      <details><summary>Starter maps</summary>
      <small>Changes level, scale, grid, style and tool. Existing marks stay in place. Generate separately to add scenery.</small>
      <select aria-label="Starter map"></select></details>
      <details><summary>Keyboard shortcuts</summary>
      <p>V select · B paint · M coast · T label · O stamp · F library · L road · R region · W/S size · E/D opacity · comma/period rotate · H/J flip · hold Space to pan · Ctrl+Z undo · Ctrl+Y redo · Ctrl+S save</p>
      <p>Ctrl+K commands · Ctrl+D duplicate · arrows nudge · Ctrl-drag bypasses snapping · Esc cancels</p>
      <label>Tool<select></select></label>
      <label>Custom key (A–Z or 0–9)<input maxlength="1" autocomplete="off"></label>
      <small>Custom keys override the defaults while the map is focused.</small>
      <output aria-live="polite"></output></details>`
    const [search,letter]=Array.from(dialog.querySelectorAll('input'))
    const [starter,tool]=Array.from(dialog.querySelectorAll('select'))
    const [startPanel,keyPanel]=Array.from(dialog.querySelectorAll('details'))
    const results=dialog.querySelector<HTMLElement>('[role=group]')!,output=dialog.querySelector('output')!
    const close=(run:()=>void)=>{dialog.close();dialog.remove();run()}
    for(const entry of starters)starter.add(new Option(entry.title+' · '+entry.level))
    for(const id of toolIds)tool.add(new Option(id,id))
    startPanel.append(button('Apply setup',()=>close(()=>preset(starters[starter.selectedIndex]))))
    function displayKeys(){
      output.textContent=Array.from(keys,([k,v])=>k.toUpperCase()+' → '+v).join(' · ')||'Default keys in use.'
    }
    function save(){
      displayKeys()
      try{localStorage.setItem(keyName,JSON.stringify([...keys]))}catch{output.textContent+=' Local preferences are unavailable.'}
    }
    keyPanel.append(button('Assign',()=>{
      const key=letter.value.toLowerCase()
      if(!/^[a-z0-9]$/.test(key)){output.textContent='Choose one letter or number.';return}
      keys.set(key,tool.value);save()
    }),button('Restore defaults',()=>{keys.clear();save()}))
    displayKeys()
    dialog.append(button('Start tour',()=>close(()=>teach(0))),button('Close',()=>dialog.close()))
    const choices:Choice[]=labels(),away=elsewhere()
    function add(label:string,run:()=>void){choices.push({label,run})}
    add('Guide · Start the tour',()=>teach(0))
    for(const s of sections())add('Panel · '+s.textContent,()=>reveal(s))
    for(const id of toolIds)add('Tool · '+id,()=>set('tool',id))
    for(const option of Array.from(select('sheet').options))add('Layer · '+option.text,()=>set('sheet',option.value))
    // The way up and the map tree have a button for the same map.
    const listed=new Set<string>()
    for(const b of root.querySelectorAll<HTMLButtonElement>('[data-site], [data-chart], [data-map]')){
      if(b.dataset.chart&&(listed.has(b.dataset.chart)||!listed.add(b.dataset.chart)))continue
      if(b.closest('[hidden]')||b.disabled||['delete','discard','mergeBase','reroll','rerollRoom','rebuild'].includes(b.dataset.map??''))continue
      add((b.dataset.map?'Action · ':'Map · ')+b.textContent,()=>b.click())
    }
    const records=root.querySelector<HTMLSelectElement>('#entityPanel select')
    if(records)for(const option of Array.from(records.options))add('Record · '+option.text,()=>{
      records.value=option.value;changed(records);reveal(records)
    })
    function redraw(){
      const query=search.value
      const found=choices.filter(c=>matchesCommand(c.label,query))
      // Places on other maps, after what belongs to this one. An empty question would list them all.
      if(query.trim())found.push(...away.filter(c=>matchesCommand(c.label,query)).slice(0,30))
      if(query.trim())for(const item of searchStamps(query,'').slice(0,24)){
        found.push({label:'Stamp · '+item.name,run:()=>{
          const shelf=root.querySelector<HTMLElement>('#stampShelf')!
          const input=shelf.querySelector('input')!,category=shelf.querySelector('select')!
          select('plateStyle').value='';category.value='';input.value=item.id;input.dispatchEvent(new Event('input',{bubbles:true}))
          const mark=Array.from(shelf.querySelectorAll<HTMLButtonElement>('[data-stamp]')).find(b=>b.dataset.stamp===item.id)
          if(mark){reveal(mark);mark.click()}else reveal(input)
        }})
      }
      results.replaceChildren(...found.slice(0,60).map(c=>button(c.label,()=>close(c.run))))
      if(!found.length)results.textContent='No matches. Try a shorter name.'
    }
    search.oninput=redraw
    search.onkeydown=ev=>{
      if(ev.key==='Enter'||ev.key==='ArrowDown'){
        ev.preventDefault()
        const first=results.querySelector('button')
        if(ev.key==='Enter')first?.click();else first?.focus()
      }
    }
    dialog.onclose=()=>dialog.remove()
    dialog.onkeydown=ev=>{
      ev.stopPropagation()
      if(ev.isComposing)return
      if(ev.key==='Escape'){
        // A populated search input otherwise consumes Escape to clear its text.
        ev.preventDefault()
        dialog.close()
      }else if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){
        ev.preventDefault()
        search.focus()
      }
    }
    redraw();root.append(dialog);dialog.showModal();search.focus()
  }
  root.querySelector('.atlas-bar')!.append(button('Commands · Ctrl+K',open))
  listeners.get(root)?.abort()
  const controller=new AbortController()
  listeners.set(root,controller)
  root.addEventListener('keydown',ev=>{
    if(ev.isComposing||ev.altKey||root.inert||(ev.target as Element).closest('dialog'))return
    const key=ev.key.toLowerCase()
    if(ev.ctrlKey||ev.metaKey){
      if(key!=='k')return
      ev.preventDefault();ev.stopImmediatePropagation()
      if(!ev.repeat)open()
      return
    }
    if((ev.target as Element).closest('input,textarea,select,[contenteditable]')||!keys.has(key))return
    ev.preventDefault();ev.stopImmediatePropagation()
    if(!ev.repeat)set('tool',keys.get(key)!)
  },{capture:true,signal:controller.signal})
}
