// The party inventory view.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Stack} from './data.ts'
import type {Shelf} from './shelf.ts'
import {btn,choices,input,price,select} from './ui.ts'

function stackRow({heroes,find}:Shelf,s:Stack){
  return '<div class="row"><strong>'+e(find(s.id)?.title??s.title)+' × '+e(s.qty)+'</strong><div class="actions">'+
    (heroes.length>1?btn('move','Transfer one',s.id):'')+btn('sell','Sell one',s.id)+'</div></div>'
}

function heroInventory(shelf:Shelf,hero:Row){
  const {heroes}=shelf
  const others=heroes.filter(x=>x!==hero)
  return select('owner','Character',choices(heroes),hero.id)+
    '<div class="toolbar">'+input('funds','Purse, such as 12 gp 3 sp',price(hero.fields.purse??0))+
    btn('fund','Set balance',hero.id)+'</div>'+
    (((hero.fields.pack??[]) as Stack[]).map(s=>stackRow(shelf,s)).join('')||'<p class="empty">Nothing carried yet.</p>')+
    (heroes.length>1?select('other','Transfer to',choices(others)):'')+
    '<p>Open any item in Gear to buy or give it. Legacy equipment notes remain on the character sheet.</p>'
}

export function inventoryView(shelf:Shelf,id?:string){
  const hero=shelf.heroes.find(h=>h.id===id)??shelf.heroes[0]
  return '<section class="panel stack"><div class="split"><h3>Party inventory</h3><div class="actions">'+
    '<button type="button" data-action="ledger">Gear & coin</button>'+btn('back','Back')+'</div></div>'+
    (hero?heroInventory(shelf,hero):'Create a character first.')+'</section>'
}
