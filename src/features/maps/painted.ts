// The painted stamps and grounds that come with the app. scripts/stamps makes the pictures.
import {stampRows} from './stamp-index.ts'

export type Painted={
  name:string,title:string,group:string,
  // Drawn at an angle for a map of the land, or from straight above for a battle map.
  view:'land'|'top',
  // Cells across when it is first chosen, and how many variants there are.
  size:number,count:number,tags:string[],
  // The engraving that versions before 0.16 draw in its place.
  engraving:string
}
export const painted:Painted[]=stampRows.map(([name,title,group,view,size,count,tags,engraving])=>
  ({name,title,group,view:view as Painted['view'],size,count,tags:tags.split(' '),engraving}))

// Seamless painted grounds, each four cells wide unless it says otherwise, with the texture that earlier versions draw instead.
type Ground={title:string,texture:string,ink:string,cells?:number}
export const groundCells=4
export const grounds:Record<string,Ground>={
  heath:{title:'Old heath',texture:'Loam',ink:'#7d7a34',cells:14},
  grass:{title:'Grass',texture:'Grassland',ink:'#7f9a4b'},
  meadow:{title:'Flower meadow',texture:'Meadow',ink:'#8aa352'},
  forest:{title:'Forest floor',texture:'Forest-floor',ink:'#6b6a3c'},
  dirt:{title:'Dirt',texture:'Dirt',ink:'#94704a'},
  mud:{title:'Mud',texture:'Mud',ink:'#6d5238'},
  sand:{title:'Sand',texture:'Sand',ink:'#dcc186'},
  gravel:{title:'Gravel',texture:'Gravel',ink:'#99907f'},
  snow:{title:'Snow',texture:'Snow',ink:'#dfe7ec'},
  ice:{title:'Ice',texture:'Ice',ink:'#9cc6d6'},
  water:{title:'Water',texture:'Water',ink:'#3c7f92'},
  deep:{title:'Deep water',texture:'Ocean',ink:'#28566f'},
  sea:{title:'Open sea',texture:'Ocean',ink:'#4f707a',cells:18},
  swamp:{title:'Swamp',texture:'Swamp',ink:'#5c6a3c'},
  rock:{title:'Bare rock',texture:'Rocky',ink:'#847d72'},
  cave:{title:'Cave floor',texture:'Stone',ink:'#625a52'},
  cobble:{title:'Cobblestones',texture:'Cobblestone',ink:'#8f8a80'},
  flagstone:{title:'Flagstones',texture:'Flagstone',ink:'#9b9282'},
  brick:{title:'Brick floor',texture:'Cobble',ink:'#99583f'},
  planks:{title:'Wooden planks',texture:'Timber',ink:'#8e6238'},
  marble:{title:'Marble tiles',texture:'Marble',ink:'#d5cfc3'},
  lava:{title:'Lava',texture:'Lava',ink:'#d1521d'}
}
