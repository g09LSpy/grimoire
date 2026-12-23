// The frame around every page: chapters, header, page mount, now-playing bar, theme and motion.
// It only draws what it is given; it reads no records and knows no page.
import {escape as e} from '../core/journal.ts'
import {headerFor,isReplaced,plate} from '../ui/art.ts'
import {artKey} from '../features/pictures/own.ts'
import {dock,pageHeader,topBar,type Chapter,type PageHeader} from '../ui/components.ts'
import {$,btn,icon} from './markup.ts'
import {tabs} from './tabs.ts'

export type Frame = {
  current:string
  page:string
  header?:Partial<PageHeader>
  now:{session:unknown, location:unknown, date:unknown, action:string, campaignId?:string}
}

const themeKey='look-v3', motionKey='motion'
const chapters:Chapter[]=Object.entries(tabs).map(([id,tab])=>({id,label:id,icon:tab.icon,attrs:{'data-action':'go','data-id':id}}))
const firstChapters=['Campaign','Combat','Monsters','Characters']
let barObserver:ResizeObserver|undefined, heroObserver:IntersectionObserver|undefined
let shown=''

const motionOn=()=>document.body.dataset.motion!=='off'

function tools(){
  const dark=document.body.dataset.theme==='dark'
  const motion=`<button type="button" class="quiet motion" data-shell="motion" aria-pressed="${motionOn()}" aria-label="Candlelight motion" title="Candlelight motion">${icon('flame')}</button>`
  return btn('search',icon('search')+'<span class="sr">Search</span>','','quiet')+motion+
    btn('theme',icon(dark?'sun':'theme'),'','quiet')+btn('new',icon('plus')+'Note','Notes','primary')
}

function nowBar({now}:Frame){
  const place=[now.location,now.date].filter(Boolean).join(' · ')
  return `<div class="now"><strong>Now playing</strong><span>${e(now.session||'No active session')}</span>`+
    `<span class="muted">${e(place)}</span>${now.campaignId?btn('jot',icon('edit')+'<span>Jot<span class="wide-only"> it down</span></span>','','quiet'):''}${btn(now.action,'Set scene',now.campaignId,'quiet')}</div>`
}

function watchBar(){
  // The page needs the bar height to keep its last rows clear of it.
  barObserver??=new ResizeObserver(([box])=>{
    document.body.style.setProperty('--bar-height',box.target.getBoundingClientRect().height+'px')
  })
  barObserver.disconnect()
  barObserver.observe($('.now'))
}

// Embers cost nothing once the picture has scrolled away.
function watchHero(){
  heroObserver??=new IntersectionObserver(list=>{const now=list.at(-1)!;now.target.toggleAttribute('data-still',!now.isIntersecting)})
  heroObserver.disconnect()
  const embers=$('.embers')
  if(embers)heroObserver.observe(embers)
}

// A redraw replaces every element, so the keyboard position has to be carried over by hand.
function rememberFocus(){
  const from=document.activeElement as HTMLElement|null
  const {action,id,shell}=from?.dataset??{}
  if(!from?.closest('#shell')||!(action||shell))return
  return shell?`[data-shell="${shell}"]`:`[data-action="${CSS.escape(action!)}"][data-id="${CSS.escape(id??'')}"]`
}

// Not scrollIntoView: newer Chromium then lets Tab start at that button, past the skip link.
function showCurrent(){
  const nav=$('#chapters'),button=nav?.querySelector('[aria-current]')
  if(!nav||!button)return
  const box=nav.getBoundingClientRect(),at=button.getBoundingClientRect()
  if(at.left<box.left)nav.scrollLeft-=box.left-at.left
  else if(at.right>box.right)nav.scrollLeft+=at.right-box.right
}

/** The ornaments are drawn by the style sheets, which take the DM's own picture from here. */
function dress(){
  for(const [id,name] of [['ornament-border','--ornament'],['ornament-initial','--initial']]){
    if(isReplaced(id))document.body.style.setProperty(name,`url("${plate(id)!.file}")`)
    else document.body.style.removeProperty(name)
  }
}

export function paintFrame(frame:Frame){
  const {current}=frame, cover=headerFor(current), back=rememberFocus(), moved=shown!==''&&shown!==current
  shown=current
  document.body.dataset.tab=current.toLowerCase()
  document.title=current+' • Grimoire'
  $('#shell').innerHTML=`<a class="skip" href="#page" data-shell="skip">Skip to the page</a>
    ${topBar(chapters,current,tools())}
    <main>${pageHeader({title:tabs[current]?.title??current,lede:tabs[current]?.lede,plate:cover,cornerHtml:cover?btn('picture',icon('picture')+'<span class="sr">Change the picture of this chapter</span>',artKey(cover.id),'quiet change-picture'):'',...frame.header})}
    <div id="page" tabindex="-1">${frame.page}</div>
    ${nowBar(frame)}</main>${dock(chapters,current,firstChapters)}`
  showCurrent()
  dress()
  $('[data-action="theme"]').setAttribute('aria-label','Switch theme')
  $('[data-action="theme"]').title='Switch theme'
  watchBar()
  watchHero()
  if(moved)$('#chapter-title').focus({preventScroll:true})
  else if(back)[...document.querySelectorAll<HTMLElement>(back)].find(el=>el.offsetParent)?.focus({preventScroll:true})
}

function drawer(open:boolean){
  const button=$('.dock [data-shell="drawer"]')
  if(!button||(button.getAttribute('aria-expanded')==='true')===open)return
  button.setAttribute('aria-expanded',String(open))
  $('.bar').toggleAttribute('data-open',open)
  if(open)($('.bar nav [aria-current]')??$('.bar nav button')).focus()
  else button.focus()
}

export function setMotion(on:boolean){
  document.body.dataset.motion=on?'on':'off'
  localStorage.setItem(motionKey,on?'on':'off')
  document.querySelectorAll('.motion').forEach(b=>b.setAttribute('aria-pressed',String(on)))
  document.querySelectorAll<HTMLInputElement>('#motion').forEach(box=>{box.checked=on})
}

// The offline worker stores the paintings after the page has settled, so they never hold up the first visit.
function keepPictures(){
  if(!('serviceWorker' in navigator))return
  const ask=()=>window.setTimeout(()=>navigator.serviceWorker.ready.then(r=>r.active?.postMessage('art')),2500)
  navigator.serviceWorker.addEventListener('controllerchange',ask)
  if(navigator.serviceWorker.controller)ask()
}

// Buttons of the frame itself. They change nothing in the vault, so they work while an editor has unsaved changes.
export function bindShell(){
  keepPictures()
  document.addEventListener('click',ev=>{
    const target=ev.target as Element
    const key=target.closest<HTMLElement>('[data-shell]')?.dataset.shell
    if(key==='drawer')drawer(!$('.bar').hasAttribute('data-open'))
    else if(key==='motion')setMotion(!motionOn())
    else if(key==='skip'){ev.preventDefault();$('#page').focus()}
    else if(!target.closest('.bar nav'))$('.bar')?.hasAttribute('data-open')&&drawer(false)
  })
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&$('.bar')?.hasAttribute('data-open'))drawer(false)
  })
  document.addEventListener('change',ev=>{
    const box=ev.target as HTMLInputElement
    if(box.id==='motion')setMotion(box.checked)
  })
}

export function toggleTheme(){
  document.body.dataset.theme=document.body.dataset.theme==='dark'?'light':'dark'
  localStorage.setItem(themeKey,document.body.dataset.theme)
  paintChrome()
}

// The strip a phone draws around the page follows the theme.
function paintChrome(){
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',document.body.dataset.theme==='dark'?'#07131a':'#f3e8cf')
}

export function applyStoredTheme(){
  document.body.dataset.theme=localStorage.getItem(themeKey)||'dark'
  document.body.dataset.motion=localStorage.getItem(motionKey)||'on'
  paintChrome()
}
