import {abilityNames,conditionNames,damageTypes,type Entry} from './schema.ts'
import {ability,capital} from './text.ts'
import {normalise,readEntry} from './monster-text.ts'
import {bare,isSmall} from './paste-clean.ts'

const abilities=Object.values(abilityNames).join('|')
const results='Hit or Miss|Hit|Miss|Failure or Success|(?:First |Second |Third )?Failure(?: by \\d+ or More)?|Subsequent Failures|Success|Trigger|Response'
const notNames=new RegExp('^(?:'+results+'|(?:'+conditionNames.join('|')+')(?: conditions?)?|(?:'+damageTypes.join('|')+')(?: damage)?|Half Damage|Hit Points|Armor Class|At Will|Constant|'+
  'Cantrips?|(?:Dis)?advantage|Dim Light|Bright Light|Difficult Terrain|(?:Short|Long) Rest|\\d+-(?:foot|mile).*|Habitat|Treasure|Environment|[\\d/]+(?: ?Day.*| .*)?)$','i')
const sentence=/^(?:The|An?|It|Its|If|On|When|While|Each|This|That|These|They|Any|All|Once|Until|In|At|For|Otherwise|Then|See|One|Only|You|He|She)$/

/** 2 for a name in Title Case, 1 for a short phrase that could be a name, 0 for anything else. */
function nameLike(text:string):0|1|2{
  const name=text.replace(/ ?\([^()]*\)$/,'').trim(),words=name.split(' ')
  if(!/^[\p{Lu}\d"']/u.test(name)||name.length>80||words.length>9||/[,;:|<>=]/.test(name)||notNames.test(name))return 0
  if(words.length===1&&sentence.test(name))return 0
  if(words.every(w=>isSmall(w)||/^["'(]?[\p{Lu}\d]/u.test(w))&&!isSmall(words.at(-1)!))return 2
  return words.length<=4&&!sentence.test(words[0])?1:0
}
const opener=new RegExp('^_?(?:(?:Melee|Ranged)(?: or Ranged)? (?:Weapon |Spell )?Attack|(?:'+abilities+') Saving Throw|Trigger:)')
const limited=/\((?:Recharge|\d+\/|Costs \d)/i
const spells=/^(?:[-•*] ?)?_?(?:\*\*)?_?((?:At[ -]will|Constant|\d+\/(?:Day|Turn|(?:Short |Long )?Rest)(?: Each)?|Cantrips?(?: \([^()]{0,40}\))?|\d(?:st|nd|rd|th)(?:-\d(?:st|nd|rd|th))?[ -]level(?: \([^()]{0,40}\))?)):_?(?:\*\*)?_? */i
const bulletMark=/^[-•·▪●◦‣*] ?(?=\S)/
const ends=(s:string)=>/[.!?)"][_*]*$/.test(s)
type Start={name:string,rest:string,/** Lines used by the name. */ used:number}

/** A bold name. Labels such as **Hit:** end with a colon and are not names. */
function marked(line:string):Start|undefined{
  const m=/^(?:_\*\*([^*]+)\*\*_|\*\*([^*]+)\*\*|_([^_*]+[.])_)[ ]*(.*)$/.exec(line)
  if(!m)return
  const name=(m[1]??m[2]??m[3]).trim()
  if(/:$/.test(name)||/^:/.test(m[4])||notNames.test(name.replace(/\.$/,'')))return
  if(!m[1]&&!/[.!?]$/.test(name))return
  if(m[3]&&nameLike(name.slice(0,-1))<2)return
  return {name:name.replace(/\.$/,''),rest:m[4],used:1}
}
const named=/^([^.!?:]{2,80}?(?:\([^()]{1,60}\))?)([.!?])(?=\s|$) */
const coloned=/^([^.!?:]{2,60}?(?:\([^()]{1,60}\))?): +(?=\S)/
/** Lists of spells end without a full stop, also when their last item is wrapped. */
function listing(lines:string[],from:number){
  for(let i=from;i>=0&&i>from-8;i--){
    if(spells.test(lines[i])||bulletMark.test(lines[i]))return true
    if(!lines[i]||ends(lines[i])||/[.!?:] /.test(lines[i]))return false
  }
  return false
}
/** Whether an entry starts on this line. The line before must have ended its sentence, or the new one must be unmistakable. */
export function startAt(lines:string[],i:number,open:{long?:boolean,colon?:boolean,width?:number}={}):Start|undefined{
  const line=lines[i],sure=marked(line)
  if(!line||bulletMark.test(line)&&!sure||spells.test(line))return
  let p=i-1
  while(p>=0&&!lines[p])p--
  const before=p<0?'':lines[p],gap=p<i-1||p<0
  if(sure)return !before||ends(before)||gap||/^_\*\*/.test(line)?sure:undefined
  const next=lines[i+1]??'',probe=(line+' '+next).trim().slice(0,400),m=(open.colon?coloned:named).exec(probe)
  if(!m)return
  // A name may run on into the next line, but then it is all there is on this one.
  const inside=m[0].trimEnd().length<=line.length
  const name=m[1].trim()+(m[2]&&m[2]!=='.'?m[2]:''),rest=probe.slice(m[0].length),kind=nameLike(m[1].trim())
  if(!inside&&kind<2||!/^["'(_*]*[\p{Lu}\d+]/u.test(rest))return
  const over=!before||ends(before)||gap
  if(!inside&&!over)return
  const strong=opener.test(rest)||limited.test(name)
  if(kind===0||kind===1&&!strong&&!(gap||open.long||ends(before)&&before.length<(open.width??0)*.7))return
  if(before&&!ends(before)&&!strong&&!(gap&&kind===2)&&!listing(lines,p))return
  if(before&&!ends(before)&&strong&&kind===1&&!gap)return
  return inside?{name,rest:line.slice(m[0].length),used:1}:{name,rest:next.slice(m[0].trimEnd().length-line.length-1).trim(),used:2}
}

// ---- The text of an entry
const resumes=new RegExp('^[_*]*(?:'+results+')[_*]*:')
/** Undoes line wrapping. Paragraphs, lists and tables keep their own lines. */
export function flow(lines:string[],long=false):string{
  const out:{text:string,item:boolean}[]=[]
  let gap=true
  for(const raw of lines.flatMap(l=>l.length>8000?[l]:l.replace(/(?<=\S) (?=(?:\*\*)?(?:At Will|\d+\/Day(?: Each)?):)/gi,'\n').split('\n'))){
    if(!raw){gap=true;continue}
    const last=out.at(-1),spell=spells.exec(raw),row=/^\|.*\|$/.test(raw)
    // A bracket that is still open, as in (1d4 / - 1), is no place for a list.
    if(last&&/\([^()]*$/.test(last.text.slice(-80)))last.text+=' '+raw
    else if(spell)out.push({text:'- **'+spell[1]+':** '+raw.slice(spell[0].length),item:true})
    else if(row)out.push({text:raw,item:true})
    else if(bulletMark.test(raw)&&!/^-\d/.test(raw))out.push({text:'- '+raw.replace(bulletMark,''),item:true})
    else if(last&&resumes.test(raw))last.text+=' '+raw
    else if(last&&!/^\|/.test(last.text)&&!(gap&&(ends(last.text)||last.item||/^[\p{Lu}_*]/u.test(raw)))&&!(long&&ends(last.text)&&/^[\p{Lu}_*]/u.test(raw)))last.text+=' '+raw
    else out.push({text:raw,item:false})
    gap=false
  }
  return out.map((p,i)=>(i?p.item&&out[i-1].item?'\n':'\n\n':'')+p.text).join('')
}
const damage='\\d+(?: \\(\\d+d\\d+(?: [+-] \\d+)?\\))? (?:'+damageTypes.join('|')+') damage'
const half=new RegExp('(^|[.!?] )([A-Z](?:[^.!?\\n]|ft\\.){3,300}?) must make a DC (\\d+) ('+abilities+') saving throw, taking ('+damage+'(?: plus '+damage+')*)'+
  ' on a failed save,? or half as much(?: damage)? on a successful (?:one|save)\\.','i')
const olderAttack=/(Melee or Ranged|Melee|Ranged) (Weapon|Spell) Attack: ?([+-]\d+)(?: to hit)?(?: \(([^()]{1,80})\))?,? ?([^\n]{0,200}?)\.? ?Hit: ?/i
function attack(_:string,kind:string,spell:string,bonus:string,note:string|undefined,about:string){
  const reach=/reach (\d+) ?(?:ft\.?|feet)/i.exec(about),range=/range (\d+(?:\/\d+)?) ?(?:ft\.?|feet)(?: ?\/ ?(\d+) ?(?:ft\.?|feet))?/i.exec(about)
  const target=about.replace(reach?.[0]??'','').replace(range?.[0]??'','').replace(/^[\s,.]*(?:or\b)?[\s,.]*|[\s,.]+$/g,'').replace(/ ?\(/g,', ').replace(/\)/g,'')
  const notes=[note,/spell/i.test(spell)?'spell attack':'',/^one target$/i.test(target)?'':target].filter(Boolean).join('; ')
  const where=[reach&&'reach '+reach[1]+' ft.',range&&'range '+range[1]+(range[2]?'/'+range[2]:'')+' ft.'].filter(Boolean).join(' or ')
  return '_'+kind.replace(/\b[a-z](?=elee|anged)/g,c=>c.toUpperCase())+' Attack Roll:_ '+bonus+(notes?' ('+notes+')':'')+(where?', '+where:'')+' _Hit:_ '
}
const loose=(words:string)=>new RegExp('[_*]*(?<![\\p{L}\\d])('+words+') ?[_*]*:[_*]*(?= |$)','gmu')
const saveLabel=loose('(?:Response ?— ?)?(?:'+abilities+') Saving Throw'),rollLabel=loose('(?:Melee or Ranged|Melee|Ranged) Attack Roll'),resultLabel=loose(results)
/** Writes the text the way the SRD library does, so that one reader serves both. */
export function official(text:string):string{
  let s=text.replace(/(\d) ?\((\d+) ?d ?(\d+)(?: ?([+-]) ?(\d+))?\)/gi,(_,n,a,b,sign,c)=>n+' ('+a+'d'+b+(sign?' '+sign+' '+c:'')+')')
    .replace(new RegExp('(\\d\\)?) ('+damageTypes.join('|')+') damage','gi'),(_,n,type)=>n+' '+capital(type.toLowerCase())+' damage')
    .replace(/([+-]) (?=\d+(?: to hit|, (?:reach|range)))/gi,'$1')
  if(/(?:Weapon|Spell) Attack/i.test(s))s=s.replace(/[_*]*((?:Melee or Ranged|Melee|Ranged) (?:Weapon|Spell) Attack)[_*]*:[_*]*/gi,'$1:')
    .replace(/[_*]*(?<!\p{L})Hit[_*]*:[_*]*/gu,'Hit:').replace(olderAttack,attack)
  s=s.replace(half,(_,start,who,dc,key,hurt)=>start+'_'+capital(key.toLowerCase())+' Saving Throw:_ DC '+dc+', '+
    who[0].toLowerCase()+who.slice(1)+'. _Failure:_ '+hurt+'. _Success:_ Half damage.')
  return normalise(s.replace(saveLabel,'_$1:_').replace(rollLabel,'_$1:_').replace(resultLabel,'_$1:_'))
}
const olderSave=new RegExp('DC (\\d{1,2}) ('+abilities+')(?: or (?:'+abilities+'))? saving throw|('+abilities+') saving throw \\(DC (\\d{1,2})\\)','i')
const qualifier=(name:string)=>name.replace(/\(Recharges? /i,'(Recharge ').replace(/ ?- ?(?=\d\))/,'-')
  .replace(/\b(?:(?:short or )?long|short) rest\b/gi,s=>s.replace(/\b[slr]/g,c=>c.toUpperCase())).replace(/(\d)\/day\b/g,'$1/Day')
/** Builds an entry. `linked` tells that an older saving throw was added beside the wording it comes from. */
export function entryOf(name:string,lines:string[],older:boolean,long:boolean):{entry:Entry,linked:boolean}{
  const title=qualifier(bare(name)),text=flow(lines,long)
  // Far longer than any real entry: kept as it is, without looking for attacks.
  if(text.length>6000)return {entry:{name:title,text},linked:false}
  const entry=readEntry(title,official(text)),found=older&&!entry.save?olderSave.exec(entry.text??''):null
  if(found)entry.save={ability:ability(found[2]??found[3])!,dc:Number(found[1]??found[4])}
  return {entry,linked:!!found}
}

/** Splits a section into entries. `intro` holds the lines before the first one. */
export function splitEntries(lines:string[],long:boolean):{intro:string[],found:{name:string,lines:string[]}[]}{
  const width=lines.reduce((n,l)=>Math.max(n,l.length),0)
  const scan=(colon:boolean)=>{
    const intro:string[]=[],found:{name:string,lines:string[]}[]=[],bold=lines.filter(l=>/^_\*\*/.test(l)).length
    let into=intro,options=''
    for(let i=0;i<lines.length;i++){
      const at=startAt(lines,i,{long,colon,width})
      // In marked text an unmarked name counts only when an attack or a save follows.
      const real=at&&(!bold||marked(lines[i])||opener.test(at.rest)&&/^[^_*]/.test(lines[i]))
      const before=into.findLast(Boolean)??''
      const last=at?.name.replace(/ \([^()]*\)$/,'').split(' ').at(-1)??''
      // "uses one of the following breath weapons:" is followed by options, which belong to the same entry.
      if(real&&!marked(lines[i])&&found.length&&(/:$/.test(before)||options&&last===options)){
        options=last
        into.push('',lines[i])
      }else if(real){
        options=''
        found.push({name:at.name,lines:into=[at.rest]})
        i+=at.used-1
      }else into.push(lines[i])
    }
    return {intro,found}
  }
  const first=scan(false)
  return first.found.length?first:scan(true)
}
