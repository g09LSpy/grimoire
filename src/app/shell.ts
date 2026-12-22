// The frame around every page: navigation, header, page mount, now-playing bar and theme.
// It only draws what it is given; it reads no records and knows no page.
import {escape as e} from '../core/journal.ts'
import {$,btn,icon} from './markup.ts'
import {tabs} from './tabs.ts'

export type Frame = {
  current:string
  revision:number
  page:string
  now:{session:unknown, location:unknown, date:unknown, action:string, campaignId?:string}
}

let barObserver:ResizeObserver|undefined

function rail({current,revision}:Frame){
  const links=Object.entries(tabs).map(([name,tab])=>btn('go',icon(tab.icon)+'<span>'+name+'</span>',name,name===current?'active':''))
  return `<aside class="rail"><div class="brand"><img src="/seal192.png" alt="">Grimoire</div>
    <nav aria-label="Chapters">${links.join('')}</nav>
    <footer>Private DM journal<br><small>Local vault · ${revision}</small></footer></aside>`
}

function header(current:string){
  const search=btn('search',icon('search')+'Search <small class="hotkey">Ctrl K</small>')
  const look=document.body.dataset.theme==='dark'?'Parchment':'Candlelight'
  const theme=btn('theme',icon('theme')+'<span class="hotkey">'+look+'</span>')
  return `<header class="top"><h1>${tabs[current]?.title??current}</h1>
    <div class="actions">${search}${theme}${btn('new',icon('plus')+'Note','Notes','primary')}</div></header>`
}

function nowBar({now}:Frame){
  const place=`<span class="muted">${e(now.location||'')} · ${e(now.date||'Date unset')}</span>`
  return `<div class="now"><strong>Now playing</strong><span>${e(now.session||'No active session')}</span>`+
    `${place}${btn(now.action,'Set scene',now.campaignId,'quiet')}</div>`
}

export function paintFrame(frame:Frame){
  $('#shell').innerHTML=`${rail(frame)}
    <main>${header(frame.current)}
    <div id="page">${frame.page}</div>
    ${nowBar(frame)}</main>`
  $('.rail .active').setAttribute('aria-current','page')
  $('.rail .active').scrollIntoView({block:'nearest',inline:'nearest'})
  // The page needs the bar height to keep its last rows clear of it.
  barObserver??=new ResizeObserver(([box])=>{
    document.body.style.setProperty('--bar-height',box.target.getBoundingClientRect().height+'px')
  })
  barObserver.disconnect()
  barObserver.observe($('.now'))
  $('[data-action="theme"]').setAttribute('aria-label','Switch theme')
}

export function toggleTheme(){
  document.body.dataset.theme=document.body.dataset.theme==='dark'?'light':'dark'
  localStorage.setItem('look-v2',document.body.dataset.theme)
}

export function applyStoredTheme(){
  document.body.dataset.theme=localStorage.getItem('look-v2')||'light'
}
