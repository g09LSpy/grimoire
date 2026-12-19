import {kinds} from './model.ts'

export type Gesture='tap'|'stroke'|'drag'|'navigate'|'brush'
export type Tool={id:string,gesture:Gesture,title:string}
export function toolRegistry(){
  const tools=new Map<string,Tool>()
  function register(tool:Tool){
    if(!tool.id||tools.has(tool.id))throw Error('Duplicate atlas tool '+tool.id)
    tools.set(tool.id,tool)
  }
  for(const id of ['select','pan','nodes','ruler','settlement','building','fill','smooth','lake','Forests','Mountains','cavern','stairLink','raiseLand','lowerLand','placeKey',...kinds]){
    const gesture=['select','pan','nodes','ruler'].includes(id)?'navigate':
      'cavern wall lake land biome river road border street rampart corridor label region'.split(' ').includes(id)?'stroke':
      'room fog reveal cone sphere cube'.split(' ').includes(id)?'drag':
      'coast cutout paint erase'.split(' ').includes(id)?'brush':'tap'
    register({id,gesture,title:id[0].toUpperCase()+id.slice(1)})
  }
  return {register,get:(id:string)=>tools.get(id),list:()=>[...tools.values()]}
}
