// The homebrew editor: form, live preview and messages beside the fields.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {challenges,descriptors,type Field} from '../../homebrew/schema.ts'
import {experience} from '../../homebrew/calc.ts'
import {validate,type Issue} from '../../homebrew/validate.ts'
import {draftRecord,type Draft} from './brew-draft.ts'
import {rowsView,rowTitle,sectionsView,type Titles} from './brew-form.ts'
import {changeRows,fieldAt,getAt,placeFor,readText,setAt,visibleIssues,within,type RowChange} from './brew-values.ts'
import {draftSheet,pageOf} from './pages.ts'
import {btn,input} from './ui.ts'

export type EditorHost={
  titles:Titles,
  /** The entries a reference field may point to. */ targets:(field:Field)=>{id:string,title:string,custom?:boolean}[],
  /** A warning when an SRD or homebrew entry already has this name. */ clash:(title:string)=>string|undefined,
  /** Something worked out from the form, shown under the preview and drawn again with it. */ checkHtml?:(draft:Draft,open:boolean)=>string,
  guidance:string,dirty:()=>void,notify:(message:string)=>void,save:(row:Row)=>Promise<void>
}

export function previewView({title,brew}:Draft){
  const kind=brew.type==='monster'||brew.type==='item'||brew.type==='recipe'?brew.type:'rule'
  return pageOf(kind,draftSheet(title||'Unnamed',brew))
}

function editorView(draft:Draft,{titles,guidance}:EditorHost){
  const {brew,title,notes,source,original}=draft,{label}=descriptors[brew.type]
  const recipe=brew.type==='recipe'
  const submit='Save '+(recipe?'recipe':'homebrew')
  return '<section class="panel stack"><div class="split"><h3>'+(recipe?'Crafting recipe':(original?'Edit ':'New ')+e(label.toLowerCase()))+
    '</h3><div class="actions">'+btn('back','Back')+btn('preview','See preview')+
    '<button class="primary" form="brew-form">Save</button></div></div>'+
    notes.map(n=>'<p role="note">'+e(n)+'</p>').join('')+guidance+
    (source?'<details><summary>Original text</summary><div class="writing">'+markdown(source)+'</div></details>':'')+
    '<div class="columns"><div><form class="stack" id="brew-form" novalidate>'+
    '<div>'+input('title','Name *',title,false,'maxlength="180" autocomplete="off"')+
    '<small class="error" role="status" data-issues="title"></small></div>'+
    sectionsView(brew,titles)+
    '<div class="stack" id="brew-issues" role="alert"></div>'+
    '<div class="actions"><button class="primary">'+submit+'</button></div></form></div>'+
    '<div class="brew-side"><div id="brew-check"></div><section class="stack" id="brew-preview" tabindex="-1" aria-label="Preview"></section></div></div></section>'
}

/** Returns the handler for the editor's own buttons. True means the button was handled. */
export function mountBrewEditor(root:HTMLElement,draft:Draft,host:EditorHost){
  root.innerHTML=editorView(draft,host)
  const form=root.querySelector('form')!,preview=root.querySelector<HTMLElement>('#brew-preview')!
  const {brew}=draft
  const touched=new Set<string>(),unreadable=new Set<string>()
  let attempted=Boolean(draft.original)

  function issues():Issue[]{
    const name:Issue[]=draft.title.trim()?[]:[{path:'title',message:'Enter a name.',level:'error'}]
    const clash=draft.title.trim()===draft.original?.title?undefined:host.clash(draft.title.trim())
    if(clash)name.push({path:'title',message:clash,level:'warning'})
    return [...name,...[...unreadable].map(path=>({path,message:'Enter a number.',level:'error' as const})),...validate(brew)]
  }
  function showIssues(){
    const places=new Map([...form.querySelectorAll<HTMLElement>('[data-issues]')].map(el=>[el.dataset.issues!,el]))
    const known=new Set(places.keys()),texts=new Map<string,string[]>()
    const shown=visibleIssues(issues(),touched,attempted)
    for(const x of shown){
      const at=placeFor(x.path,known)
      texts.set(at,[...(texts.get(at)??[]),(x.level==='warning'?'Check: ':'')+x.message])
    }
    for(const [path,el] of places){
      el.textContent=[...new Set(texts.get(path))].join(' ')
      const bad=shown.some(x=>x.level==='error'&&placeFor(x.path,known)===path)
      for(const box of form.querySelectorAll('[name="'+CSS.escape(path)+'"]'))
        if(bad)box.setAttribute('aria-invalid','true')
        else box.removeAttribute('aria-invalid')
    }
    const errors=attempted?shown.filter(x=>x.level==='error'):[]
    form.querySelector('#brew-issues')!.innerHTML=errors.length?
      '<strong>'+errors.length+(errors.length===1?' thing':' things')+' to fix before saving</strong><div class="actions">'+
      errors.slice(0,12).map(x=>btn('fix',x.message,placeFor(x.path,known))).join('')+'</div>'+
      [...new Set(texts.get(''))].map(t=>'<p>'+e(t)+'</p>').join(''):''
  }
  const check=root.querySelector<HTMLElement>('#brew-check')!
  const draw=()=>{
    preview.innerHTML=previewView(draft)
    if(host.checkHtml)check.innerHTML=host.checkHtml(draft,check.querySelector('details')?.open??false)
    showIssues()
  }

  function reveal(path:string){
    const place=form.querySelector<HTMLElement>('[data-issues="'+CSS.escape(path)+'"]')
    for(let el=place?.parentElement;el&&el!==form;el=el.parentElement)if(el instanceof HTMLDetailsElement)el.open=true
    const box=form.querySelector<HTMLElement>('[name="'+CSS.escape(path)+'"]')??place?.parentElement?.querySelector<HTMLElement>('input,select,textarea,button')
    box?.focus()
    box?.scrollIntoView({block:'center'})
  }

  function changed(path:string){
    touched.add(path)
    host.dirty()
    draw()
  }
  function read(box:HTMLInputElement){
    const path=box.name
    if(path==='title')draft.title=box.value
    else if(box.dataset.field==='toggle')setAt(brew,path,box.checked||undefined)
    else if(box.dataset.field==='choice'){
      const all=[...form.querySelectorAll<HTMLInputElement>('[name="'+CSS.escape(path)+'"]')]
      setAt(brew,path,all.filter(x=>x.checked).map(x=>x.value))
    }else{
      if(box.validity.badInput)unreadable.add(path)
      else unreadable.delete(path)
      setAt(brew,path,readText(fieldAt(brew,path)!,box.value))
    }
    const row=box.closest<HTMLElement>('details[data-row]')
    if(row){
      const at=row.dataset.row!
      row.querySelector('summary')!.textContent=rowTitle(fieldAt(brew,at)!,getAt(brew,at))
    }
    changed(path)
  }
  form.oninput=ev=>{
    const box=ev.target as HTMLInputElement
    if(box.dataset.suggest)return addSuggestion(box)
    if(box.name)read(box)
  }
  function addSuggestion(select:HTMLInputElement){
    const area=form.querySelector<HTMLTextAreaElement>('[name="'+CSS.escape(select.dataset.suggest!)+'"]')!
    const lines=area.value.split('\n').filter(s=>s.trim())
    if(select.value&&!lines.includes(select.value))area.value=[...lines,select.value].join('\n')
    select.value=''
    read(area as unknown as HTMLInputElement)
  }

  // Reference lists can hold thousands of entries, so they are filled when a field is first used.
  function fillTargets(ev:Event){
    const select=(ev.target as Element).closest?.<HTMLSelectElement>('select[data-kind]')
    if(!select||select.dataset.filled)return
    select.dataset.filled='yes'
    const field=fieldAt(brew,select.name)!,own=draft.original?.id
    const more=host.targets(field).filter(x=>x.id!==own&&x.id!==select.value)
    select.insertAdjacentHTML('beforeend',more
      .map(x=>'<option value="'+e(x.id)+'">'+e(x.title+(x.custom?' · Homebrew':''))+'</option>').join(''))
  }
  form.addEventListener('pointerdown',fillTargets)
  form.addEventListener('focusin',fillTargets)

  function changeList(path:string,op:RowChange,at=0){
    const box=form.querySelector<HTMLElement>('[data-list="'+CSS.escape(path)+'"]')!
    const open=new Set([...box.querySelectorAll<HTMLDetailsElement>(':scope > details')].flatMap((d,i)=>d.open?[i]:[]))
    const kept=(getAt(brew,path)??[]).map((_:unknown,i:number)=>i)
    const shown=changeRows(brew,path,op,at)
    // Follow the unfolded rows to their new places.
    if(op==='remove')kept.splice(at,1)
    if(op==='duplicate')kept.splice(at+1,0,-1)
    if(['up','down'].includes(op)&&shown!==at)[kept[at],kept[shown]]=[kept[shown],kept[at]]
    const still=new Set<number>(kept.flatMap((old:number,i:number)=>open.has(old)?[i]:[]))
    if(shown>=0&&op!=='up'&&op!=='down')still.add(shown)
    for(const p of unreadable)if(p.startsWith(path+'['))unreadable.delete(p)
    box.innerHTML=rowsView(fieldAt(brew,path)!,getAt(brew,path),path,host.titles,still)
    changed(path)
    // An untouched new row should not start with complaints.
    if(op==='add'&&!attempted){touched.delete(path);showIssues()}
    const row=shown<0?undefined:box.querySelector<HTMLElement>('[data-row="'+CSS.escape(within(path,shown))+'"]')
    const target=op==='add'?row?.querySelector<HTMLElement>('input,select,textarea'):row?.querySelector<HTMLElement>('summary,input')
    ;(target??box.querySelector<HTMLElement>(':scope > .actions button'))?.focus()
  }

  form.onsubmit=ev=>{
    ev.preventDefault()
    attempted=true
    showIssues()
    const first=issues().find(x=>x.level==='error')
    if(first){
      host.notify('Not saved. '+first.message)
      const known=new Set([...form.querySelectorAll<HTMLElement>('[data-issues]')].map(el=>el.dataset.issues!))
      return reveal(placeFor(first.path,known))
    }
    host.save(draftRecord(draft)).catch(err=>host.notify(err instanceof Error?err.message:String(err)))
  }

  draw()
  return (op:string,key:string)=>{
    if(op==='preview'){preview.scrollIntoView({block:'start'});preview.focus({preventScroll:true});return true}
    if(op==='fix'){reveal(key);return true}
    if(op==='use-cr'&&brew.type==='monster'){
      brew.cr=key
      brew.xp=experience(key)
      // In its lair a creature is worth as much as one of the next rating.
      if(brew.xpLair!==undefined)brew.xpLair=experience(challenges[challenges.indexOf(key)+1]??key)
      for(const name of ['cr','xp','xpLair'] as const){
        const box=form.querySelector<HTMLInputElement>('[name="'+name+'"]')
        if(box)box.value=String(brew[name]??'')
      }
      changed('cr')
      host.notify('Challenge Rating set to '+key+'.')
      // The button is gone now.
      check.querySelector('summary')?.focus()
      return true
    }
    if(!op.startsWith('row-'))return false
    const change=op.slice(4) as RowChange
    const row=/^(.*)\[(\d+)\]$/.exec(key)
    if(change==='add')changeList(key,'add')
    else if(row)changeList(row[1],change,Number(row[2]))
    return true
  }
}
