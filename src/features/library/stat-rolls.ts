// Finds what can be rolled in a stat block, and rolls it. The stored text is never changed: buttons are laid over the page.
import {escape as e} from '../../core/journal.ts'
import {signed} from '../../homebrew/calc.ts'
import {parseDice,type Dice} from '../../homebrew/calc.ts'
import {damageTypes} from '../../homebrew/schema.ts'

export type RollKind='d20'|'damage'|'dice'|'recharge'
export type Roll={kind:RollKind,label:string,/** What to add to a d20, or the least number that recharges. */ bonus?:number,formula?:string,attack?:boolean,
  /** Damage of a saving throw. A critical hit does not double it. */ save?:boolean}
export type Spot=Roll&{start:number,end:number}

const number=(text:string)=>Number(text.replace(/[−–]/g,'-').replace(/\s/g,''))
const plus='[+\\-−–]'
const dice='\\d*d\\d+(?:\\s*'+plus+'\\s*\\d*d\\d+)*(?:\\s*'+plus+'\\s*\\d+)?'

const letters=(s:string)=>'['+s[0]+s[0].toLowerCase()+']'+s.slice(1)
const harm='(?: (?:'+damageTypes.map(letters).join('|')+'|or|and|extra|additional|bonus|weapon),?)*'

/** Everything that can be rolled in one passage. `name` is the action it belongs to. */
export function rollsIn(text:string,name=''):Spot[]{
  const spots:Spot[]=[]
  const add=(start:number,length:number,roll:Roll)=>{
    const end=start+length
    if(!spots.some(s=>start<s.end&&end>s.start))spots.push({start,end,...roll})
  }
  const each=(pattern:string,use:(m:RegExpExecArray)=>void)=>{for(const m of text.matchAll(new RegExp(pattern,'g')))use(m as RegExpExecArray)}
  const at=(m:RegExpExecArray,part:string)=>m.index+m[0].lastIndexOf(part)
  each('Attack Roll:\\s*('+plus+'\\d+)',m=>add(at(m,m[1]),m[1].length,{kind:'d20',label:(name||'Attack')+' to hit',bonus:number(m[1]),attack:true}))
  each('('+plus+'\\d+) to hit',m=>add(m.index,m[1].length,{kind:'d20',label:(name||'Spell')+' to hit',bonus:number(m[1]),attack:true}))
  // "13 (1d10 + 8) Slashing damage": the average belongs to the button.
  each('(?:\\d+ \\()?('+dice+')\\)?(?:('+harm+') damage)?',m=>{
    const formula=m[1].replace(/[−–]/g,'-'),whole=/^\d+ \(/.test(m[0])
    if(!parseDice(formula))return
    const start=whole?m.index:m.index+m[0].indexOf(m[1]),shown=whole?m[0].slice(0,m[0].indexOf(')')+1):m[1]
    const hurts=m[2]!==undefined,what=((m[2]??'')+' damage').trim().toLowerCase()
    const save=hurts&&/saving throw/i.test(text.slice(0,start))
    add(start,shown.length,{kind:hurts?'damage':'dice',label:[name,hurts?what:''].filter(Boolean).join(', ')||'Dice',formula,...(save?{save}:{})})
  })
  each('Recharge (\\d)(?:[-–−]6)?(?=\\))',m=>add(m.index,m[0].length,{kind:'recharge',label:name||'Recharge',bonus:Number(m[1])}))
  return spots.sort((a,b)=>a.start-b.start)
}
/** "Perception +13, Stealth +6" */
export const skillRolls=(text:string):Spot[]=>[...text.matchAll(new RegExp('([A-Z][A-Za-z\' ]*?) ('+plus+'\\d+)','g'))]
  .map(m=>({start:m.index,end:m.index+m[0].length,kind:'d20' as const,label:m[1].trim(),bonus:number(m[2])}))

export type Mode='normal'|'advantage'|'disadvantage'
export type Result={label:string,total:number,detail:string,note?:string,/** A natural 20 or 1 on an attack. */ natural?:20|1}
const die=(sides:number,rng:()=>number)=>1+Math.floor(rng()*sides)

function throwDice({terms,flat}:Dice,times:number,rng:()=>number){
  let total=flat
  const shown=terms.map((t,i)=>{
    const rolls=Array.from({length:t.count*times},()=>die(t.sides,rng))
    total+=t.sign*rolls.reduce((a,b)=>a+b,0)
    return (t.sign<0?'− ':i?'+ ':'')+t.count*times+'d'+t.sides+' ['+(rolls.length>20?rolls.slice(0,20).join(', ')+', …':rolls.join(', '))+']'
  })
  if(flat)shown.push((flat<0?'− ':'+ ')+Math.abs(flat))
  return {total,detail:shown.join(' ')}
}

/** Rolls once. A critical hit rolls the damage dice twice, as in the 2024 rules; the flat bonus counts once. */
export function rollIt(roll:Roll,{mode='normal',critical=false}:{mode?:Mode,critical?:boolean}={},rng:()=>number=Math.random):Result{
  const {label}=roll
  if(roll.kind==='recharge'){
    const n=die(6,rng),ready=n>=roll.bonus!
    return {label,total:n,detail:'1d6, ready on '+roll.bonus+(roll.bonus===6?'':' or more'),note:ready?'It recharges':'Not yet'}
  }
  if(roll.kind==='d20'){
    const rolls=mode==='normal'?[die(20,rng)]:[die(20,rng),die(20,rng)]
    const kept=mode==='disadvantage'?Math.min(...rolls):Math.max(...rolls)
    const natural=roll.attack&&(kept===20||kept===1)?kept:undefined
    return {label,total:kept+roll.bonus!,detail:'d20 ['+rolls.join(', ')+'] '+signed(roll.bonus!)+(mode==='normal'?'':', '+mode),
      ...(natural?{natural,note:natural===20?'Critical hit':'Natural 1, a miss'}:{})}
  }
  const hit=critical&&roll.kind==='damage',doubled=hit&&!roll.save
  const {total,detail}=throwDice(parseDice(roll.formula)!,doubled?2:1,rng)
  return {label,total:Math.max(0,total),detail,...(doubled?{note:'Critical: dice doubled'}:hit?{note:'Not doubled, a saving throw has no critical hit'}:{})}
}

// ---- On the page
const title=(roll:Roll)=>{
  const what=roll.kind==='d20'?'d20 '+signed(roll.bonus!):roll.kind==='recharge'?'1d6':roll.formula
  return 'Roll '+roll.label+': '+what
}
function button(roll:Roll,text:string){
  const b=document.createElement('button')
  b.type='button'
  b.className='roll'
  b.dataset.lib='dice'
  b.dataset.key=JSON.stringify({kind:roll.kind,label:roll.label,bonus:roll.bonus,formula:roll.formula,attack:roll.attack,save:roll.save})
  b.title=title(roll)
  b.textContent=text
  return b
}
/** Turns ranges of the element's text into buttons. A range across several tags is left as text. */
function lay(el:Element,spots:Spot[]){
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes:[Text,number][]=[]
  let at=0
  for(let n=walker.nextNode() as Text|null;n;n=walker.nextNode() as Text|null){nodes.push([n,at]);at+=n.data.length}
  for(const [node,from] of nodes.reverse())for(const s of [...spots].reverse()){
    const start=s.start-from,end=s.end-from
    if(start<0||end>node.data.length||node.parentElement?.closest('button'))continue
    const rest=node.splitText(start)
    rest.splitText(end-start)
    rest.replaceWith(button(s,rest.data))
  }
}
/** Makes the numbers of a finished stat block rollable. */
export function makeRollable(block:Element){
  const each=(selector:string,use:(el:HTMLElement)=>void)=>block.querySelectorAll<HTMLElement>(selector).forEach(use)
  each('.abilities',table=>{
    const names=[...table.querySelectorAll('thead th')].map(th=>th.textContent??'')
    const [,mods,saves]=table.querySelectorAll('tbody tr')
    for(const [row,what] of [[mods,'check'],[saves,'save']] as const)row?.querySelectorAll('td').forEach((td,i)=>{
      const text=td.textContent??''
      td.replaceChildren(button({kind:'d20',label:names[i]+' '+what,bonus:number(text)},text))
    })
  })
  each('.statline>div,.facts>div',row=>{
    const name=row.querySelector('dt')?.textContent??'',dd=row.querySelector('dd')
    if(!dd)return
    const text=dd.textContent??''
    if(name==='Initiative'){
      const m=/^\s*([+\-−–]\d+)/.exec(text)
      if(m)lay(dd,[{kind:'d20',label:'Initiative',bonus:number(m[1]),start:m[0].length-m[1].length,end:m[0].length}])
    }else if(name==='Skills')lay(dd,skillRolls(text))
    else if(name==='HP')lay(dd,rollsIn(text,'Hit Points'))
  })
  each('.passages p,.passages li',el=>{
    const text=el.textContent??'',run=el.querySelector('.run')?.textContent??''
    lay(el,rollsIn(text,run.replace(/\s*\(.*$/,'').replace(/[.:]\s*$/,'')))
  })
}

// ---- The tray. It keeps the last rolls while the DM looks at other creatures.
const kept=8
export type Tray={mode:Mode,critical:boolean,log:(Result&{who:string})[],open?:boolean}
export const tray:Tray={mode:'normal',critical:false,log:[]}
export function rollInto(t:Tray,who:string,roll:Roll,rng:()=>number=Math.random){
  const result=rollIt(roll,t,rng)
  // The next damage belongs to the last attack, so its critical hit is remembered until the next one.
  if(roll.attack)t.critical=result.natural===20
  t.log=[{who,...result},...t.log].slice(0,kept)
  return result
}
const line=(r:Result&{who:string})=>'<li><b>'+e(r.total)+'</b> <span>'+e(r.who+' · '+r.label)+'<small>'+e([r.detail,r.note].filter(Boolean).join('. '))+'</small></span></li>'
const modes:[Mode,string][]=[['normal','Normal'],['advantage','Advantage'],['disadvantage','Disadvantage']]
export function trayView(t:Tray){
  const [last,...earlier]=t.log
  return '<div class="tray-last" role="status">'+(last?
      '<b class="total'+(last.natural?' natural-'+last.natural:'')+'">'+e(last.total)+'</b><p><strong>'+e(last.label)+'</strong>'+
      (last.note?' <em>'+e(last.note)+'</em>':'')+'<small>'+e(last.detail)+'</small></p>'
      :'<p class="hint">Pick any underlined number to roll it.</p>')+'</div>'+
    '<div class="tray-set"><div class="tray-modes" role="group" aria-label="d20 rolls">'+modes.map(([m,name])=>
      '<button type="button" data-lib="dice-mode" data-key="'+m+'" aria-pressed="'+(t.mode===m)+'">'+name+'</button>').join('')+'</div>'+
    '<button type="button" data-lib="dice-critical" data-key="" aria-pressed="'+t.critical+'" title="Damage rolls twice as many dice">Critical</button></div>'+
    (earlier.length?'<details class="tray-log"'+(t.open?' open':'')+'><summary>Earlier rolls ('+earlier.length+')</summary><ol>'+earlier.map(line).join('')+
      '</ol><button type="button" class="quiet" data-lib="dice-clear" data-key="">Clear</button></details>':'')
}
