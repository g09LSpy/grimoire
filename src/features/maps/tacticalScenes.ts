import type {Chart,Point,Shape} from './model.ts'
import {stairsPair} from './floors.ts'

// Called on fresh example charts only. Recompose the starter batch while
// keeping all unrelated marks, user layers and parent links intact.
export function refineTactical(chart:Chart,type:string):Chart{
  const batch=chart.batches?.[type==='Tavern'?'Interior':type==='Forest battle'?'Wilderness':'Stronghold']
  if(!batch||!['Tavern','Forest battle','Castle','Dark ruin','Dungeon'].includes(type))return chart
  const base=chart.shapes.filter(s=>s.batch===batch)
  const shapes=chart.shapes.filter(s=>s.batch!==batch)
  const point=(x:number,y:number):Point=>[x*chart.cols/48,y*chart.rows/30]
  const unit=Math.min(chart.cols/48,chart.rows/30)
  let floor=0,background='#382d26',rng=417
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)
  function add(kind:string,points:Point[],fields:Partial<Shape>={}){
    const s:Shape={id:crypto.randomUUID(),kind,points,batch,floor,detail:unit,...fields}
    shapes.push(s)
    return s
  }
  const prop=(kind:string,x:number,y:number,size=1,angle=0)=>add(kind,[point(x,y)],{size,angle,shadow:true})
  const room=(x:number,y:number,w:number,h:number,texture:string,note:string)=>
    add('room',[point(x,y),point(x+w,y+h)],{texture,note,textureScale:1.6})
  const lamp=(x:number,y:number,radius:number,color='#ffb243')=>
    add('light',[point(x,y)],{color,intensity:.73,radius,lightType:'Point'})
  const door=(x:number,y:number,angle=0,doorStyle='Double')=>add('door',[point(x,y)],{doorStyle,angle,size:1.55})
  const wall=(pts:Point[],wallStyle='Stone',weight=1.5)=>
    add('wall',pts.map(([x,y])=>point(x,y)),{wallStyle,weight})
  const rug=(x:number,y:number,size:number)=>prop('rug',x,y,size)
  const dining=(x:number,y:number)=>{
    const start=shapes.length
    prop('table',x,y,2.4)
    for(const dir of [-1,1]){
      prop('chair',x+dir*1.65,y,1,dir*90)
      prop('chair',x,y+dir*1.25,1,dir<0?180:0)
    }
    const group=crypto.randomUUID()
    for(const s of shapes.slice(start))s.group=group
  }
  function stock(x:number,y:number){
    for(const dir of [-1,1]){
      prop('crate',x+dir*.6,y,1.1,dir*8)
      prop('barrel',x+dir*.6,y+1,1)
    }
  }
  if(type==='Tavern'){
    room(3,3,26,24,'Timber','Common room')
    room(29,3,16,11,'Flagstone','Hearth and scullery')
    room(29,14,16,6,'Parquet-Mosaic','Gallery')
    room(29,20,8,7,'Timber','Guest room')
    room(37,20,8,7,'Timber','Guest room')
    wall([[3,27],[3,3],[45,3],[45,27],[3,27]],'Brick',2)
    wall([[29,3],[29,27]],'Wood')
    door(16,27);door(29,10,90,'Arch');door(29,17,90,'Arch');door(37,14)
    for(const x of [7,13,22,34,41])prop('window',x,3,1.65)
    for(const y of [8,17,23])prop('window',3,y,1.65,90)
    for(const x of [8,15,23])for(const y of [14,21]){
      if(x===15&&y===21)continue
      rug(x,y,5);dining(x,y)
    }
    for(let i=0;i<7;i++){
      prop('counter',7.5+i*2.35,8,2.4)
      if(i!==3)prop('chair',7.5+i*2.35,9.5,1.25)
      prop(i%3?'keg':'bookshelf',7.5+i*2.35,4.2,1.8)
    }
    prop('stove',27,5,2.4);prop('rack',27,8,1.7)
    for(const x of [8,23])for(const y of [11.5,24.5])lamp(x,y,5.6)
    lamp(26,5,6);lamp(37,7,5)
    for(const x of [33,41]){
      door(x,20,0,'Wood');prop('bed',x-1.6,25,2.6)
      prop('chest',x+2.3,25.8,1.5);prop('window',x+1,27,1.5)
      lamp(x+1.5,24.5,3.8)
    }
    for(const x of [31,34,37,40,43])prop(x===37?'stove':'counter',x,4.6,2.8)
    stock(32,11);stock(43,11);prop('cauldron',36,8,2.2);prop('table',40,8,2.8)
    prop('bookshelf',43,15,2);prop('rug',37,17,5);lamp(34,17,4)
    prop('stairs',26.5,25,2.3)
  }else if(type==='Castle'){
    background='#333a37'
    for(floor=0;floor<3;floor++){
      const finish=['Cobblestone','Flagstone','Marble'][floor]
      room(12,4,24,22,finish,['Guard hall','Banquet hall','Audience chamber'][floor])
      for(const x of [3,36]){
        for(const y of [2,19]){
          room(x,y,9,9,finish,'Corner tower')
          wall([[x,y],[x+9,y],[x+9,y+9],[x,y+9],[x,y]],'Stone',2)
          door(x===3?12:36,y+5,90,'Iron')
          prop('window',x+4.5,y===2?2:28,1.6)
          lamp(x+4,y+3,4)
          if(y===2){
            for(const a of [2,4.5,7])prop(['cot','bookshelf','chest'][floor],x+a,y+1.7,1.9)
            prop(['rack','lectern','coins'][floor],x+4,y+6.6,2.1)
          }else stock(x+4,y+1.3)
        }
        wall([[x+2,11],[x+2,19]],'Stone',2)
      }
      for(const y of [4,26]){
        wall([[12,y],[36,y]],'Stone',2)
        for(const x of [15,19,29,33])prop('window',x,y,1.75)
      }
      door(24,26,0,floor?'Double':'Portcullis')
      for(const x of [15,33])for(const y of [7,12,17,22]){
        prop('statue',x,y,2);lamp(x+(x<24?1.4:-1.4),y,4)
      }
      for(const y of [9,15,21])rug(24,y,7.2)
      if(floor===0){
        for(const x of [19,29]){
          stock(x,7);prop('rack',x,12,2.8);prop('rack',x,18,2.8);stock(x,21)
        }
        prop('well',24,15,3.6)
      }else if(floor===1){
        for(const x of [20,28])for(const y of [9,14,19])dining(x,y)
      }else{
        prop('throne',24,7,3.8);lamp(24,8,6)
        for(const x of [20,28])for(const y of [13,17,21])prop('pew',x,y,2.8)
      }
      if(floor<2)shapes.push(...stairsPair(point(floor?40:7,25),floor,floor+1,unit*2.6).map(s=>({...s,batch})))
    }
  }else if(type==='Dungeon'){
    background='#252229'
    const chambers=base.filter(s=>s.kind==='room')
    for(const s of base){
      if(s.kind==='room'){
        const i=chambers.indexOf(s),[x,y]=s.points[0],[u,v]=s.points[1]
        shapes.push({...s,texture:['Stone','Flagstone','Cobblestone','Slate-Course'][i%4]})
        if(i%3){
          const size=Math.min(u-x,v-y)/4
          for(const a of [x+size*.8,u-size*.8]){
            add(i%2?'coffin':'statue',[[a,y+size*.8]],{site:s.id,size,shadow:true})
            add(i%2?'coins':'chest',[[a,v-size*.8]],{site:s.id,size,shadow:true})
          }
          add('light',[[x+size,y+size]],{site:s.id,radius:3.4,intensity:.7,color:i%2?'#9ff7ea':'#ffb747'})
        }
      }else shapes.push(s)
    }
  }else if(type==='Forest battle'){
    background='#526739'
    for(const s of base){
      if(s.kind==='tree'||s.kind==='pine'){
        const [x,y]=s.points[0]
        const family=s.kind==='tree'?(rand()<.5?'oak':'birch'):rand()<.5?'cedar':'fir'
        const asset=family+'-'+String(1+Math.floor(rand()*45)).padStart(2,'0')
        const clustered=x<chart.cols*.22||y<chart.rows*.18||x>chart.cols*.86||y>chart.rows*.85
        shapes.push({...s,kind:'motif',asset,assetVersion:1,size:(clustered?2.45:1.42)*(.8+rand()*.45),shadow:true})
        if(rand()<.24)add(rand()<.6?'mushrooms':'stump',[[x+.5,y+.66]],{size:.6+rand()*.28})
      }else if(s.kind==='bridge')shapes.push({...s,size:3.1,angle:12})
      else if(s.kind==='river')shapes.push({...s,weight:8})
      else if(s.kind==='road')shapes.push({...s,weight:5})
      else shapes.push(s)
    }
    prop('wagon',22,13.4,2.1,12);lamp(15,10,4.4)
  }else{
    background='#171625'
    const ring=(r:number,n:number,wobble:number)=>Array.from({length:n},(_,i):Point=>{
      const a=i*2*Math.PI/n,k=r+wobble*(rand()-.5)
      return [24+Math.cos(a)*k,15+Math.sin(a)*k]
    })
    for(const [r,texture,color] of [[13,'Cursed-ground','#54495c'],[9,'Flagstone','#4c405a'],[5,'Runes','#796293']] as const){
      add('biome',ring(r,42,r>10?3:0).map(([x,y])=>point(x,y)),{color,texture,smooth:true})
    }
    const arc=ring(10,48,.45)
    for(let i=0;i<48;i+=6)wall(arc.slice(i+1,i+6),'Ruined',2)
    for(const [x,y] of ring(7.5,12,0)){
      prop('statue',x,y,1.7)
      lamp(x,y,3,'#6be7ff')
    }
    for(const [x,y] of ring(4.5,8,0))prop('crystal',x,y,1.4)
    prop('portal',24,15,6);lamp(24,15,7,'#c675ff')
    for(const side of [-1,1]){
      for(let i=0;i<40;i++){
        const x=24+side*(14+rand()*8),y=2+rand()*26
        if(Math.abs(y-15)<2)continue
        if(i%4)prop('rock',x,y,.6+rand()*1.7,rand()*180)
        else add('motif',[point(x,y)],{asset:'dead-01',assetVersion:1,size:2.5+rand(),shadow:true})
      }
      for(const y of [13,17])wall([[24+side*12,y],[24+side*20,y]],'Ruined',1.5)
    }
  }
  return {...chart,background,shapes,grid:true,gridOpacity:.19,gridColor:'#d8c29a',scale:5,unit:'ft'}
}
