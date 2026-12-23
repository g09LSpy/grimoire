// Dresses what the generators place in the painted stamps. Each mark keeps the drawing it had, so earlier versions and
// the pen and ink styles show the same map as before.
import type {Chart,Shape} from './model.ts'
import {familyOf} from './pictures.ts'

const families:Record<string,string>={
  // Drawn plates and relief families
  'plate-snow-peak':'snowpeak','plate-high-pass':'peak','plate-dry-peak':'peak','plate-old-oak':'oak','plate-mixed-grove':'oakwood',
  'plate-frost-fir':'pine','plate-fan-palm':'palm','plate-ash-cone':'volcano','plate-twin-citadel':'castle',
  'plate-plank-span':'bridge','plate-merchant-dhow':'ship',
  'relief-granite':'peak','relief-spires':'crags','relief-alpine':'snowpeak','relief-foothills':'hills','relief-escarpment':'mesa',
  'relief-taiga':'pine','relief-snowpine':'snowpine','relief-hardwood':'oak','relief-autumn':'autumn','relief-cypresses':'cypress',
  'relief-hamlets':'village','relief-fields':'farm','relief-watchtowers':'keep','relief-beacons':'lighthouse',
  'relief-ruins':'ruin','relief-camps':'camp',
  // Marks of a kind of their own
  mountain:'peak',volcano:'volcano',dunes:'dunes',tree:'oak',pine:'pine',palm:'palm',city:'town',castle:'castle',tower:'keep',
  temple:'temple',windmill:'windmill',lighthouse:'lighthouse',ruin:'ruin',ship:'ship',tavern:'inn',shrine:'chapel',house:'cottage',
  // Seen from above, for rooms and battle maps
  'dead':'deadtop','oak':'canopy','birch':'canopy','cedar':'pinetop:2','fir':'pinetop:2',
  well:'well',statue:'statue',stall:'stall',barrel:'barrel',keg:'barrel',rug:'rug:1',chair:'chair',table:'tabletop',
  bookshelf:'bookshelf',rack:'rack',bed:'bed',cot:'bed',chest:'chest',crate:'crate',cauldron:'cauldron',stove:'hearth',throne:'throne',
  altar:'altar',coffin:'sarcophagus',anvil:'anvil',cage:'cage',trap:'trap',mushrooms:'mushrooms',rock:'boulder',wagon:'cart',
  crystal:'crystals',portal:'circle',fountain:'fountain',brazier:'brazier'
}
const penAndInk=['parchment','ink','copperplate','blueprint','pixel']
const matching=['Furniture','Dungeon']
export function illustrate(shapes:Shape[],styleId?:string):Shape[]{
  if(penAndInk.includes(styleId??''))return shapes
  const sets=new Map<string,number>()
  return shapes.map(s=>{
    if(s.art||s.points.length!==1)return s
    const key=s.kind==='motif'?(s.asset??'').replace(/-\d+$/,''):s.kind
    // A number after the name keeps to the first variants: the later ones belong to another season.
    const [name,most]=(Object.hasOwn(families,key)?families[key]:'').split(':'),family=familyOf(name+'-1')
    if(!family)return s
    // The place decides the variant, so the same seed always gives the same map.
    const [x,y]=s.points[0]
    let n=Math.floor(Math.abs(x*7.3+y*13.7))%(Number(most)||family.count)
    // Furniture of one kind matches within a map.
    if(matching.includes(family.group))n=sets.get(name)??(sets.set(name,n),n)
    return {...s,art:name+'-'+(n+1)}
  })
}
export const illustrated=(chart:Chart):Chart=>({...chart,shapes:illustrate(chart.shapes,chart.styleId)})
