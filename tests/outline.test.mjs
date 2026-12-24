import {test} from 'node:test'
import assert from 'node:assert/strict'
import {outlineIn,smoothPath} from '../src/features/maps/geometry.ts'

// A ragged ring with bays, so that it enters and leaves a box many times.
const ring=Array.from({length:900},(_,i)=>{
  const a=i*Math.PI/450,r=30+9*Math.sin(7*a)+5*Math.sin(31*a)+1.5*Math.cos(113*a)
  return [50+r*Math.cos(a),50+r*Math.sin(a)]
})
// The path as short lines, and whether a point lies inside by its winding.
function flat(d){
  const out=[]
  for(const [,kind,rest] of d.matchAll(/([MLC])([^MLCZ]+)/g)){
    const n=rest.trim().split(/[ ,]+/).map(Number)
    if(kind!=='C'){out.push(n);continue}
    const [x,y]=out.at(-1)
    for(let k=1;k<=16;k++){
      const t=k/16,m=1-t,at=(a,b,c,d)=>m**3*a+3*m*m*t*b+3*m*t*t*c+t**3*d
      out.push([at(x,n[0],n[2],n[4]),at(y,n[1],n[3],n[5])])
    }
  }
  return out
}
function inside(p,x,y){
  let winding=0
  for(let i=0;i<p.length;i++){
    const [a,b]=p[i],[c,d]=p[(i+1)%p.length]
    if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b))winding+=d>b?1:-1
  }
  return winding!==0
}

test('an outline cut down to a view is the same inside it, with far fewer points',()=>{
  for(const smooth of [false,true]){
    const whole=smooth?smoothPath(ring,true):'M'+ring.join('L')+'Z',all=flat(whole)
    for(const box of [[20,20,30,30],[60,40,64,52],[45,45,55,55],[78,48,92,56],[0,0,8,8]]){
      const cut=outlineIn(ring,smooth,box),short=flat(cut),[l,t,r,b]=box
      assert(cut.length<whole.length/2,cut.length+' of '+whole.length)
      for(let i=0;i<=40;i++)for(let j=0;j<=40;j++){
        const x=l+(r-l)*i/40,y=t+(b-t)*j/40
        assert.equal(inside(short,x,y),inside(all,x,y),[smooth,box,x,y].join())
      }
    }
    assert.equal(outlineIn(ring,smooth,[-100,-100,200,200]),whole)
  }
})
test('a view inside an area without any edge stays filled',()=>{
  const cut=outlineIn(ring,false,[49,49,51,51])
  assert(inside(flat(cut),50,50))
})
