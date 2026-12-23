// First step of reading a pasted stat block: odd characters, HTML and several kinds of Markdown become one simple form.
// Afterwards `_x_` is italic, `**x**` bold, `_**x**_` both, and headings start with `#`.

const entities:Record<string,string>={nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",minus:'-',ndash:'-',mdash:'—',
  rsquo:"'",lsquo:"'",ldquo:'"',rdquo:'"',bull:'•',shy:'\u00AD',frac12:'½',frac14:'¼',hellip:'…',times:'×',thinsp:' ',ensp:' ',emsp:' '}
const point=(n:number)=>n>31&&n<0x110000&&!(n>0xD7FF&&n<0xE000)?String.fromCodePoint(n):' '
function html(s:string){
  if(!/[<&]/.test(s))return s
  return s.replace(/<(?:br|hr)\b[^<>]{0,200}>|<\/(?:p|div|tr|li|ul|ol|table|section|h\d|dd|dt)\s*>/gi,'\n')
    .replace(/<h[1-6]\b[^<>]{0,300}>/gi,'\n#### ').replace(/<li\b[^<>]{0,300}>/gi,'\n• ')
    .replace(/<\/?(?:b|strong)(?: [^<>]{0,300})?>/gi,'**').replace(/<\/?(?:i|em)(?: [^<>]{0,300})?>/gi,'*')
    .replace(/<\/?(?:p|div|span|a|tr|td|th|ul|ol|table|tbody|thead|section|article|font|u|small|sup|sub|dl|dt|dd|center|img)(?:[ /][^<>]{0,400})?>/gi,' ')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z\d]{2,8}));/gi,(all,ten,hex,name)=>
      ten?point(Number(ten)):hex?point(parseInt(hex,16)):entities[name.toLowerCase()]??all)
}
const characters=(s:string)=>s.replace(/\r\n?|[\f\v\u0085\u2028\u2029]/g,'\n').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'')
  .replace(/[\t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g,' ').replace(/[\u0000-\u0009\u000E-\u001F\u007F]/g,'')
  .replace(/[\uFB00-\uFB06]/g,c=>c.normalize('NFKC'))
  .replace(/[\u2010-\u2013\u2212\uFE63\uFF0D]/g,'-').replace(/[\u2014\u2015]/g,'—')
  .replace(/[\u2018\u2019\u201A\u2032\u02BC]/g,"'").replace(/[\u201C\u201D\u201E\u2033]/g,'"')

const joinedBefore=/^(?:self|half|well|ill|one|two|three|four|five|six|seven|eight|nine|ten|non|semi|long|short|many)$/i
const joinedAfter=/^(?:foot|feet|like|made|based|looking|sized|long|wide|high|radius|inch|mile|level|humanoid)/
/** Puts a word that was broken over two lines back together, on the first of the two. */
function unbreak(s:string){
  const known=new Set(s.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g))
  return s.replace(/\u00AD[ ]*\n[ ]*(\S*)[ ]?\n?/g,(_,next)=>next+'\n').replace(/\u00AD/g,'')
    .replace(/(?<![\p{L}\d])([\p{L}\d]{1,40})-\n[ ]*([\p{L}\d]{1,40})(\S{0,40})[ ]?\n?/gu,(_,a:string,b:string,rest:string)=>{
      const whole=(a+b).toLowerCase(),hyphen=(a+'-'+b).toLowerCase()
      const keep=/\d$/.test(a)||/^[\p{Lu}\d]/u.test(b)||!known.has(whole)&&(known.has(hyphen)||joinedBefore.test(a)||joinedAfter.test(b))
      return a+(keep?'-':'')+b+rest+'\n'
    })
}
const emphasis=(s:string)=>s
  // A bold name that is wrapped over two lines.
  .replace(/^([ >•-]{0,6}(?:\*\*\*|_\*\*|\*\*_?))([^*\n]{1,120})\n([^*\n]{1,80}\*\*)/gm,'$1$2 $3')
  .replace(/___([^_*\n]+)___/g,'_**$1**_').replace(/__([^_*\n]+)__/g,'**$1**')
  .replace(/\*\*\*([^*\n]+)\*\*\*|\*\*_([^*_\n]+)_\*\*|\*__([^*_\n]+)__\*/g,(_,a,b,c)=>'_**'+(a??b??c).trim()+'**_')
  .replace(/(^|[^*\w\\])\*([^*\s][^*\n]*)\*(?!\*)/gm,'$1_$2_')
  .replace(/^([ >•-]{0,6}_\*\*[^*\n]+)\*\*_[ ]?([.:!])/gm,'$1$2**_').replace(/^([ >•-]{0,6}\*\*[^*\n]+)\*\*[ ]?([.!])/gm,'$1$2**')
  .replace(/\\([\\`*_{}[\]()#+\-.!|>])/g,'$1')
// Rules, page breaks and the brackets around a Homebrewery block carry no words of the monster.
const layout=/^(?:[_*=~-]{3,}|\\(?:column|page)(?:break)?|\{\{[\w,:#.%"' -]*|\}\}|:+|`{3}\w*)$/

export function cleanText(raw:string):string[]{
  return emphasis(unbreak(characters(html(raw)).replace(/\{\{[\w,:-]{1,80} ([^{}\n]*)\}\}/g,'$1').replace(/ +$/gm,'').replace(/^ *>[> ]*/gm,''))).split('\n')
    .map(line=>line.replace(/ {2,}/g,' ').replace(/ ::+ /g,' ').trim()).filter(line=>!layout.test(line))
    .filter((line,i,all)=>line||all[i-1])
}
/** Text without emphasis marks, for names and values. */
export const bare=(s:string)=>s.replace(/\*+|(?<![\p{L}\d])_+|_+(?![\p{L}\d])/gu,'').replace(/ {2,}/g,' ').trim()
const small=/^(?:of|the|and|or|in|to|for|with|a|an|from|by|on|at|as|vs)$/
export const isSmall=(word:string)=>small.test(word)
/** Lower case and capitals become Title Case, apart from small words. */
export const titled=(s:string)=>s.toLowerCase().replace(/[\p{L}\d']+/gu,(w,at)=>at&&isSmall(w)?w:w[0].toUpperCase()+w.slice(1))
