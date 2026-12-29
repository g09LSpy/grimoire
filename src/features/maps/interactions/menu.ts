import {execute,type Context} from './context.ts'

const dialogStyle='position:fixed;inset:auto;margin:0;width:210px;padding:5px;border:1px solid #8e7754;border-radius:6px;'+
  'background:#1a1b20;box-shadow:0 12px 30px #0007;max-height:90vh;overflow:auto'
const itemStyle='display:flex;justify-content:space-between;align-items:center;text-align:left;width:100%;margin:0;'+
  'padding:5px 9px;border:none;border-radius:3px;color:#f2e8d5;font:13px system-ui;min-height:30px;background:transparent'

// Text, action and shortcut of each entry.
function entries(c:Context,id:string){
  const list=id?[['Focus selection','focus'],['Duplicate','duplicate','Ctrl+D'],['Copy','copy','Ctrl+C']]:
    [['Fit map','fit'],['Undo','undo','Ctrl+Z'],['Redo','redo','Ctrl+Y']]
  if(id){
    if(c.selected.size>1)list.push(['Group','group','Ctrl+G'])
    if(c.chosen().some(s=>s.group))list.push(['Ungroup','ungroup','Ctrl+Shift+G'])
    if(c.selected.size===1&&c.chosen()[0].points.length>1)list.push(['Edit nodes','nodes'])
    list.push(['Move to active layer','assign'],['Bring to front','front','Ctrl+]'],['Send to back','back','Ctrl+['],['One place up','raiseMark'],['One place down','lowerMark'],
      ['Delete','delete','Del'])
  }
  if(c.canPaste())list.push(['Paste','paste','Ctrl+V'])
  return list
}

function menuItem(text:string,hint:string|undefined,run:()=>void){
  const button=document.createElement('button')
  button.type='button';button.textContent=text
  button.style.cssText=itemStyle
  button.onfocus=()=>button.style.background='#55452f'
  button.onblur=()=>button.style.background='transparent'
  button.onpointerenter=()=>button.focus({preventScroll:true})
  if(hint){
    const label=document.createElement('small')
    label.style.cssText='color:#dbc397;font-size:11px';label.textContent=hint
    button.append(label)
  }
  button.onclick=run
  return button
}

export function openMenu(c:Context,ev:MouseEvent){
  const id=c.pickAt(ev),d=document.createElement('dialog')
  if(!id||!c.selected.has(id)){c.selected.clear();if(id)c.pick(id)}
  if(id)c.usePen('select')
  c.highlight();c.inspect()
  d.setAttribute('aria-label','Canvas actions')
  d.style.cssText=dialogStyle
  const buttons=entries(c,id).map(([text,key,hint])=>menuItem(text,hint,()=>{
    d.close()
    c.stage.focus({preventScroll:true})
    if(!c.busy())execute(c,key)
  }))
  d.append(...buttons)
  d.onkeydown=e=>{
    e.stopPropagation()
    if(!['ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    const n=buttons.length
    buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1)+n)%n].focus()
  }
  d.oncontextmenu=e=>e.preventDefault()
  d.onclick=e=>{if(e.target===d)d.close()}
  d.onclose=()=>d.remove()
  c.root.append(d);d.showModal()
  d.style.left=Math.max(0,Math.min(ev.clientX,innerWidth-d.offsetWidth-5))+'px'
  d.style.top=Math.max(0,Math.min(ev.clientY,innerHeight-d.offsetHeight-5))+'px'
}
