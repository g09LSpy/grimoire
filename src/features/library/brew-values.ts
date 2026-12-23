// Reading and writing one value of a homebrew entry by its path, such as actions[2].save.dc. No DOM.
import {descriptors,type Brew,type Field} from '../../homebrew/schema.ts'
import type {Issue} from '../../homebrew/validate.ts'

type Step=string|number
type Box=Record<Step,any>
export const steps=(path:string):Step[]=>path.split(/[.[\]]+/).filter(Boolean).map(k=>/^\d+$/.test(k)?Number(k):k)
export const within=(path:string,key:Step)=>typeof key==='number'?path+'['+key+']':path?path+'.'+key:key

export const getAt=(brew:Brew,path:string)=>steps(path).reduce<any>((box,key)=>box?.[key],brew)

const empty=(v:unknown)=>v===undefined||v===''||typeof v==='object'&&v!==null&&!Object.keys(v).length
/** Sets a value in place. An empty value is removed, with any group it leaves empty. Rows of a list stay. */
export function setAt(brew:Brew,path:string,value:unknown){
  const keys=steps(path),boxes:Box[]=[brew as Box]
  for(let i=0;i<keys.length-1;i++){
    const box=boxes[i],key=keys[i]
    if(box[key]===undefined){
      if(empty(value))return
      box[key]=typeof keys[i+1]==='number'?[]:{}
    }
    boxes.push(box[key])
  }
  const last=keys.length-1
  if(!empty(value)){boxes[last][keys[last]]=value;return}
  for(let i=last;i>=0;i--){
    if(typeof keys[i]==='number'||i<last&&!empty(boxes[i][keys[i]]))return
    delete boxes[i][keys[i]]
  }
}

export function fieldAt(brew:Brew,path:string):Field|undefined{
  let fields:readonly Field[]|undefined=descriptors[brew.type].fields,found:Field|undefined
  for(const key of steps(path)){
    if(typeof key==='number')continue
    // The six scores have no fields of their own.
    if(found?.control==='scores')return {key,label:key,control:'number'}
    found=fields?.find(f=>f.key===key)
    fields=found?.fields
  }
  return found
}

const lines=(text:string)=>text.split('\n').map(s=>s.trim()).filter(Boolean)
/** What a form control's text means for a field. */
export function readText(field:Field,text:string):unknown{
  switch(field.control){
    case 'number':return text.trim()===''?undefined:Number(text)
    case 'tags':return lines(text)
    case 'levels':return text.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite)
    default:return text.trim()
  }
}

/** A row starts with the values that are nearly always wanted. */
export function newRow(field:Field,rows:any[]):Record<string,unknown>{
  const last=rows.at(-1)
  if(field.key==='rows'){
    const next=(last?.max??last?.min??0)+1
    return {min:next,max:next}
  }
  if(field.key==='features')return {level:last?.level??1}
  if(field.key==='speeds')return rows.length?{}:{mode:'Walk'}
  return {}
}

export type RowChange='add'|'remove'|'up'|'down'|'duplicate'
/** Changes a list and returns the index of the row to show afterwards, or -1. */
export function changeRows(brew:Brew,path:string,op:RowChange,at=0):number{
  const rows:any[]=[...(getAt(brew,path)??[])],field=fieldAt(brew,path)!
  let shown=at
  if(op==='add')shown=rows.push(newRow(field,rows))-1
  else if(op==='remove'){rows.splice(at,1);shown=-1}
  else if(op==='duplicate')rows.splice(shown=at+1,0,structuredClone(rows[at]))
  else{
    shown=at+(op==='up'?-1:1)
    if(shown<0||shown>=rows.length)return at
    ;[rows[at],rows[shown]]=[rows[shown],rows[at]]
  }
  setAt(brew,path,rows)
  return shown
}

/** The nearest place on the form that can show an issue: the field itself, or the list or group around it. */
export function placeFor(path:string,places:Set<string>):string{
  let at=path
  while(at&&!places.has(at))at=at.replace(/(?:\.[^.[\]]+|\[\d+\]|^[^.[\]]+)$/,'')
  return at
}

const inside=(path:string,around:string)=>path===around||path.startsWith(around+'.')||path.startsWith(around+'[')
/** Issues to show now: everything after an attempt to save, before that only around what the DM has already touched. */
export const visibleIssues=(issues:Issue[],touched:Set<string>,all:boolean)=>
  all?issues:issues.filter(x=>[...touched].some(t=>inside(x.path,t)||x.path!==''&&inside(t,x.path)))
