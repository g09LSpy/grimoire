import test from 'node:test'
import assert from 'node:assert/strict'
import {routes,routeArt,frames,frameArt,crossings} from '../src/features/maps/linework.ts'

const road={id:'road',kind:'road',points:[[0,2],[6,2]]}
const river={id:'river',kind:'river',points:[[3,0],[3,2],[3,5]]}
const chart={cols:42,rows:28,unit:'mi',scale:10}
test('all stroke styles are distinct and taper respects degenerate segments',()=>{
  const paths=routes.map(routeStyle=>routeArt({...road,routeStyle},'M0 2H6'))
  assert.equal(new Set(paths).size,12)
  for(const p of paths)assert.match(p,/^<path/)
  assert.doesNotMatch(routeArt({...river,routeStyle:'River taper',points:[[0,0],[0,0]]},'M0 0'),/NaN|Infinity/)
})
test('crossings deduplicate shared vertices, respect visibility and retain ancestry',()=>{
  const secret={...river,site:'gate',reveal:3}
  const bridges=crossings({...road,layer:'red',until:6},[secret,{id:'gate',kind:'pin'}])
  assert.equal(bridges.length,1)
  const [b]=bridges
  assert.deepEqual(b.points,[[3,2]])
  assert.deepEqual([b.layer,b.site,b.reveal,b.until,b.dm],['red','road',3,6,true])
  assert.equal(crossings({...road,until:2},[secret]).length,0)
  assert.equal(crossings(road,[{...river,points:[[3,4],[4,4]]}]).length,0)
})
test('map margins are optional, varied, scaled in cells and escape user headings',()=>{
  assert.equal(frameArt(chart),'')
  assert.equal(new Set(frames.map(frame=>frameArt({...chart,frame}))).size,31)
  assert.equal(new Set(Array.from({length:20},(_,rose)=>frameArt({...chart,rose,compass:true}))).size,20)
  const svg=frameArt({...chart,scaleBar:true,mapHeading:'<script> & "isle"'})
  assert.match(svg,/70 mi/)
  assert.match(svg,/&lt;script&gt; &amp;/)
  assert.doesNotMatch(svg,/<script>|NaN|Infinity/)
})
