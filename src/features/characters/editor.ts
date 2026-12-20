import {entry,revise,escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {abilities as A,classes,skills,cost,derive,roll} from './engine.ts'
import {catalog,origin,spellbook} from './catalog.ts'

type Host={save:(r:Row)=>Promise<void>,dirty:(flag:boolean)=>void,show:(r:Row)=>void,notify:(s:string)=>void,download:(b:Blob,n:string)=>void}
const portrait=(c:Hero)=>/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(c.portrait)?'<img width="112" alt="Character portrait" src="'+e(c.portrait)+'">':''
const standard=[15,14,13,12,10,8]
const blank=()=>({
  type:'PC',player:'',levels:['Fighter'],species:'Human',background:'Soldier',subclass:'',scores:standard.slice(),
  bonus:[2,1,0,0,0,0],armor:'Unarmored',shield:false,weapon:'Longsword',weaponAbility:'STR',casting:'INT',
  portrait:'',temporary:'',movement:'',hitDice:'',progress:'',attuned:'',defenses:'',goals:'',relationships:'',
  equipment:'',mastery:'',languages:'Common',conditions:'',resources:'',features:'',current:'',secrets:'',hooks:'',beats:'',
  proficient:[] as string[],expertise:[] as string[],feats:[] as string[],spells:[] as string[],history:[] as string[],
  overrides:{} as Record<string,number>,rolls:[0],brew:[] as any[],method:'Standard array'
})
type Hero=ReturnType<typeof blank>
const names=(rows:any[])=>rows.map(r=>r.title)
const pick=<T,>(a:T[])=>a[Math.floor(Math.random()*a.length)]
const plus=(n:number)=>n>=0?'+'+n:String(n)
const button=(key:string,label:string,cls='')=>`<button type="button" class="${cls}" data-hero="${e(key)}">${e(label)}</button>`
const options=(a:string[],v:string)=>[...new Set([...a,v])].map(x=>`<option value="${e(x)}" ${x===v?'selected':''}>${e(x||'Choose…')}</option>`).join('')
const select=(key:string,label:string,a:string[],v:string)=>`<label>${e(label)}<select data-h="${e(key)}">${options(a,v)}</select></label>`
const input=(key:string,label:string,v:unknown,type='text')=>`<label>${e(label)}<input data-h="${e(key)}" type="${type}" value="${e(v)}"></label>`
const area=(key:string,label:string,v:string)=>`<label class="hero-wide">${e(label)}<textarea data-h="${key}">${e(v)}</textarea></label>`
const check=(key:string,label:string,b:boolean)=>`<label><input type="checkbox" data-h="${e(key)}" ${b?'checked':''}> ${e(label)}</label>`
const stats=(o:Record<string,unknown>)=>'<div class="hero-stats">'+Object.entries(o).map(([k,v])=>'<div><small>'+e(k)+'</small><strong>'+e(v)+'</strong></div>').join('')+'</div>'
const summary=(c:Hero)=>[c.species,...[...new Set(c.levels)].map(k=>k+' '+c.levels.filter(x=>x===k).length),c.subclass].filter(Boolean).join(' · ')
const strip=(c:Hero,d=derive(c))=>stats({Level:d.level,HP:(c.current||d.hp)+' / '+d.hp,AC:d.ac,Initiative:plus(d.initiative),Proficiency:plus(d.pb),Perception:d.passive,Attack:plus(d.attack),'Spell DC':d.dc})
function read(raw:any):Hero{
  const c:any=blank()
  if(!raw||typeof raw!=='object')throw Error('Missing character data.')
  for(const key of Object.keys(c)){
    const v=raw[key]
    if(v===undefined)continue
    if(Array.isArray(c[key])){
      if(!Array.isArray(v)||v.length>2000)throw Error('Invalid '+key)
      if(key==='brew'){
        c.brew=v.map(r=>{
          if(!r||!groups.includes(r.group)||typeof r.title!=='string'||typeof r.body!=='string')throw Error('Invalid homebrew.')
          return {group:r.group,title:r.title,body:r.body,parent:String(r.parent||'')}
        })
      }else if(['scores','bonus','rolls'].includes(key)){
        if(v.some(n=>!Number.isInteger(n)||Math.abs(n)>1000))throw Error('Invalid scores.')
        c[key]=v.slice()
      }else{
        if(v.some(n=>typeof n!=='string'))throw Error('Invalid '+key)
        c[key]=v.slice()
      }
    }else if(key==='overrides'){
      c.overrides=Object.fromEntries(Object.entries(v).filter(([k,n])=>Number.isFinite(n)&&!Object.hasOwn(Object.prototype,k)))
    }else if(typeof v===typeof c[key])c[key]=v
  }
  if(c.scores.length!==6||c.bonus.length!==6||!c.levels.length||c.levels.length>20||c.levels.some((k:string)=>Object.hasOwn(Object.prototype,k)))throw Error('Invalid scores or levels.')
  return c
}
const groups=['classes','subclasses','species','backgrounds','feats','spells','features']
export function mount(root:HTMLElement,rows:Row[],host:Host){
  root.className='heroes stack'
  let c=blank(),title='',body='',existing:Row|undefined,data:Awaited<ReturnType<typeof catalog>>,mode='',tab=0,dirty=false,saving=false
  let formula='4d6dl1',low=0,high=0,nextClass='',hpMode='Average',brewGroup='classes'
  const locks=new Set<string>()
  const steps=['Identity','Ancestry','Abilities','Equipment','Training','Spells','Levels','Homebrew','Journal','Sheet']
  const change=()=>{dirty=true;host.dirty(true)}
  const byId=(id:string)=>rows.find(r=>r.id===id)
  const list=(group:string)=>[...((data as any)[group]||[]),...c.brew.filter(r=>r.group===group)]
  const lore=(group:string,name:string)=>{
    const r=list(group).find(x=>x.title===name)
    return r?'<details><summary>'+e(name)+' · Reference</summary><div class="writing">'+e(r.body)+'</div></details>':''
  }
  function party(){
    existing=undefined;mode='';dirty=false;host.dirty(false)
    const roster=rows.filter(r=>r.kind==='Characters'||(r.kind==='NPCs'&&r.fields.hero))
    root.innerHTML=`<section class="hero-banner"><h2>Company ledger</h2><p>Keep adventurers, allies and ready-made characters together.</p>
      <div class="actions">${button('guided','Guided creation','primary')}${button('quick','Quick roll')}${button('advanced','Advanced')}${button('import','Import JSON')}
      <input hidden type="file" id="hero-file" accept=".json,application/json"></div></section>
      <div class="hero-grid">${roster.map(r=>{
        let details='<p>Journal entry · build a sheet to add statistics.</p>'
        try{
          const h=read(r.fields.hero),d=derive(h)
          details=portrait(h)+'<p>'+e(h.type+' · '+summary(h))+'</p>'+strip(h,d)+resources(h,d)
        }catch{}
        return '<article class="hero-card"><h3>'+e(r.title)+'</h3>'+details+'<div class="actions">'+button('open:'+r.id,r.fields.hero?'View sheet':'Build sheet','primary')+button('edit:'+r.id,'Edit character')+button('notes:'+r.id,'Notes & history')+'</div></article>'
      }).join('')}</div>`
    root.querySelector<HTMLInputElement>('#hero-file')!.onchange=async ev=>{
      try{
        const file=(ev.target as HTMLInputElement).files?.[0]
        if(!file)return
        if(file.size>2e6)throw Error('Use a character JSON under 2 MB.')
        const record=JSON.parse(await file.text())
        if(record.format!=='grimoire-hero-1'||typeof record.title!=='string')throw Error('Choose a Grimoire character JSON.')
        await start('advanced',undefined,{...record,hero:read(record.hero)})
      }catch(err){host.notify(String(err))}
    }
  }
  function inventory(){
    const pack=existing?.fields.pack
    if(!Array.isArray(pack)&&existing?.fields.purse===undefined)return ''
    return '<h3>Gear ledger · '+e(existing?.fields.purse??0)+' cp</h3><p>'+
      e(Array.isArray(pack)?pack.map(x=>(byId(x?.id)?.title||x?.title)+' × '+x?.qty).join(' · '):'')+'</p>'
  }
  function resources(h:Hero,d:ReturnType<typeof derive>){
    const slots=d.slots.map((n,i)=>n?'L'+(i+1)+' × '+n:'').filter(Boolean)
    return '<p>Saves · '+e(A.map(a=>a+' '+plus(d.saves[a])).join('  '))+'</p>'+
      [h.temporary&&'Temporary HP '+h.temporary,h.movement&&'Movement '+h.movement,h.hitDice&&'Hit Dice '+h.hitDice,
       h.defenses,h.progress,h.attuned&&'Attuned · '+h.attuned,h.goals,h.relationships,
       Object.keys(h.overrides).length?'Manual overrides · '+Object.keys(h.overrides).join(', '):'',h.languages,slots.join(' · '),d.pact&&'Pact '+d.pact,h.resources,h.conditions].filter(Boolean).map(x=>'<p>'+e(x)+'</p>').join('')
  }
  function applyOrigin(previous=""){
    const o=origin(c.background)
    c.bonus=A.map(a=>o.abilities[0]===a?2:o.abilities[1]===a?1:0)
    const old=origin(previous)
    c.proficient=[...new Set([...c.proficient.filter(k=>!old.skills.includes(k)),...o.skills])]
    c.feats=[...new Set([...c.feats.filter(k=>k!==old.feat),...(o.feat?[o.feat]:[])])]
  }
  function chooseClass(k:string){
    c.levels[0]=k;nextClass=k;c.subclass=''
    const primary=Object.hasOwn(classes,k)?classes[k].primary:'STR'
    c.casting=['INT','WIS','CHA'].includes(primary)?primary:['Paladin','Warlock','Bard','Sorcerer'].includes(k)?'CHA':['Ranger','Druid','Cleric'].includes(k)?'WIS':'INT'
    c.weaponAbility=primary==='DEX'?'DEX':'STR'
    if(c.method==='Standard array'){
      const order=[...new Set([primary,'CON','DEX',...A])].filter(a=>A.includes(a))
      c.scores=A.map(a=>standard[order.indexOf(a)])
    }
  }
  function randomize(){
    if(!locks.has('Name'))title=pick(['Eira','Tarn','Dara','Orrin','Yara','Bram','Vesper','Iven'])+' '+pick(['Reed','Blackthorn','of the Vale','Ashfall','Grey','Foxglove'])
    const old=c.scores.slice()
    if(!locks.has('Class'))chooseClass(pick(names(data.classes)))
    if(!locks.has('Species'))c.species=pick(names(data.species))
    if(!locks.has('Background')){const prev=c.background;c.background=pick(names(data.backgrounds));applyOrigin(prev)}
    if(!locks.has('Equipment')){
      c.weapon=c.weaponAbility==='DEX'?'Shortbow':['Wizard','Sorcerer','Druid','Monk'].includes(c.levels[0])?'Quarterstaff':'Spear'
      c.armor=['Fighter','Paladin'].includes(c.levels[0])?'Chain Mail':['Rogue','Bard','Ranger','Warlock'].includes(c.levels[0])?'Leather Armor':'Unarmored'
      c.equipment=origin(c.background).equipment.split(/\(B\)/)[0]
    }
    if(locks.has('Scores'))c.scores=old
    else generate()
    change()
  }
  function generate(){
    const result=roll(formula,low,high||Infinity)
    c.scores=result.scores;c.history=[...c.history,...result.history].slice(-150);c.method='Rolled'
  }
  async function start(which:string,r?:Row,imported?:any){
    root.inert=true
    try{
      data=await catalog()
      // Campaign options are local additions. Never shadow an official option.
      for(const row of rows){
        const group=row.fields.group
        if(row.kind!=='Homebrew'||typeof group!=='string'||!['species','feats','spells','classes','backgrounds'].includes(group))continue
        const options=(data as any)[group]
        if(!Object.hasOwn(Object.prototype,row.title)&&!options.some((x:any)=>x.title===row.title)){
          options.push({id:row.id,title:row.title,body:'Homebrew · '+row.body})
        }
      }
      if(!root.isConnected)return
      existing=r;title=r?.title||imported?.title||'';body=r?.body||String(imported?.body||'')
      c=imported?.hero||(r?.fields.hero?read(r.fields.hero):blank())
      if(!r?.fields.hero&&!imported){
        if(r?.kind==='NPCs')c.type='NPC'
        c.player=String(r?.fields.Player||'')
        c.species=String(r?.fields.Species||'Human')
        c.background=String(r?.fields.Background||'Soldier')
        applyOrigin()
        const f=r?.fields||{}
        const levels=String(f['Class and levels']||'Fighter').split(/[,/;]+/).flatMap(part=>{
          const match=part.trim().match(/^(.+?)\s+(\d{1,2})$/)
          return match?Array(Math.min(20,+match[2])).fill(match[1]):[part.trim()]
        }).filter(Boolean).slice(0,20)
        chooseClass(levels[0]||'Fighter')
        c.levels.push(...levels.slice(1));c.rolls=c.levels.map(()=>0)
        c.mastery=String(f['Weapon mastery']??'')
        c.current=String(f['Current HP']??'')
        if(String(f.AC??'').trim()&&Number.isFinite(Number(f.AC)))c.overrides.ac=Number(f.AC)
        if(String(f['Max HP']??'').trim()&&Number.isFinite(Number(f['Max HP'])))c.overrides.hp=Number(f['Max HP'])
      }
      locks.clear();mode=which;tab=which==='open'&&r?.fields.hero?9:0;nextClass=c.levels.at(-1)!
      formula='4d6dl1';low=high=0
      if(which==='quick')randomize()
      if(imported)change()
      draw()
    }finally{root.inert=false}
  }
  function warnings(){
    const out:string[]=[],o=origin(c.background),points=cost(c.scores)
    if(!title.trim())out.push('Enter a name before saving.')
    if(c.method==='Point buy'&&points!==27)out.push(points>27?'Point buy exceeds 27 or a score is outside 8–15.':'Unspent points remain.')
    if(c.method==='Standard array'&&[...c.scores].sort((a,b)=>b-a).join()!==standard.join())out.push('Standard array requires 15, 14, 13, 12, 10 and 8.')
    if(c.bonus.reduce((a,b)=>a+b,0)!==3||c.bonus.some((n,i)=>n<0||n>2||n&&!o.abilities.includes(A[i])))out.push('Check background increases. Use +2 and +1 or three +1s from the listed abilities.')
    if(c.scores.some((n,i)=>n+c.bonus[i]>20||n+c.bonus[i]<1))out.push('Check scores outside 1–20.')
    if(c.expertise.some(s=>!c.proficient.includes(s)))out.push('Expertise selected without proficiency.')
    if(c.levels.some(k=>!Object.hasOwn(classes,k)))out.push('Custom classes use d8 and manual overrides.')
    if(c.levels.some(k=>c.levels.filter(v=>v===k).length>=3)&&!c.subclass)out.push('Choose a subclass for level 3.')
    if(c.subclass&&!list('subclasses').some(r=>r.title===c.subclass&&c.levels.filter(k=>k===r.parent).length>=3))out.push('Check subclass against class levels.')
    if(c.current!==''&&(+c.current>derive(c).hp||+c.current<0))out.push('Current HP is outside the normal range.')
    return out.map(s=>'<p class="hero-note">'+e(s)+'</p>').join('')
  }
  function section(){
    const d=derive(c),o=origin(c.background)
    const field=(k:keyof Hero,label:string)=>input(k,label,c[k])
    const choice=(k:keyof Hero,label:string,group:string)=>select(k,label,names(list(group)),String(c[k]))
    const checks=(key:'proficient'|'expertise'|'feats',values:string[])=>'<div class="hero-checks">'+[...new Set([...values,...c[key]])].map(k=>check(key+':'+k,k,c[key].includes(k))).join('')+'</div>'
    switch(tab){
      case 0:return (mode==='quick'?'<h3>Keep these choices</h3><div class="hero-checks">'+['Name','Class','Species','Background','Scores','Equipment'].map(k=>check('lock:'+k,k,locks.has(k))).join('')+'</div>'+button('reroll','Reroll unlocked')+'<p>'+e(summary(c)+' · '+c.background+' · '+c.weapon)+'</p>'+stats(Object.fromEntries(A.map((a,i)=>[a,c.scores[i]+c.bonus[i]]))):'')+
        '<div class="hero-form">'+input('name','Character name',title)+select('type','Role',['PC','NPC','Pre-gen'],c.type)+field('player','Player')+
        portrait(c)+'<label>Portrait · JPEG or PNG<input type="file" id="hero-portrait" accept="image/png,image/jpeg"></label>'+(c.portrait?button('clearportrait','Remove portrait'):'')+
        (!existing&&!c.levels.slice(1).some(l=>l!==c.levels[0])?select('startLevel','Starting level',Array.from({length:20},(_,i)=>String(i+1)),String(c.levels.length)):'')+
        select('class','Starting class',names(list('classes')),c.levels[0])+select('subclass','Subclass',['',...names(list('subclasses').filter(r=>c.levels.includes(r.parent)))],c.subclass)+'</div>'+lore('classes',c.levels[0])+lore('subclasses',c.subclass)
      case 1:return '<div class="hero-form">'+choice('species','Species','species')+choice('background','Background','backgrounds')+field('languages','Languages')+'</div><p>Changing background replaces its granted skills, feat and increases.</p>'+
        '<p>'+e([o.feat,...o.skills].join(' · '))+'</p>'+lore('species',c.species)+lore('backgrounds',c.background)
      case 2:return '<div class="hero-form">'+select('method','Score method',['Standard array','Point buy','Rolled','Manual'],c.method)+'</div>'+
        (c.method==='Rolled'?'<div class="actions">'+['4d6dl1','3d6','2d6+6'].map(f=>button('dice:'+f,f)).join('')+'</div><div class="hero-form">'+input('formula','Dice formula',formula)+input('low','Minimum total',low,'number')+input('high','Maximum · 0 for no limit',high,'number')+'</div>'+button('roll','Roll six scores','primary'):'')+
        '<p>Background · '+e(o.abilities.join(', '))+' · Move a score right to swap it with its neighbour.</p><div class="hero-abilities">'+A.map((a,i)=>'<div>'+input('score:'+i,a,c.scores[i],'number')+input('bonus:'+i,'Bonus',c.bonus[i],'number')+button('swap:'+i,'Move '+a+' →')+'</div>').join('')+'</div><div id="totals"></div>'+
        '<details><summary>Roll history</summary>'+c.history.map(t=>'<p>'+e(t)+'</p>').join('')+'</details>'
      case 3:{
        const weapons=data.equipment.filter(r=>r.group?.includes('Weapons'))
        const armor=data.equipment.filter(r=>/Armor/i.test(r.group||'')&&r.title!=='Shield')
        return '<div class="hero-form">'+select('armor','Armor',['Unarmored',...names(armor)],c.armor)+check('shield','Shield',c.shield)+select('weapon','Weapon',names(weapons),c.weapon)+select('weaponAbility','Attack ability',A,c.weaponAbility)+field('mastery','Weapon mastery')+field('attuned','Attuned items')+area('equipment','Inventory & currency notes',c.equipment)+'</div>'+inventory()+lore('equipment',c.weapon)+lore('equipment',c.armor)+'<p>'+e(o.equipment)+'</p>'+button('kit','Append background options')+lore('classes',c.levels[0])
      }
      case 4:return '<h3>Proficiencies</h3>'+checks('proficient',Object.keys(skills))+'<details><summary>Expertise</summary>'+checks('expertise',Object.keys(skills))+'</details><h3>Feats</h3>'+checks('feats',names(list('feats')))+c.feats.map(k=>lore('feats',k)).join('')+area('features','Features and class choices',c.features)
      case 5:return select('casting','Casting ability',A,c.casting)+'<div id="spellbook"></div>'
      case 6:return '<h3>Advancement · '+e(summary(c))+'</h3><ol>'+c.levels.map((k,i)=>'<li>'+e(k)+' · '+(i===0?'Maximum':c.rolls[i]?'Rolled '+e(c.rolls[i]):'Average')+'</li>').join('')+'</ol>'+
        (d.level<20?'<div class="hero-form">'+select('next','Next class',names(list('classes')),nextClass)+select('hpMode','Hit points',['Average','Roll'],hpMode)+'</div>'+button('level','Advance to level '+(d.level+1),'primary'):'<p>Level 20 reached.</p>')+
        (d.level>1?button('undo','Remove last level'):'')+'<p>Review class choices, prerequisites, feats, ability increases and spells after each level. Add later increases to base scores.</p>'+lore('classes',nextClass)
      case 7:return '<h3>Custom rules for this character</h3><div class="hero-form">'+select('group','Rule type',groups,brewGroup)+input('brewName','Title','')+(brewGroup==='subclasses'?select('parent','Class',names(list('classes')),c.levels[0]):'')+area('brewBody','Rules and effects','')+'</div>'+button('addbrew','Add rule')+
        c.brew.map((r,i)=>'<details><summary>'+e(r.title+' · '+r.group)+'</summary>'+area('rule:'+i,'Description',r.body)+button('remove:'+i,'Remove rule')+'</details>').join('')+
        '<h3>Manual adjustments</h3><p>Enter the final value. Leave blank for automatic calculation. Custom effects require manual adjustments.</p><div class="hero-form">'+['hp','ac','pb','initiative','passive','attack','dc',...A.map(a=>'save:'+a),...Object.keys(skills).map(k=>'skill:'+k),...d.slots.map((_,i)=>'slot:'+(i+1))].map(k=>input('override:'+k,k,c.overrides[k]??'','number')).join('')+'</div>'
      case 8:return '<div class="hero-form">'+input('current','Current HP · blank for full',c.current,'number')+input('temporary','Temporary HP',c.temporary,'number')+field('movement','Movement & speeds')+field('hitDice','Remaining Hit Dice')+field('progress','XP or milestones')+field('defenses','Resistances & immunities')+field('goals','Personality & goals')+field('relationships','Relationships')+field('conditions','Conditions')+field('resources','Resources & expended slots')+area('body','Backstory and links',body)+area('secrets','DM secrets',c.secrets)+area('hooks','Hooks and threads',c.hooks)+area('beats','Arc beats',c.beats)+'</div>'
      default:return '<div class="actions">'+button('print','Print / PDF')+button('export','Export private JSON')+'</div><section class="hero-sheet">'+portrait(c)+'<h2>'+e(title||'Unnamed adventurer')+'</h2><p>'+e([summary(c),c.background,c.player].filter(Boolean).join(' · '))+'</p>'+strip(c,d)+stats(Object.fromEntries(A.map((a,i)=>[a,(c.scores[i]+c.bonus[i])+' ('+plus(d.mods[a])+')'])))+resources(c,d)+
        '<h3>Skills</h3>'+stats(Object.fromEntries(Object.entries(d.skills).map(([k,v])=>[k,plus(v as number)])))+
        inventory()+'<h3>Equipment</h3><p>'+e([c.armor,c.shield?'Shield':'',c.weapon,c.mastery,c.equipment].filter(Boolean).join(' · '))+'</p>'+lore('equipment',c.weapon)+
        '<h3>Features</h3><p>'+e([...c.feats,c.features,...c.brew.filter(r=>r.group==='features').map(r=>r.title+' — '+r.body)].filter(Boolean).join(' · '))+'</p><h3>Spells</h3><p>'+e(c.spells.join(', ')||'None')+'</p></section>'
    }
  }
  function refresh(){
    root.querySelector('#numbers')!.innerHTML=strip(c)
    root.querySelector('#warnings')!.innerHTML=warnings()
    const totals=root.querySelector('#totals')
    if(totals)totals.innerHTML=stats(Object.fromEntries(A.map((a,i)=>[a,c.scores[i]+c.bonus[i]+' ('+plus(derive(c).mods[a])+')'])))+'<p>Total '+c.scores.reduce((a,b)=>a+b,0)+(c.method==='Point buy'?' · '+cost(c.scores)+' / 27 points':'')+'</p>'
  }
  function draw(){
    root.innerHTML='<section class="hero-banner"><h2>'+e(title||'New character')+'</h2><div class="actions">'+button('back',dirty?'Discard changes':'Company ledger')+button('save','Save character','primary')+'</div><div id="numbers"></div></section>'+
      '<div class="hero-tabs">'+steps.map((s,i)=>button('tab:'+i,s,i===tab?'active':'')).join('')+'</div><section class="panel stack"><h3>'+e(steps[tab])+'</h3>'+section()+'<div role="status" id="warnings"></div><div class="actions">'+(tab?button('tab:'+(tab-1),'Previous'):'')+(tab<9?button('tab:'+(tab+1),'Next · '+steps[tab+1],'primary'):button('save','Save character','primary'))+'</div></section>'
    refresh()
    const upload=root.querySelector<HTMLInputElement>('#hero-portrait')
    if(upload)upload.onchange=async()=>{
      const file=upload.files?.[0]
      if(!file)return
      if(file.size>5e6||!['image/png','image/jpeg'].includes(file.type))return host.notify('Use a PNG or JPEG up to 5 MB.')
      root.inert=true
      try{
        const bitmap=await createImageBitmap(file)
        const canvas=document.createElement('canvas'),scale=Math.min(1,192/Math.max(bitmap.width,bitmap.height))
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height)
        bitmap.close()
        if(!root.isConnected)return
        c.portrait=canvas.toDataURL('image/jpeg',.84)
        change();draw()
      }catch{host.notify('Could not decode this portrait.')}finally{root.inert=false}
    }
    if(tab===5)spellbook(root.querySelector('#spellbook')!,{...data,spells:list('spells')},c.spells,change)
  }
  root.oninput=ev=>{
    const el=ev.target as HTMLInputElement,key=el.dataset.h
    if(!key||saving)return
    const [k,...rest]=key.split(':'),arg=rest.join(':'),v=el.value,n=Math.max(-1000,Math.min(1000,Math.trunc(+v||0)))
    if(k==='lock'){if(el.checked)locks.add(arg);else locks.delete(arg);return}
    if(k==='formula'){formula=v;return}
    if(k==='low'){low=n;return}
    if(k==='high'){high=n;return}
    if(k==='next'){nextClass=v;draw();return}
    if(k==='hpMode'){hpMode=v;return}
    if(k==='group'){brewGroup=v;draw();return}
    if(['brewName','brewBody','parent'].includes(k))return
    change()
    switch(k){
      case 'name':title=v;root.querySelector('h2')!.textContent=v||'New character';break
      case 'body':body=v;break
      case 'score':c.scores[+arg]=n;break
      case 'bonus':c.bonus[+arg]=n;break
      case 'rule':c.brew[+arg].body=v;break
      case 'override':if(v==='')delete c.overrides[arg];else c.overrides[arg]=n;break
      case 'startLevel':if(n>=1&&n<=20){
        c.levels=Array(n).fill(c.levels[0]);c.rolls=c.levels.map((_,i)=>c.rolls[i]||0)
      }break
      case 'class':chooseClass(v);break
      case 'background':{const prev=c.background;c.background=v;applyOrigin(prev);break}
      case 'method':
        c.method=v
        if(v==='Standard array'){c.scores=standard.slice()}
        if(v==='Point buy')c.scores=A.map(()=>8)
        break
      case 'shield':c.shield=el.checked;break
      case 'feats':case 'proficient':case 'expertise':
        c[k]=el.checked?[...c[k],arg]:c[k].filter(x=>x!==arg);break
      default:if(Object.hasOwn(c,k))(c as any)[k]=v
    }
    if(['class','background','species','method','subclass','weapon','armor','feats'].includes(k))draw()
    else refresh()
  }
  async function act(key:string){
    const [op,arg]=key.split(':')
    if(saving)return
    switch(op){
      case 'clearportrait':c.portrait='';break
      case 'guided':case 'quick':case 'advanced':return start(op)
      case 'open':case 'edit':return start(op,byId(arg))
      case 'notes':return host.show(byId(arg)!)
      case 'import':return root.querySelector<HTMLInputElement>('#hero-file')!.click()
      case 'back':if(!dirty||confirm('Discard unsaved character changes?'))party();return
      case 'tab':tab=+arg;draw();root.scrollIntoView({block:'start'});return
      case 'print':window.print();return
      case 'export':return host.download(new Blob([JSON.stringify({format:'grimoire-hero-1',title,body,hero:c},null,2)],{type:'application/json'}),'Grimoire-character.json')
      case 'reroll':randomize();break
      case 'dice':formula=arg;draw();return
      case 'roll':generate();break
      case 'swap':{
        const i=+arg,j=(i+1)%6
        ;[c.scores[i],c.scores[j]]=[c.scores[j],c.scores[i]]
        break
      }
      case 'kit':c.equipment=[c.equipment,origin(c.background).equipment].filter(Boolean).join('\n');break
      case 'level':{
        if(c.levels.length>=20)return
        const die=Object.hasOwn(classes,nextClass)?classes[nextClass].die:8
        c.levels.push(nextClass);c.rolls.push(hpMode==='Roll'?1+Math.floor(Math.random()*die):0);break
      }
      case 'undo':if(c.levels.length>1){c.levels.pop();c.rolls.pop()}break
      case 'addbrew':{
        const value=(k:string)=>root.querySelector<HTMLInputElement>('[data-h="'+k+'"]')?.value.trim()||''
        const name=value('brewName')
        if(!name||Object.hasOwn(Object.prototype,name)||names(list(brewGroup)).some(s=>s.toLowerCase()===name.toLowerCase()))throw Error('Use a unique rule name.')
        c.brew.push({title:name,body:value('brewBody'),group:brewGroup,parent:value('parent')});break
      }
      case 'remove':c.brew.splice(+arg,1);break
      case 'save':{
        if(!title.trim()){tab=0;draw();throw Error('Enter a character name.')}
        if(c.method==='Point buy'&&cost(c.scores)>27){tab=2;draw();throw Error('Use 27 points or less, or choose Manual.')}
        const d=derive(c),kind=c.type==='NPC'?'NPCs':'Characters'
        if(existing&&!existing.fields.hero&&!confirm('Convert this entry to a character sheet? Original fields will be kept in the vault. Check the level, ability scores and HP before continuing.'))return
        const refs=[...c.spells,...c.feats,...c.levels,c.background,c.species,c.weapon,c.armor]
        const references=Object.values(data).flat().filter(x=>refs.includes(x.title)&&'id' in x&&x.id).map(x=>({kind:'Reference',id:(x as any).id}))
        const fields={...existing?.fields,references,...(existing&&!existing.fields.hero?{originalCharacter:existing.fields}:{}),hero:read(c),Player:c.player,Species:c.species,Background:c.background,
          'Class and levels':c.levels.join(', '),AC:d.ac,'Current HP':c.current||d.hp,'Max HP':d.hp,'Weapon mastery':c.mastery}
        const row=existing?revise(existing,{title:title.trim(),body,fields,kind}):entry(kind,title.trim(),body,fields)
        saving=true;root.inert=true
        try{await host.save(row)}finally{saving=false;root.inert=false}
        return
      }
      default:return
    }
    change();draw()
  }
  root.onclick=ev=>{
    const key=(ev.target as Element).closest<HTMLElement>('[data-hero]')?.dataset.hero
    if(key)act(key).catch(err=>host.notify(err instanceof Error?err.message:String(err)))
  }
  party()
}
