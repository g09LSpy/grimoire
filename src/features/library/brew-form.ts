// The homebrew form, built from the descriptors in src/homebrew/schema.ts. Data in, HTML out.
import {escape as e} from '../../core/journal.ts'
import {abilityKeys,descriptors,type Brew,type Field} from '../../homebrew/schema.ts'
import {within} from './brew-values.ts'
import {btn} from './ui.ts'

/** Names a referenced record, so a link shows its title before the full list is loaded. */
export type Titles=(id:string)=>string|undefined
const complex=['area','group','list','scores']
const filled=(v:unknown)=>v!==undefined&&(typeof v!=='object'||Object.keys(v as object).length>0)
const idOf=(path:string)=>'brew-'+path.replace(/[^\w]+/g,'-')

const option=(value:string,label:string,current:unknown)=>
  '<option value="'+e(value)+'"'+(value===(current??'')?' selected':'')+'>'+e(label)+'</option>'

function control(f:Field,value:any,path:string,titles:Titles){
  const id=idOf(path)
  const attrs='id="'+id+'" name="'+e(path)+'" data-field="'+f.control+'" aria-describedby="'+id+'-notes"'+
    (f.required?' aria-required="true"':'')
  switch(f.control){
    case 'area':return '<textarea '+attrs+' rows="4">'+e(value??'')+'</textarea>'
    case 'number':
      return '<input type="number" inputmode="decimal" step="'+(f.step===1?1:f.step??'any')+'" '+attrs+' value="'+e(value??'')+'">'
    case 'select':
      return '<select '+attrs+'>'+option('','—',value)+f.options!.map(o=>option(o,o,value)).join('')+
        // Keep a value this list does not know visible until the DM replaces it.
        (value&&!f.options!.includes(value)?option(value,value,value):'')+'</select>'
    case 'ref':
      return '<select '+attrs+' data-kind="'+e(f.kind)+'">'+option('','—',value)+
        (value?option(value,titles(value)??'Missing entry',value):'')+'</select>'
    case 'levels':return '<input '+attrs+' value="'+e((value??[]).join(', '))+'" placeholder="3, 6, 10">'
    case 'tags':return '<textarea '+attrs+' rows="'+Math.min(8,Math.max(2,(value?.length??0)+1))+'">'+e((value??[]).join('\n'))+'</textarea>'
    default:{
      const list=f.suggest?id+'-list':''
      return '<input '+attrs+' value="'+e(value??'')+'"'+(list?' list="'+list+'"':'')+'>'+
        (list?'<datalist id="'+list+'">'+f.suggest!.map(s=>'<option value="'+e(s)+'">').join('')+'</datalist>':'')
    }
  }
}

const notes=(f:Field,path:string,extra='')=>
  '<small id="'+idOf(path)+'-notes">'+e([extra,f.help].filter(Boolean).join(' '))+'</small>'+
  '<small class="error" role="status" data-issues="'+e(path)+'"></small>'
const title=(f:Field)=>e(f.label+(f.required?' *':''))

function choices(f:Field,value:string[]=[],path:string){
  const known=[...new Set([...f.options!,...value])]
  return '<fieldset class="wide"><legend>'+title(f)+'</legend><div class="actions">'+known.map(o=>
    '<label><input type="checkbox" name="'+e(path)+'" value="'+e(o)+'" data-field="choice"'+(value.includes(o)?' checked':'')+'>'+
    e(o)+'</label>').join('')+'</div>'+notes(f,path)+'</fieldset>'
}

function tags(f:Field,value:string[]|undefined,path:string,titles:Titles){
  const add=f.suggest?'<label>Add to '+e(f.label.toLowerCase())+'<select data-suggest="'+e(path)+'">'+option('','Choose…','')+
    f.suggest.map(s=>option(s,s,'')).join('')+'</select></label>':''
  return '<div><label>'+title(f)+control(f,value,path,titles)+'</label>'+add+notes(f,path,'One per line.')+'</div>'
}

function scores(f:Field,value:Record<string,number>={},path:string){
  const boxes=abilityKeys.map(k=>{
    const at=within(path,k)
    return '<div><label>'+k+'<input type="number" inputmode="numeric" step="1" id="'+idOf(at)+'" name="'+at+'" data-field="number" value="'+
      e(value[k]??'')+'"></label><small class="error" role="status" data-issues="'+at+'"></small></div>'
  }).join('')
  return '<fieldset class="wide"><legend>'+title(f)+'</legend><div class="toolbar">'+boxes+'</div>'+notes(f,path)+'</fieldset>'
}

/** What a folded row is called. */
export function rowTitle(f:Field,row:any){
  const range=row?.min===undefined?'':row.min+(row.max===undefined||row.max===row.min?'':'–'+row.max)+' · '
  const name=row?.name||row?.label||row?.text||row?.dice||'New '+f.item
  return (row?.level?'Level '+row.level+' · ':'')+range+String(name).slice(0,80)
}

function rowTools(f:Field,path:string,i:number,count:number){
  const tool=(op:string,label:string)=>btn('row-'+op,label,within(path,i))
  return '<div class="actions">'+(i?tool('up','Move up'):'')+(i<count-1?tool('down','Move down'):'')+
    tool('duplicate','Duplicate')+tool('remove','Remove '+f.item)+'</div>'
}

/** `open` holds the rows that stay unfolded after a change. Without it only short rows are shown in full. */
export function rowsView(f:Field,rows:any[]=[],path:string,titles:Titles,open=new Set<number>()){
  const folded=f.fields!.some(x=>complex.includes(x.control))
  const items=rows.map((row,i)=>{
    const at=within(path,i)
    const inner='<div class="form-grid">'+fieldsView(f.fields!,row,at,titles)+'</div>'+rowTools(f,path,i,rows.length)+
      '<small class="error" role="status" data-issues="'+e(at)+'"></small>'
    return folded?'<details data-row="'+e(at)+'"'+(open.has(i)?' open':'')+'><summary>'+e(rowTitle(f,row))+'</summary>'+inner+'</details>'
      :'<div class="stack" role="group" data-row="'+e(at)+'" aria-label="'+e(f.label+' '+(i+1))+'">'+inner+'</div>'
  }).join('')
  return items+'<div class="actions">'+btn('row-add','Add '+f.item,path)+'</div>'+notes(f,path)
}

function fieldView(f:Field,value:any,path:string,titles:Titles):string{
  switch(f.control){
    case 'list':
      return '<fieldset class="wide"><legend>'+title(f)+'</legend><div class="stack" data-list="'+e(path)+'">'+
        rowsView(f,value,path,titles)+'</div></fieldset>'
    case 'group':
      return '<details class="wide" data-group="'+e(path)+'"'+(filled(value)||f.required?' open':'')+'><summary>'+title(f)+'</summary>'+
        '<div class="form-grid">'+fieldsView(f.fields!,value,path,titles)+'</div>'+notes(f,path)+'</details>'
    case 'scores':return scores(f,value,path)
    case 'toggle':
      return '<div><label><input type="checkbox" name="'+e(path)+'" data-field="toggle"'+(value?' checked':'')+'>'+title(f)+
        '</label>'+notes(f,path)+'</div>'
    case 'tags':return f.options?choices(f,value,path):tags(f,value,path,titles)
    default:
      return '<div'+(f.control==='area'?' class="wide"':'')+'><label>'+title(f)+control(f,value,path,titles)+'</label>'+notes(f,path)+'</div>'
  }
}
const fieldsView=(fields:readonly Field[],value:any,path:string,titles:Titles)=>
  fields.map(f=>fieldView(f,value?.[f.key],within(path,f.key),titles)).join('')

/** Every section of the entry, in the order of the descriptor. */
export function sectionsView(brew:Brew,titles:Titles){
  const {fields}=descriptors[brew.type]
  const sections=[...new Set(fields.map(f=>f.section??''))]
  return sections.map(name=>'<fieldset class="stack"><legend>'+e(name)+'</legend><div class="form-grid">'+
    fieldsView(fields.filter(f=>(f.section??'')===name),brew,'',titles)+'</div></fieldset>').join('')
}
