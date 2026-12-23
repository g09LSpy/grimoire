// The bestiary by keyboard: / searches, arrows move through cards and lists, F marks a favourite.
type Keys={open:(id:string)=>void,star:(id:string)=>void,shown:()=>string|undefined,/** A wide screen shows the entry beside the list. */ wide:()=>boolean,/** Escape goes back to the list. */ close:()=>void}

const typing=(el:Element|null)=>Boolean(el?.closest('textarea,select,input:not([type=checkbox],[type=radio],[type=file])'))
/** The card or row to go to. Up and down look for the nearest one in the next line of cards. */
export function neighbour(boxes:{left:number,top:number}[],at:number,key:string):number{
  const step=(n:number)=>Math.min(boxes.length-1,Math.max(0,n))
  if(key==='ArrowRight')return step(at+1)
  if(key==='ArrowLeft')return step(at-1)
  if(key==='Home')return 0
  if(key==='End')return boxes.length-1
  const down=key==='ArrowDown',here=boxes[at],turn=down?1:-1
  let best=-1
  for(let i=at+turn;i>=0&&i<boxes.length;i+=turn){
    const box=boxes[i]
    if(Math.abs(box.top-here.top)<4)continue
    if(best>=0&&Math.abs(box.top-boxes[best].top)>=4)break
    if(best<0||Math.abs(box.left-here.left)<Math.abs(boxes[best].left-here.left))best=i
  }
  return best<0?at:best
}

let stop=()=>{}
export function bindKeys(root:HTMLElement,keys:Keys){
  // Each visit to the chapter mounts it again. Only the newest listens.
  stop()
  const items=()=>[...root.querySelectorAll<HTMLElement>('.beast-open,.library .entry')]
  function move(ev:KeyboardEvent,active:HTMLElement|null){
    const all=items(),at=active?all.indexOf(active):-1
    if(at<0)return
    ev.preventDefault()
    const next=all[neighbour(all.map(x=>x.getBoundingClientRect()),at,ev.key)]
    next.focus()
    next.scrollIntoView({block:'nearest'})
    if(next.matches('.entry')&&keys.wide()&&next!==active)keys.open(next.dataset.key!)
  }
  function onKey(ev:KeyboardEvent){
    if(!root.isConnected){stop();return}
    const active=document.activeElement as HTMLElement|null
    if(ev.defaultPrevented||ev.ctrlKey||ev.metaKey||ev.altKey||document.querySelector('dialog[open]')||!root.querySelector('.library'))return
    const search=root.querySelector<HTMLInputElement>('.filters [type=search]')
    if(active===search&&ev.key==='ArrowDown'){
      const [first]=root.querySelectorAll<HTMLElement>('#matches>.beasts .beast-open,#matches .entry')
      if(first){ev.preventDefault();first.focus()}
      return
    }
    if(typing(active))return
    if(/^(Arrow|Home$|End$)/.test(ev.key))return move(ev,active)
    if(ev.key==='Escape'&&root.querySelector('.triptych'))keys.close()
    else if(ev.key==='/'&&search?.offsetParent){ev.preventDefault();search.focus();search.select()}
    else if(ev.key.toLowerCase()==='f'&&!ev.repeat){
      const id=active?.closest('.beast')?.querySelector<HTMLElement>('.beast-open')?.dataset.key??active?.closest<HTMLElement>('.entry')?.dataset.key??
        (root.querySelector('.triptych')?keys.shown():undefined)
      if(id){ev.preventDefault();keys.star(id)}
    }
  }
  document.addEventListener('keydown',onKey)
  stop=()=>{document.removeEventListener('keydown',onKey);stop=()=>{}}
}
