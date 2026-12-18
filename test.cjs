const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let html=fs.readFileSync(process.argv[2]||'index.html','utf8');
let src=[...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join(';\n');
const elements={},empty=()=>{},ctx=new Proxy({},{get:(obj,key)=>obj[key]||empty});
function element(name='div'){
return {tagName:name.toUpperCase(), style:{},parentElement:{after:empty},dataset:{},children:[],classList:{add:empty,remove:empty,toggle:empty,contains:()=>false},firstChild:{},value:'',options:[],append(...nodes){for(const x of nodes)if(x&&typeof x==='object'){x.parentNode=this;this.children.push(x);if(x.id)elements[x.id]=x}},appendChild(x){this.append(x)},prepend(...x){this.append(...x)},replaceChildren(...nodes){for(let x of this.children)if(x.id)delete elements[x.id];this.children=[];this.options=[];this.append(...nodes)},add(x){this.options.push(x)},showModal(){this.open=true},close(){this.open=false},before:empty,after:empty,remove:empty,getContext:()=>ctx,insertAdjacentHTML(pos,s){for(const m of s.matchAll(/ id="(\w+)"/g))elements[m[1]]=element()},querySelector:()=>element(),querySelectorAll:()=>[],addEventListener:empty,setAttribute:empty,getBoundingClientRect:()=>({width:200,height:200,left:0,top:0}),click(){this.onclick?.({target:this})},setPointerCapture:empty,focus:empty}
}
for(const m of html.matchAll(/<([a-z]+)[^>]*?\sid=["']?([\w-]+)/gi))elements[m[2]]=element(m[1]);
const document={head:element(),body:element('body'),documentElement:element('html'),getElementById:k=>elements[k]||null,querySelector:s=>elements[s.slice(1)]||element(),querySelectorAll:()=>[],createElement:element,addEventListener:empty};
const sandbox={crypto,Blob,URL,console,assert,document,window:null,location:{protocol:'https:',origin:'https://example.test'},navigator:{},Option:class{constructor(t,v){this.value=v;this.textContent=t}},localStorage:{getItem(k){return this[k]??null},setItem(k,v){this[k]=String(v)}},confirm:()=>true,scrollTo:empty,Image:class{},setInterval:empty,setTimeout:empty,addEventListener:empty,requestAnimationFrame:empty,matchMedia:()=>({matches:false})};sandbox.window=sandbox;
vm.runInNewContext(src+`
assert($('tabs').children.length>=10);
tab='Characters';draw();edit(-1);fields.STR.value='18';fields.Level.value='5';fields.Athletics.value='Proficient';calculate();assert(fields.Athletics.parentNode.firstChild.nodeValue.endsWith('+7'));$('titleBox').value='Keep';$('form').onsubmit({preventDefault(){}});assert(valid(JSON.parse(localStorage[key])));edit(0);assert.equal(fields.STR.value,'18');$('editor').close();
tab='Places';draw();tool.value='Pin';$('atlas').onclick({currentTarget:$('atlas'),clientX:50,clientY:100});$('titleBox').value='Pine';$('form').onsubmit({preventDefault(){}});assert.equal(data[0][2],'Pine');assert(data[0][3].includes('@pin 25 50'));assert(valid(JSON.parse(localStorage[key])));
if($('redo')){tool.value='Mountain'; cv.onpointerdown({button:0,clientX:30,clientY:120}); assert.equal(active.lines.length,1); $('undo').click();assert.equal(active.lines.length,0); $('redo').click();assert.equal(active.lines.length,1);console.log('PASS map draw, undo, redo')}
console.log('PASS tabs, level 5 skill modifier, save, reopen, map pin, storage');
;(async()=>{
let store=null,puts=0;
globalThis.fetch=async (url,opt)=>{if(opt.method==='PUT'){store=JSON.parse(opt.body);puts++;}return {ok:true,json:async()=>store}};
await sync(true);assert.equal(puts,1);assert.deepEqual(store.data,data);
store={data:[['Notes','Proposal','Shared','']],rev:'peer-2'};await sync();assert.equal(data[0][2],'Shared');
dirty=true;store={data:[['Notes','Proposal','Different','']],rev:'peer-3'};await sync();assert.equal(data[0][2],'Shared');assert.equal(puts,1);assert(conflict);console.log('PASS first upload, remote update and protected local conflict');
})()
`,sandbox);
