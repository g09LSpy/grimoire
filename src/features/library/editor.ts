import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {entry,revise,escape as e,markdown} from '../../core/journal.ts'
import {categories,category,tabOf,custom,stock,craft,foe,type Item,type Stack} from './data.ts'

const match=(x:Item,q:string)=>[x.title,x.group,x.body].join(' ').toLowerCase().includes(q)
export async function lookup(query:string){
  const q=query.toLowerCase().trim()
  if(!q)return []
  const all=(await Promise.all(categories.map(category))).flat()
  return all.filter(x=>match(x,q)).sort((a,b)=>Number(!a.title.toLowerCase().includes(q))-Number(!b.title.toLowerCase().includes(q)))
    .slice(0,40).map(x=>({tab:tabOf(x.id.split('/')[0]),title:x.title,id:x.id}))
}
const btn=(op:string,label:string,id='')=>'<button type="button" data-lib="'+op+'" data-key="'+e(id)+'">'+e(label)+'</button>'
const input=(name:string,label:string,v:unknown='',num=false,extra='')=>'<label>'+e(label)+'<input name="'+e(name)+'" value="'+e(v)+'" '+(num?'type="number" min="0" '+(['days','progress'].includes(name)?'step="0.5" ':''):'')+extra+'></label>'
const select=(key:string,label:string,opts:string[][],v='')=>'<label>'+e(label)+'<select name="'+key+'">'+opts.map(([id,text])=>'<option value="'+e(id)+'" '+(v===id?'selected':'')+'>'+e(text)+'</option>').join('')+'</select></label>'
const choices=(rows:{id:string,title:string}[])=>rows.map(x=>[x.id,x.title])
const nums=['xp','ac','hp','initiative','price','charges','days','cost','progress']
const monsterFields=['type','size','alignment','cr','xp','ac','hp','initiative','speed','scores','saves','skills','senses','languages','resistances','immunities','vulnerabilities']
const gearFields=['group','weight','price','rarity','damage','properties','requirements','attunement','charges']
const labels:Record<string,string>={price:'Unit price (cp)',cost:'Materials cost (cp)',progress:'Days worked',group:'Category',scores:'Scores (STR → CHA)',saves:'Saves (STR → CHA)',cr:'CR',hp:'HP',xp:'XP',ac:'AC'}
const label=(s:string)=>labels[s]||s[0].toUpperCase()+s.slice(1)
export async function mount(ctx:Context){
  const {root,tab,records,focus}=ctx
  const monster=tab==='Monsters',gear=tab==='Gear',kind=tab==='Rules'?'Homebrew':tab
  const groups=categories.filter(k=>tabOf(k)===tab)
  const rows=(k:string)=>records.filter(r=>r.kind===k)
  const row=(id:string)=>records.find(r=>r.id===id)!
  const heroes=rows('Characters'), recipes=rows('Recipes').map(custom), campaign=rows('Campaign')[0]
  const favourites=Array.isArray(campaign?.fields.favourites)?campaign.fields.favourites as string[]:[]
  const used=rows('Prep').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).flatMap(x=>Array.isArray(x.fields.foes)?x.fields.foes.map(v=>v?.id):[])
  const items=[...rows(kind).map(custom),...(await Promise.all(groups.map(category))).flat()]
  const craftRules=gear?(await category('rules')).filter(x=>/Brewing|Scribing|Crafting/.test(x.title)):[]
  const find=(id:string)=>[...items,...recipes].find(x=>x.id===id)!
  const val=(name:string)=>root.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value??''
  let section='',dirty=false,offset=0,query='',filters:Record<string,string>={}
  function reset(){
    ctx.dirty(dirty=false)
    root.oninput=root.onchange=root.onsubmit=null
  }
  function browse(){
    reset()
    const filter=(key:string,opts:string[])=>select(key,label(key),[['','All'],...opts.map(x=>[x,x])],filters[key])
    const values=(key:string)=>[...new Set(items.map(x=>String(x[key]??'')).filter(Boolean))].sort()
    const categoriesUI=tab==='Rules'?groups.map(k=>'<button data-lib="category" data-action="rules" data-id="'+k+'" data-key="'+k+'" class="'+(k===section?'active':'')+'">'+label(k)+'</button>').join(''):''
    root.innerHTML='<section class="panel stack"><div class="split"><h3>'+e(section?label(section):tab+' library')+'</h3><div class="actions">'+
      btn('new',monster?'New monster':gear?'New item':'New rule')+(gear?btn('category','Recipes','recipes')+btn('packs','Inventory'):'')+btn('clear','Show all')+'</div></div>'+
      (categoriesUI?'<div class="actions">'+categoriesUI+'</div>':'')+'<div class="form-grid">'+input('q','Search names & text',query,false,'id="filter" type="search"')+
      (section==='recipes'?'':filter('source',['SRD 5.2.1','Homebrew','Favourites',...(monster?['Recently used']:[])])+
      (monster?filter('cr',values('cr').sort((a,b)=>parseFloat(a)-parseFloat(b)))+filter('type',values('type'))+filter('size',values('size'))+filter('damage','Acid Bludgeoning Cold Fire Force Lightning Necrotic Piercing Poison Psychic Radiant Slashing Thunder'.split(' '))+filter('ability',['Spellcasting','Legendary Actions','Reactions','Multiattack','Bonus Actions']):gear?filter('group',values('group')):''))+
      '</div><div id="matches"></div><small>SRD 5.2.1 · Wizards of the Coast LLC · CC BY 4.0 · See Legal for attribution. Options beyond the SRD require manual entry.</small></section>'
    root.oninput=()=>{offset=0;update()}
    update()
  }
  function update(){
    query=val('q')
    filters=Object.fromEntries(['source','cr','type','size','group','ability','damage'].map(k=>[k,val(k)]))
    const {source,damage,ability}=filters
    const hits=(section==='recipes'?recipes:items).filter(x=>
      (!section||section==='recipes'||x.id.startsWith(section+'/')||x.group===section)&&match(x,query.trim().toLowerCase())&&
      (!source||(source==='Favourites'?favourites.includes(x.id):source==='Recently used'?used.includes(x.id):Boolean(x.custom)===(source==='Homebrew')))&&
      ['cr','type','size','group'].every(k=>!filters[k]||String(x[k])===filters[k])&&
      (!damage||x.body.toLowerCase().includes(damage.toLowerCase()+' damage'))&&(!ability||x.body.includes(ability)))
    if(source==='Recently used')hits.sort((a,b)=>used.indexOf(a.id)-used.indexOf(b.id))
    root.querySelector('#matches')!.innerHTML='<div class="split"><small aria-live="polite">'+(hits.length?(offset+1)+'–'+Math.min(offset+50,hits.length)+' of '+hits.length:'No matches. Try Show all or create a record.')+'</small><div class="actions">'+(offset?btn('prev','Previous'):'')+(hits.length>offset+50?btn('next','Next'):'')+'</div></div>'+
      hits.slice(offset,offset+50).map(x=>'<button class="row" data-lib="view" data-key="'+e(x.id)+'"><strong>'+e(x.title)+'</strong><small>'+e([favourites.includes(x.id)?'★':'',x.custom?'Homebrew':'',monster?'CR '+(x.cr??'—')+' · '+(x.type||'Creature'):section==='recipes'?(x.finished?'Delivered':(x.progress||0)+' / '+x.days+' days'):x.group].filter(Boolean).join(' · '))+'</small></button>').join('')
  }
  function edit(x?:Item,recipe=false,copy=false){
    reset()
    const original=x?.custom&&!copy&&(!recipe||recipes.includes(x))?row(x.id):undefined
    const defaultCraft=recipe&&!original&&x?.id.startsWith('equipment/')&&x.price>0
    const magic=x?.id.startsWith('magic-items/')&&x.rarity&&x.group!=='Scroll'?craftRules.find(r=>r.id.endsWith('crafting-magic-items'))?.body
      .split('\n').map(line=>line.split('|').map(cell=>cell.trim())).find(cells=>cells[1]===x.rarity):null
    const magicEstimate=magic?{days:parseInt(magic[2]),cost:100*parseInt(magic[3].replaceAll(',',''))}:null
    const fields:Item=recipe&&!original?{id:'',title:x!.title,body:'',group:'',item:x!.id,...(defaultCraft?craft(x!.price):magicEstimate??{days:1,cost:0}),progress:0}:x??{id:'',title:'',body:'',group:''}
    const keys=recipe?['materials','tools','cost','days','progress']:monster?monsterFields:gear?gearFields:[]
    root.innerHTML='<form class="panel stack"><div class="split"><h3>'+(recipe?'Crafting recipe':'Homebrew')+'</h3>'+btn('back','Back')+'</div>'+
      (recipe?'<p>'+(defaultCraft?'SRD nonmagical estimate · half the price in raw materials and one 8-hour day per 10 GP, rounded up. Confirm tool proficiency.':magicEstimate?'SRD base time and cost before adjustments. Halve both for consumables other than Spell Scrolls. Check proficiency, base items and prepared spells below.':'DM-defined costs and time. See the references below for special recipes.')+' Track materials manually. Delivery creates one item.</p>':'')+
      (recipe?craftRules.map(r=>'<details><summary>'+e(r.title)+'</summary><div class="writing">'+markdown(r.body)+'</div></details>').join(''):'')+
      '<div class="form-grid">'+input('title','Name',fields.title+(copy?' (copy)':''),false,'required maxlength="180"')+
      (tab==='Rules'?select('group','Category',groups.map(k=>[k,label(k)]),fields.group||section||'rules'):'')+
      keys.map(k=>input(k,label(k),Array.isArray(fields[k])?fields[k].join(', '):fields[k]??'',nums.includes(k)&&k!=='initiative',recipe&&nums.includes(k)?'required':k==='initiative'?'type="number"':'')).join('')+
      '<label class="wide">'+(monster?'Stat block & actions':'Description')+'<textarea name="body" rows="9">'+e(fields.body)+'</textarea></label></div><button class="primary">'+(recipe?'Save recipe':'Save homebrew')+'</button></form>'
    root.oninput=()=>ctx.dirty(dirty=true)
    root.onsubmit=ev=>{
      ev.preventDefault()
      const title=val('title').trim(),body=val('body')
      if(!title)return ctx.notify('Enter a name.')
      if(recipe&&(+val('days')<1||+val('progress')>+val('days')))return ctx.notify('Check total days and progress.')
      const data={...original?.fields,...Object.fromEntries(keys.map(k=>[k,nums.includes(k)&&val(k)!==''?Number(val(k)):val(k)])),
        ...(recipe?{item:fields.item}:tab==='Rules'?{group:val('group')}:{}),...(copy?{derivedFrom:x!.id}:{})}
      void save([original?revise(original,{title,body,fields:data}):entry(recipe?'Recipes':kind,title,body,data)]).catch(report)
    }
  }
  function view(x:Item){
    reset()
    const recipe=recipes.includes(x)
    const target=select('hero','Recipient',choices(heroes))
    const actions=recipe?(x.finished?'<p>Delivered to '+e(row(x.finished)?.title||'former party member')+'</p>':heroes.length?target+btn('finish','Complete & deliver',x.id):'Add a character before delivery.'):
      monster?select('prep','Encounter',[['','New encounter'],...choices(rows('Prep'))])+btn('add','Add to encounter',x.id):
      gear?btn('recipe','Create recipe',x.id)+(heroes.length?target+input('qty','Quantity',1,true)+input('amount','Price each (cp)',x.price??'',true)+btn('give','Give',x.id)+btn('buy','Buy',x.id):'Add a character to assign gear.'):''
    root.innerHTML='<section class="panel stack"><div class="split"><h3>'+e(x.title)+'</h3>'+btn('back','Back')+'</div><small>'+
      (recipe?'Campaign crafting':x.custom?'Homebrew':'SRD 5.2.1 · Wizards of the Coast LLC · CC BY 4.0')+'</small><div class="actions">'+
      (x.custom?btn('notes','Notes & history',x.id)+(!x.finished?btn('edit','Edit',x.id):''):'')+
      (!recipe?btn('copy','Duplicate as homebrew',x.id)+(campaign?btn('star',favourites.includes(x.id)?'Unfavourite':'Favourite',x.id):''):'')+
      '</div><div class="toolbar">'+actions+'</div><div class="actions">'+
      (recipe?['materials','tools','cost','days','progress']:monster?monsterFields:gear?gearFields:[]).filter(k=>x[k]!=null&&x[k]!=='').map(k=>'<div class="stat"><small>'+label(k)+'</small>'+e(Array.isArray(x[k])?x[k].join(' · '):x[k])+'</div>').join('')+
      '</div><div class="writing">'+markdown(x.body)+'</div></section>'
    root.querySelector('button')?.focus()
  }
  function inventory(id?:string){
    reset()
    const hero=heroes.find(h=>h.id===id)??heroes[0]
    root.innerHTML='<section class="panel stack"><div class="split"><h3>Party inventory</h3>'+btn('back','Back')+'</div>'+
      (hero?select('owner','Character',choices(heroes),hero.id)+'<div class="toolbar">'+input('funds','Purse (cp)',hero.fields.purse??0,true)+btn('fund','Set balance',hero.id)+'</div>'+
      ((hero.fields.pack??[]) as Stack[]).map(s=>'<div class="row"><strong>'+e(find(s.id)?.title??s.title)+' × '+e(s.qty)+'</strong><div class="actions">'+
      (heroes.length>1?btn('move','Transfer one',s.id):'')+btn('sell','Sell one',s.id)+'</div></div>').join('')+
      (heroes.length>1?select('other','Transfer to',choices(heroes.filter(x=>x!==hero))):'')+'<p>Open any item in Gear to buy or give it. Legacy equipment notes remain on the character sheet.</p>':'Create a character first.')+'</section>'
    root.onchange=ev=>{if((ev.target as HTMLSelectElement).name==='owner')inventory(val('owner'))}
  }
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  let busy=false
  async function save(changes:Row[]){
    if(busy)return
    busy=root.inert=true
    ctx.dirty(false)
    try{await ctx.save(changes)}catch(err){ctx.dirty(dirty);throw err}
    finally{busy=root.inert=false}
  }
  async function act(op:string,id:string){
    const x=find(id),hero=row(val('hero')),owner=row(val('owner'))
    switch(op){
      case 'back':if(!dirty||confirm('Discard edits?'))browse();break
      case 'clear':case 'category':filters={};query='';offset=0;section=id;browse();break
      case 'prev':case 'next':offset+=op==='prev'?-50:50;update();break
      case 'view':view(x);break
      case 'new':edit();break
      case 'edit':edit(x,recipes.includes(x));break
      case 'copy':edit(x,false,true);break
      case 'recipe':edit(x,true);break
      case 'packs':inventory();break
      case 'notes':ctx.open(id);break
      case 'star':return save([revise(campaign,{fields:{...campaign.fields,favourites:favourites.includes(id)?favourites.filter(k=>k!==id):[...favourites,id]}})])
      case 'add':{
        const p=row(val('prep'))
        const foes=[...(Array.isArray(p?.fields.foes)?p.fields.foes:[]),foe(x)]
        return save([p?revise(p,{fields:{...p.fields,foes}}):entry('Prep',x.title+' encounter','',{foes})])
      }
      case 'finish':{
        const item=find(x.item)
        if(!item||x.finished)throw Error('Missing output or already delivered.')
        if(+x.progress<+x.days&&!confirm('Mark all remaining work complete and deliver '+item.title+'?'))return
        return save([stock(hero,item,1,0),revise(row(id),{fields:{...row(id).fields,finished:hero.id,progress:x.days}})])
      }
      case 'fund':{
        const purse=+val('funds')
        if(!val('funds')||!Number.isSafeInteger(purse)||purse<0)throw Error('Enter whole copper pieces.')
        return save([revise(owner,{fields:{...owner.fields,purse}})])
      }
      case 'give':case 'buy':{
        const qty=+val('qty'),price=op==='buy'?+val('amount'):0
        if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(price)||price<0||op==='buy'&&!val('amount'))throw Error('Enter a quantity and valid price.')
        return save([stock(hero,x,qty,-price*qty)])
      }
      case 'sell':case 'move':{
        const item=x??(owner.fields.pack as Stack[]).find(s=>s.id===id)!
        if(op==='move')return save([stock(owner,item,-1,0),stock(row(val('other')),item,1,0)])
        const price=prompt('Sale price in copper pieces')
        if(price===null)return
        if(!/^\d+$/.test(price))throw Error('Enter whole copper pieces.')
        return save([stock(owner,item,-1,+price)])
      }
    }
  }
  root.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-lib]')
    if(button){ev.stopPropagation();void act(button.dataset.lib!,button.dataset.key??'').catch(report)}
  }
  if(focus.startsWith('new:')&&focus!=='new:Recipes')edit()
  else if(focus&&find(focus))view(find(focus))
  else browse()
}
