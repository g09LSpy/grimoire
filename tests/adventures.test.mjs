import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {adventure,dungeonThemes,buildingTypes} from '../src/features/maps/adventures.ts'
import {render} from '../src/features/maps/render.ts'

test('all dungeon themes have reciprocal stairs, connected landings and private keys',()=>{
  const chart={...blank('Dungeon level'),floors:[0,1,2],cols:17,rows:18}
  for(const name of dungeonThemes){
    const shapes=adventure(chart,'Ash','Stronghold',name,3)
    assert.deepEqual(shapes,adventure(chart,'Ash','Stronghold',name,3))
    migrateChart({...chart,shapes})
    const stairs=shapes.filter(s=>s.kind==='stairs')
    assert.equal(stairs.length,4)
    for(const s of stairs)assert.ok(stairs.some(t=>t.floor===s.destinationFloor&&t.destinationFloor===s.floor&&String(t.points)===String(s.points)))
    for(const floor of [1,2])assert.ok(shapes.some(s=>s.kind==='corridor'&&s.floor===floor&&String(s.points[0])===String(stairs.find(t=>t.destinationFloor===floor).points[0])))
    for(const room of shapes.filter(s=>s.kind==='room'))assert.match(room.note,/Trap:[\s\S]+Treasure:[\s\S]+Hazard:[\s\S]+Puzzle:[\s\S]+Monster slot:/)
    assert.doesNotMatch(render({...chart,shapes},false),/Monster slot:|Hazard:|Puzzle:/)
  }
})

test('editable adventures repeat by seed and retain references when added twice',()=>{
  const chart=blank('Battle map')
  for(const [kind,name] of [['Caves',''],['Wilderness',''],...buildingTypes.map(name=>['Interior',name])]){
    const shapes=adventure(chart,'Orchard',kind,name,1)
    assert.deepEqual(shapes,adventure(chart,'Orchard',kind,name,1))
    if(kind==='Interior')assert.ok(shapes.some(s=>s.site&&s.furnished))
    const again=adventure({...chart,shapes},'Orchard',kind,name,1)
    migrateChart({...chart,shapes:[...shapes,...again]})
    for(const s of shapes)for(const [x,y] of s.points)assert.ok(x>=0&&y>=0&&x<=chart.cols&&y<=chart.rows)
  }
})
