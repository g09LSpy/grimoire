const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let html=fs.readFileSync(process.argv[2]||'index.html','utf8');
let src=[...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join(';\n');
const elements={},empty=()=>{},ctx=new Proxy({measureText:s=>({width:String(s).length*12}),isPointInStroke:()=>false},{get:(obj,key)=>obj[key]||empty});
function element(name='div'){
 let classes=new Set,elem={tagName:name.toUpperCase(), style:{setProperty:empty},parentElement:{after:empty},dataset:{},children:[],classList:{add:t=>classes.add(t),remove:t=>classes.delete(t),toggle:(t,y=!classes.has(t))=>{if(y)classes.add(t);else classes.delete(t);return y},contains:t=>classes.has(t)},firstChild:{},value:'',options:[],append(...nodes){for(const x of nodes)if(x&&typeof x==='object'){x.parentNode=x.parentElement=this;this.children.push(x);if(x.id)elements[x.id]=x}},appendChild(x){this.append(x);return x},prepend(...x){this.append(...x)},replaceChildren(...nodes){for(let x of this.children)if(x.id)delete elements[x.id];this.children=[];this.options=[];this.append(...nodes)},add(x){this.options.push(x);if(this.options.length===1)this.value=x.value},showModal(){this.open=true},close(){this.open=false},before:empty,after:empty,remove:empty,getContext:()=>ctx,insertAdjacentHTML(pos,s){parseIds(s)},get id(){return this.myid},set id(v){this.myid=v;elements[v]=this},contains(x){return this===x||this.children.some(c=>c.contains?.(x))},reset:empty,selectedIndex:0,setCustomValidity(v){this.validityMessage=v},reportValidity:empty,querySelector(s){this.query??={};return this.query[s]??=elements[s.slice(1)]||element()},querySelectorAll:()=>[],addEventListener(k,f){(this.events??={})[k]=f},dispatchEvent(e){this.events?.[e.type]?.(e);this['on'+e.type]?.(e)},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},getBoundingClientRect:()=>({width:200,height:200,left:0,top:0}),click(){this.dispatchEvent({type:'click',target:this,stopPropagation:empty,preventDefault:empty})},setPointerCapture:empty,focus:empty,select:empty,scrollIntoView:empty,cloneNode(){return element(name)},get lastChild(){return this.children.at(-1)||element()},set innerHTML(s){this.markup=s;parseIds(s);if(this.id==='forgeValues'){this.replaceChildren();for(let i=0;i<6;i++){let e=element();e.append(element(),element(),element(),element());this.append(e)}}},get innerHTML(){return this.markup||''}};
 return elem;
}
function parseIds(s){
 for(let m of s.matchAll(/<([a-z]+)[^>]*?\sid=["']?([\w-]+)[^>]*>/gi)){
  let e=elements[m[2]]=element(m[1]);e.id=m[2];e.value=m[0].match(/\bvalue=["']?([\w-]+)/)?.[1]||'';e.checked=m[0].includes(' checked');e.hidden=m[0].includes(' hidden');
 }}
parseIds(html.split('<script>')[0]);
const document={head:element(),body:element('body'),documentElement:element('html'),getElementById:k=>elements[k]||null,querySelector:s=>elements[s.slice(1)]||element(),querySelectorAll:()=>[],createElement:element,createElementNS:(ns,t)=>element(t),createDocumentFragment:element,createTextNode:textContent=>({textContent}),addEventListener:empty};
const sandbox={MutationObserver:class{observe(){}},Path2D:class{},print:empty,queueMicrotask,alert:msg=>{throw Error(msg)},prompt:()=>null,structuredClone,Event,crypto,Blob,URL,console,assert,document,window:null,location:{protocol:'https:',origin:'https://example.test'},navigator:{},Option:class{constructor(t,v){this.value=v;this.textContent=t}},localStorage:{getItem(k){return this[k]??null},setItem(k,v){this[k]=String(v)}},confirm:()=>true,scrollTo:empty,Image:class{},setInterval:empty,setTimeout:empty,addEventListener:empty,requestAnimationFrame:empty,matchMedia:()=>({matches:false})};sandbox.window=sandbox;
vm.runInNewContext(src+`
assert($('tabs').children.length>=10);
tab='Characters';draw();edit(-1);fields['Max HP'].value='42';fields['Current HP'].value='30';fields.AC.value='14';fields.Speed.value='30';fields.STR.value='18';fields.Level.value='5';fields.Athletics.value='Proficient';calculate();assert(fields.Athletics.parentNode.firstChild.nodeValue.endsWith('+7'));$('titleBox').value='Keep';$('form').onsubmit({preventDefault(){}});assert(valid(JSON.parse(localStorage[key])));if(typeof renderRoster==='function'){
renderRoster();let card=$('list').children[0];assert.equal(card.className,'heroCard');assert.deepEqual(card.children[2].children.map(c=>c.children[1].textContent).join(','),'5,30 / 42,14,30');console.log('PASS roster level, HP, AC, speed')}
edit(0);assert.equal(fields.STR.value,'18');$('editor').close();
tab='Places';draw();tool.value='Pin';$('atlas').onclick({currentTarget:$('atlas'),clientX:50,clientY:100});$('titleBox').value='Pine';$('form').onsubmit({preventDefault(){}});assert.equal(data[0][2],'Pine');assert(data[0][3].includes('@pin 25 50'));assert(valid(JSON.parse(localStorage[key])));
if($('redo')){tool.value='Mountain'; cv.onpointerdown({button:0,clientX:30,clientY:120,pointerId:22});if(painting)cv.onlostpointercapture({pointerId:22}); assert.equal(active.lines.length,1); $('undo').click();assert.equal(active.lines.length,0); $('redo').click();assert.equal(active.lines.length,1);console.log('PASS map draw, undo, redo')}
if(typeof mapDialog!=='undefined'){
$('createMap').click();$('mapType').value='Dungeon';$('mapType').onchange();assert.equal(+$('mapCols').value,28);assert.equal(+$('mapRows').value,20);$('mapName').value='Deep vault';mapDialog.querySelector('form').onsubmit({preventDefault(){}});assert.equal(current,'Deep vault');assert.equal(active.parent,'World');assert.equal(tool.value,'Room');
if(typeof atlasStamps!=='undefined'){for(let name of stamps){assert.equal(typeof atlasStamps[name],'function');stamp(name,20,20,64)}console.log('PASS '+stamps.length+' stamp callbacks')}
function drag(mode){chooseMapTool(mode); cv.onpointerdown({button:0,clientX:40,clientY:40,pointerId:9});cv.onpointermove({clientX:120,clientY:140,pointerId:9});cv.onlostpointercapture({pointerId:9});assert(active.lines.some(l=>l[0]===mode))}
for(let k of ['Room','Corridor','Street','Land','Forest'])drag(k);$('upMap').click();assert.equal(current,'World');assert(valid(data));console.log('PASS dungeon preset, rooms, corridors, streets, land, forest, map parent')
}
console.log('PASS tabs, level 5 skill modifier, save, reopen, map pin, storage');
if($('createHero')){
  tab='Characters';draw();$('heroRace').value='Human';$('heroPast').value='Acolyte';$('createHero').click();$('heroName').value='River';
  let form=$('heroForge').querySelector('form'),next=()=>form.onsubmit({preventDefault(){}});
  next();assert.equal($('forgeTitle').textContent,'Ability scores');
  $('heroMethod').selectedIndex=1;$('heroMethod').onchange();
  for(let row of $('forgeValues').children){let x=row.children[1];x.value='15';x.oninput()}
  next();assert.equal($('forgeTitle').textContent,'Ability scores');assert($('forgeAlert').textContent);
  $('heroSuggested').click();next();assert.equal($('forgeTitle').textContent,'Review your hero');next();assert.equal($('titleBox').value,'River');
  assert.equal(+fields['Max HP'].value,12);assert.equal(+fields.STR.value,16);assert.equal(fields.Insight.value,'Proficient');assert.equal(fields['STR save'].value,'Proficient');
  $('form').onsubmit({preventDefault(){}});assert.equal(data[0][2],'River');
  console.log('PASS level 1 creation, point-buy guard, derived stats and save');
}
if(typeof workbench==='function'){
 tab='Gear';draw();edit(-1);$('titleBox').value='Rope';fields.Owner.value='River';fields.Weight.value='1.5';fields.Quantity.value='2';fields.Value.value='1';$('form').onsubmit({preventDefault(){}});
 assert($('desk').textContent.includes('3 lb'));edit(-1);$('titleBox').value='Stone';fields.Owner.value='Other';fields.Rarity.value='River';$('form').onsubmit({preventDefault(){}});facet='River';draw();assert.equal($('list').children.length,1);facet='Other';draw();assert.equal($('list').children.length,1);facet='';
 tab='Prep';draw();edit(-1);$('titleBox').value='Coins';fields['Filament g'].value='50';fields['Cost per kg'].value='24';$('form').onsubmit({preventDefault(){}});assert($('desk').textContent.includes('€1.2'));console.log('PASS inventory totals, owner filter, printing costs')
}
;(async()=>{
let store=null,puts=0;
globalThis.fetch=async (url,opt)=>{if(opt.method==='PUT'){store=JSON.parse(opt.body);puts++;}return {ok:true,json:async()=>store}};
await sync(true);assert.equal(puts,1);assert.deepEqual(store.data,data);
store={data:[['Notes','Proposal','Shared','']],rev:'peer-2'};await sync();assert.equal(data[0][2],'Shared');
dirty=true;store={data:[['Notes','Proposal','Different','']],rev:'peer-3'};await sync();assert.equal(data[0][2],'Shared');assert.equal(puts,1);assert(conflict);console.log('PASS first upload, remote update and protected local conflict');
})()
`,sandbox);
