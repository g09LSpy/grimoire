export const node=(name:string,text='')=>{
  const d=document.createElement('div')
  d.className='studio-'+name;d.textContent=text
  return d
}
export function button(text:string,title:string,run:()=>void){
  const b=document.createElement('button')
  b.type='button';b.textContent=text;b.title=title;b.onclick=run
  return b
}

// Original 24-unit tool glyphs. Captions and shortcuts are available on hover.
export const rail=[
  ['select','Select · V','M4 3l16 10-7 1 4 6-3 2-4-7-5 5z'],
  ['pan','Pan · hold Space','M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4'],
  ['nodes','Edit nodes','M3 16h5v5H3zM16 3h5v5h-5zM5 16C5 7 11 5 16 5M3 5h8M5 5v7'],
  ['coast','Add land · M · X to subtract','M2 17l7-13 5 9 3-5 5 9M6 10l3 2 2-3M2 20q4-2 9 0t11 0'],
  ['paint','Paint texture · B','M10 15l-2-2L18 2q4-2 3 3zM8 13q-4 0-5 5l-1 3q10 0 8-6'],
  ['erase','Erase paint','M11 20H7l-5-5L14 3l7 7zM7 10l7 7M11 20h10'],
  ['stamps','Stamp library · F','M4 18v-4q0-2 6-3L9 6a3 3 0 1 1 6 0l-1 5q6 1 6 3v4zM5 21h14'],
  ['road','Road','M3 21C3 10 18 15 13 3M14 21C14 14 22 13 16 3M8 20l1-2M13 14l2-2M16 8V7'],
  ['river','River','M9 2c14 8-11 6-3 12s9 4 4 8M14 2c13 10-9 7 1 12s4 6 3 8'],
  ['label','Lettering · T','M4 8V4h16v4M12 4v16M8 20h8'],
  ['room','Dungeon room','M10 20H3V4h18v16h-5M9 4v7H3M16 20v-6a6 6 0 0 0-6 6'],
  ['light','Light','M8 14a6 6 0 1 1 8 0l-1 3H9zM10 21h4M12 1V0M4 4 2 2M20 4l2-2M4 13l-2 1M20 13l2 1'],
  ['pin','Private pin','M12 22S4 14 4 10a8 8 0 1 1 16 0q0 4-8 12M9 10a3 3 0 1 1 6 0 3 3 0 1 1-6 0'],
  ['ruler','Measure travel','M2 16 16 2l6 6L8 22zM6 12l3 3M10 8l2 2M14 4l3 3']
]
const shortcuts=[
  ['V · B · M · T','Select, brush, land, text'],['F · O · X','Browse stamps, last stamp, swap land mode'],
  ['L · R · Enter','Plot road or region, finish'],
  ['Space + drag · middle drag','Pan'],['Wheel','Zoom at cursor'],['W / S · Shift + wheel','Adjust size'],
  ['E / D','Adjust opacity'],['Comma / period · Ctrl + wheel','Rotate, hold Alt for precision'],
  ['H / J','Mirror selection horizontally or vertically'],['Shift + click · drag empty space','Extend selection, select rectangle'],
  ['Arrows','Nudge · Shift ×10, Alt ×0.1'],['Ctrl + C / V / D','Copy, paste, duplicate'],
  ['Ctrl + G · Ctrl + Shift + G','Group, ungroup'],['Ctrl + Z / Y / S','Undo, redo, save'],
  ['Ctrl + K','Search commands or customize tool keys'],['Tab · ? · Escape','Toggle controls, show keys, cancel']
]

export function shortcutHelp(){
  const help=document.createElement('dialog')
  help.className='studio-help';help.setAttribute('aria-label','Studio shortcuts')
  help.append(node('brand','Studio shortcuts'),button('Close','Back to canvas',()=>help.close()))
  for(const [keys,description] of shortcuts)help.append(node('keys',keys),node('description',description))
  help.addEventListener('keydown',e=>e.stopPropagation())
  return help
}

export type Widths=Record<string,number>
const standard:Widths={desk:268,props:286}
// The bar that resizes a dock by dragging or with the arrow keys.
export function grip(side:'desk'|'props',panel:HTMLElement,stage:HTMLElement,prefs:Widths,save:()=>void){
  const g=node('grip')
  const resize=(w:number)=>{
    prefs[side]=Math.max(238,Math.min(460,w))
    panel.style.setProperty('--studio-width',prefs[side]+'px')
  }
  resize(Number.isFinite(prefs[side])?prefs[side]:standard[side])
  g.tabIndex=0;g.setAttribute('role','separator');g.setAttribute('aria-orientation','vertical')
  g.setAttribute('aria-label','Resize '+side+' with arrow keys')
  g.title='Drag to resize · double-click to reset'
  g.onpointerdown=e=>{
    if(e.button)return
    const start=e.clientX,w=panel.offsetWidth
    const sign=(panel.getBoundingClientRect().left<stage.getBoundingClientRect().left)?1:-1
    g.setPointerCapture(e.pointerId)
    g.onpointermove=e=>resize(w+(e.clientX-start)*sign)
  }
  g.onlostpointercapture=()=>{g.onpointermove=null;save()}
  g.ondblclick=()=>{resize(standard[side]);save()}
  g.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    resize(prefs[side]+(e.key==='ArrowRight'?12:-12));save()
  }
  return g
}
