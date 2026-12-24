import {stampKinds} from '../palette.ts'
import {repeatable} from '../studio.ts'

const brushTools=['coast','cutout','paint','erase','fill','smooth','lake','raiseLand','lowerLand']
const texturedTools=['rectangle','circle','ellipse','paint','coast','fill','biome','land']
const lineTools=['road','street','river','border','rampart','region','corridor','wall','land','biome']
const dungeonTools=['room','wall','door','window','light','stairLink','cavern']

// Settings shown above the canvas, as field IDs.
const own:Record<string,string>={
  select:'multi magnet',nodes:'magnet weight',pan:'',ruler:'',smooth:'',label:'inscription diameter ink typeScale',
  light:'lightType lightColor radius intensity',room:'themeRoom masonry ink',lake:'alpha',
  rectangle:'ink texture alpha',circle:'ink texture alpha',ellipse:'ink texture alpha',fill:'ink texture alpha',
  raiseLand:'diameter',lowerLand:'diameter',erase:'tip diameter alpha',coast:'tip diameter coastRough ink texture',cutout:'tip diameter coastRough'
}
const hints:Record<string,string>={
  select:'Drag to select · Shift adds · Right-click for actions',pan:'Drag to pan · Wheel to zoom',
  ruler:'Drag to measure a route',nodes:'Select a mark and drag a node'
}

// How the studio presents a tool: its fields, its hint and the panel it needs.
export function toolProfile(id:string){
  const brush=brushTools.includes(id),line=lineTools.includes(id),textured=texturedTools.includes(id)
  const stamp=repeatable.includes(id)||stampKinds.includes(id)||id==='motif'
  const fields=own[id]??(line?'weight ink alpha routeStyle plotPath':brush?'tip diameter alpha ink texture':
    stamp?'diameter placement spacing spread rotation alpha':'diameter ink alpha')
  const hint=hints[id]??(brush?'W/S size · E/D opacity · Shift for larger steps':
    stamp?'Click once or drag · F library · Shift-wheel size':line?'Drag a path · Nodes to refine':'Esc to return to select')
  const panel=dungeonTools.includes(id)?'keep':stamp?'stamps':brush||textured?'workshop':id==='label'||line?'tracking':
    id==='ruler'?'travel':id==='nodes'?'curves':''
  return {fields:fields.split(' ').filter(Boolean),hint,panel,textured,
    button:stamp&&!['light','pin'].includes(id)?'stamps':id}
}
