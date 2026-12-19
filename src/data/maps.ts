import type { Point, Shape } from '../features/maps/model.ts'

const tau = Math.PI * 2
const round = (n:number) => Math.round(n * 100) / 100
const distance = ([x,y]:Point, [a,b]:Point) => Math.hypot(x-a,y-b)

// Place paired frontages along the tangent of each street segment.
function frontages(points:Point[], place:(point:Point, angle:number)=>void) {
  let remaining = 128, offset = 1
  for (let i=1; i<points.length && remaining; i++) {
    const [x,y] = points[i-1]
    const dx = points[i][0]-x, dy = points[i][1]-y
    const length = Math.hypot(dx,dy)
    if (!length) continue
    const angle = Math.atan2(dy,dx)*360/tau
    for (; offset<=length && remaining; offset+=1.35) {
      const t = offset/length
      for (const side of [-1,1]) {
        place([round(x+t*dx-side*dy/length),round(y+t*dy+side*dx/length)],round(angle+(side===1?180:0)))
      }
      remaining--
    }
    offset-=length
  }
}

export function houses(points:Point[]):Shape[] {
  const result:Shape[] = []
  frontages(points,(p,angle)=>{
    if (p[0]>=0 && p[1]>=0 && result.every(h=>distance(p,h.points[0])>=1))
      result.push({kind:'house',id:crypto.randomUUID(),points:[p],angle})
  })
  return result
}

export function generate(kind:string, seed:string, cols:number, rows:number):Shape[] {
  if (![cols,rows].every(n=>Number.isInteger(n) && n>=16 && n<=128))
    throw new RangeError('Choose a map between 16 and 128 cells on each side.')
  let state = 2166136261
  for (const c of JSON.stringify([kind,seed,cols,rows])) state = Math.imul(state ^ c.codePointAt(0)!,16777619)
  const prefix = 'map-'+(state>>>0).toString(36)+'-'
  const random = () => ((state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const pick = (items:string[])=>items[Math.floor(random()*items.length)]
  const shapes:Shape[] = []
  function add(kind:string,points:Point[],fields:Partial<Shape>={}) {
    shapes.push({kind,points,id:prefix+shapes.length,...fields})
  }
  const at = (x:number,y:number):Point=>[round(x*cols),round(y*rows)]
  const polar = (x:number,y:number,rx:number,ry:number,a:number)=>at(x+rx*Math.cos(a),y+ry*Math.sin(a))
  switch (kind) {
    case 'Continent': {
      const phase = random()*tau
      function coast(a:number) {
        return .39+.04*Math.sin(3*a+phase)+.03*Math.cos(7*a-phase)
      }
      const shore = Array.from({length:112},(_,i)=>{
        const a = i*tau/112, r = coast(a)+.045*(random()-.5)
        return polar(.5,.5,r,r,a)
      })
      add('land',shore)
      for (const [x,y,color] of [[.38,.47,'#89a268'],[.61,.58,'#c89459']] as const) {
        add('biome',Array.from({length:24},(_,i)=>{
          const r=.10+.04*random()
          return polar(x,y,r,r*1.17,tau*i/24)
        }),{color})
      }
      const towns = [at(.31,.59),at(.68,.47),at(.55,.74)]
      add('road',[towns[0],at(.43,.64),towns[2],at(.67,.61),towns[1]])
      const mouth=shore[28]
      add('river',Array.from({length:18},(_,i)=>{
        const t=i/17
        return i===17?mouth:at(.5+(1-t)*(.035*Math.sin(i*.72+phase)+.02*random()),.32+t*(mouth[1]/rows-.32))
      }))
      const occupied = towns.slice()
      for (const symbol of ['mountain','forest','hill']) {
        for (let i=0;i<64;i++) {
          const t = random()
          const p = symbol==='mountain'? at(.34+.33*t,.30+.05*Math.sin(t*5+phase)+random()*.06)
            : polar(symbol==='forest'?.38:.61,symbol==='forest'?.47:.58,.10*random(),.11*random(),t*tau)
          if (occupied.every(q=>distance(p,q)>1.12)) {
            add(symbol,[p])
            occupied.push(p)
          }
        }
      }
      towns.forEach((p,i)=>add('city',[p],{label:['Larchford','Redwatch','Southmere'][i]}))
      break
    }
    case 'City':
    case 'Town': {
      const city = kind==='City'
      const centre = at(.46+.08*random(),.46+.08*random())
      const count = (city?7:4)+Math.floor(2*random())
      const phase = random()*tau
      const ring:Point[] = [], streets:Point[][] = []
      for (let i=0;i<count;i++) {
        const a = phase+tau*(i+.22*random())/count
        const r = .18+.07*random()
        const corner = polar(.5,.5,r,r,a)
        ring.push(corner)
        streets.push([centre,corner,polar(.5,.5,.38,.38,a+.22*random()-.11)])
      }
      if (city) streets.push([...ring,ring[0]])
      const river = Array.from({length:21},(_,i)=>at(i/20,.85+.05*Math.sin(phase+i*.42)))
      add('river',river)
      const clearances = [...streets,river]
      streets.forEach(line=>add('street',line))
      const lots = [centre]
      for (const line of streets) frontages(line,(p,angle)=>{
        if ((!city && random()<.32) || lots.some(q=>distance(p,q)<1.07)) return
        // Leave intersections clear, including streets built earlier in the loop.
        for (const path of clearances) for (let i=1;i<path.length;i++) {
          const [x,y]=path[i-1], dx=path[i][0]-x, dy=path[i][1]-y
          const t=Math.max(0,Math.min(1,((p[0]-x)*dx+(p[1]-y)*dy)/(dx*dx+dy*dy)))
          if (distance(p,[x+t*dx,y+t*dy])<.84) return
        }
        lots.push(p)
        add('house',[p],{angle})
      })
      add('city',[centre],{label:city?'Citadel':'Market'})
      break
    }
    case 'Dungeon': {
      // A serpentine path guarantees a connected route, including on narrow maps.
      const nx = Math.min(6,Math.floor(cols/8)), ny = Math.min(6,Math.floor(rows/8))
      const roomAxis = (length:number,n:number,i:number)=>{
        const low=Math.floor(length*i/n), high=Math.floor(length*(i+1)/n)
        const width=3+2*Math.floor(random()*Math.min(4,Math.floor((high-low-3)/2)))
        const start=low+1+Math.floor(random()*(high-low-width-1))
        return {start,end:start+width,mid:start+width/2}
      }
      const rooms = Array.from({length:nx*ny},(_,i)=>{
        const row=Math.floor(i/nx), col=row%2 ? nx-1-i%nx : i%nx
        const x=roomAxis(cols,nx,col), y=roomAxis(rows,ny,row)
        const mid:Point=[x.mid,y.mid]
        return {x,y,mid,col}
      })
      const doors:Point[] = []
      rooms.slice(1).forEach((b,i)=>{
        const a=rooms[i], vertical = a.col===b.col
        const bend:Point = vertical ? [a.x.mid,b.y.mid] : [b.x.mid,a.y.mid]
        add('corridor',[a.mid,bend,b.mid])
        doors.push(vertical ? [a.x.mid,a.y.end] : [a.col<b.col?a.x.end:a.x.start,a.y.mid])
      })
      rooms.forEach(({x,y,mid},i)=>{
        const name = pick(['Cistern','Ossuary','Guardroom','Archivum','Chapel','Foundry'])
        const note = [
          (i+1)+'. '+name,
          'Encounter: '+pick(['A sentry asleep on duty','Rival explorers arguing over a map','A spirit seeking its name']),
          'Trap: '+pick(['A loose tile releases smoke','A hidden wire rings a bell','A false step collapses']),
          'Treasure: '+pick(['An engraved bronze key','A pouch of amber beads','A ring bearing a broken seal'])
        ].join('\n')
        add('room',[[x.start,y.start],[x.end,y.end]],{note})
        add('pin',[mid],{dm:true,label:String(i+1),note})
        add('trap',[[x.start+.5,y.start+.5]],{dm:true,note:note.split('\n')[2]})
        if (i===0 || i===rooms.length-1) add('stairs',[[x.end-.5,y.end-.5]])
      })
      doors.forEach((p,i)=>add(i===1?'secret':'door',[p],{dm:i===1}))
      break
    }
    default: throw new Error('Unknown map generator.')
  }
  return shapes
}
