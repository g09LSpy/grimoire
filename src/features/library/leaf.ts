// Reads the Markdown of an entry into the parts of a printed page. The SRD and homebrew share this layout.
import {escape as e,markdown} from '../../core/journal.ts'

export type Leaf={
  /** The italic line under the name, such as "Large Aberration, Lawful Evil". */ lead:string,
  /** The labelled lines at the start. Values are Markdown. */ facts:[label:string,value:string][],
  /** The table of ability scores as printed. A stat block draws it from numbers instead. */ scores:string,
  /** Everything after them. */ rest:string}

const bullet=/^- \*\*([^*]+?):?\*\*:? *(.*)$/
const isRow=(line?:string)=>/^\s*\|.*\|\s*$/.test(line??'')

export function readLeaf(text:string):Leaf{
  const lines=text.replace(/\r\n?/g,'\n').split('\n'),facts:Leaf['facts']=[]
  let at=0,lead='',scores=''
  const blank=()=>{while(at<lines.length&&!lines[at].trim())at++}
  blank()
  const first=/^_([^_*][^_]*)_\s*$/.exec(lines[at]??'')
  if(first){lead=first[1];at++}
  for(blank();at<lines.length;blank()){
    const row=bullet.exec(lines[at])
    if(row){facts.push([row[1].trim(),row[2]]);at++;continue}
    // The table of ability scores stands between the facts and is drawn from numbers.
    let end=at
    while(isRow(lines[end]))end++
    if(!lines.slice(at,end).some(line=>line.includes('**Score**')))break
    scores=lines.slice(at,end).join('\n')
    at=end
  }
  return {lead,facts,scores,rest:lines.slice(at).join('\n').trim()}
}

/** The first of these labels that the entry has. */
export const factOf=(leaf:Leaf,...labels:string[])=>leaf.facts.find(([k])=>labels.includes(k))?.[1]

type Kind='blank'|'heading'|'table'|'list'|'text'
const kindOf=(line:string):Kind=>!line.trim()?'blank':/^#{1,6} /.test(line)?'heading':isRow(line)?'table':/^[-*] (?!\[[ xX]\])/.test(line)?'list':'text'

// "_**Bite.**_ Melee Attack Roll" opens with the name of the action.
function passage(text:string){
  const named=/^(?:_\*\*(.+?)\*\*_|\*\*(.+?[.:])\*\*)\s*([\s\S]*)$/.exec(text)
  return named?`<p><b class="run">${e(named[1]??named[2])}</b> ${markdown(named[3])}</p>`:`<p>${markdown(text)}</p>`
}

/** Headings open sections, names of traits run into their text, lists and tables stay what they are. */
export function proseHtml(text:string){
  const groups:{kind:Kind,lines:string[]}[]=[]
  for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
    const kind=kindOf(line),last=groups.at(-1)
    if(last?.kind===kind&&kind!=='heading')last.lines.push(line)
    else groups.push({kind,lines:[line]})
  }
  const depth=(line:string)=>line.search(/[^#]/)
  const top=Math.min(...groups.filter(g=>g.kind==='heading').map(g=>depth(g.lines[0])))
  let open=false
  const parts=groups.map(({kind,lines})=>{
    switch(kind){
      case 'blank':return ''
      case 'heading':{
        const title=markdown(lines[0].replace(/^#+ /,''))
        if(depth(lines[0])>top)return `<h4>${title}</h4>`
        const start=(open?'</section>':'')+`<section><h3>${title}</h3>`
        open=true
        return start
      }
      case 'table':return markdown(lines.join('\n'))
      case 'list':return `<ul>${lines.map(l=>`<li>${markdown(l.slice(2))}</li>`).join('')}</ul>`
      default:return passage(lines.join('\n'))
    }
  })
  return parts.join('')+(open?'</section>':'')
}

/** The start of an entry in plain words, for a line in a list. */
export function excerpt(text:string,most=80){
  const {lead,rest}=readLeaf(text)
  const plain=(rest||lead).split('\n').filter(l=>!isRow(l)&&!/^#/.test(l)).join(' ')
    .replace(/[*_`\[\]]/g,'').replace(/^- | - /g,' ').replace(/\s+/g,' ').trim()
  return plain.length>most?plain.slice(0,most).replace(/\s\S*$/,'')+'…':plain
}
