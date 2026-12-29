// The shaders of the painted look. Every pattern hangs on places in the town or on the seed of an object, so a tile shows the
// same stones and tiles at every zoom and next to every neighbour.
import {LEAN,materials} from './mesh.ts'
import {crops} from './town.ts'

export const styles=['day','night','parchment'] as const
export type Style=typeof styles[number]

const head=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`
const kinds=materials.map((m,i)=>`const int ${m.toUpperCase()}=${i};`).join('')
/** Paper noise, dice and pen lines. `clouds` runs from 0 to 1 with most of it near the middle. */
const tools=`
uniform sampler2D uNoise;uniform float uPixel;
uint stir(uint v){uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
float roll(int a,int b,uint s){return float(stir(uint(a)+stir(uint(b)+stir(s)))>>8u)/16777216.;}
float grain(vec2 p,float s){p+=vec2(s*37.71,s*17.37);vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).r;}
float clouds(vec2 p,float s,int n){float a=.5,r=0.,t=0.;for(int i=0;i<n;i++){r+=a*grain(p,s+float(i)*3.);t+=a;a*=.5;p=p*2.03+4.3;}return r/t;}
float pen(float d,float w){return clamp((w-d)/uPixel+.5,0.,1.);}
`
const place=`
uniform vec4 uView;uniform float uLean;
vec4 onScreen(vec3 p){vec2 q=(vec2(p.x,p.y-uLean*p.z)-uView.xy)/uView.zw*2.-1.;return vec4(q,-p.z/4096.,1.);}
`
const outputs=`layout(location=0) out vec4 oColor;layout(location=1) out vec4 oNormal;layout(location=2) out vec4 oPlace;
`

export const faceVertex=head+place+`
layout(location=0) in vec3 aPlace;layout(location=1) in vec3 aNormal;layout(location=2) in vec3 aAlong;layout(location=3) in vec2 aAt;layout(location=4) in vec4 aNumbers;
layout(location=5) in vec4 aColor;layout(location=6) in vec4 aColor2;layout(location=7) in uvec4 aIds;
out vec3 vPlace;out vec2 vAt;flat out vec3 vNormal;flat out vec3 vAlong;flat out vec4 vNumbers;flat out vec3 vColor;flat out vec3 vColor2;flat out uvec4 vIds;
void main(){vPlace=aPlace;vNormal=aNormal;vAlong=aAlong;vAt=aAt;vNumbers=aNumbers;vColor=aColor.rgb;vColor2=aColor2.rgb;vIds=aIds;gl_Position=onScreen(aPlace);}`

const faceIn=`in vec3 vPlace;in vec2 vAt;flat in vec3 vNormal;flat in vec3 vAlong;flat in vec4 vNumbers;flat in vec3 vColor;flat in vec3 vColor2;flat in uvec4 vIds;
`
export const faceHeight=head+faceIn+`out vec4 o;void main(){if((vIds.x&512u)!=0u||vNormal.z<.03)discard;o=vec4(vPlace.z);}`

const surface=`
vec3 A;float INK,SHINE;vec2 TIP;
`
export const facePaint=head+tools+faceIn+outputs+kinds+surface+`
float side(int k,int row,uint s,float loose){return (roll(k,row,s+7u)-.5)*loose;}
// Roof tiles in courses. A course hangs over the next one with an uneven lip.
void tiles(int mat,vec2 p,uint s,vec2 so){
  vec2 cell=mat==SLATE?vec2(12.,7.8):mat==CLAY?vec2(10.4,7.5):vec2(10.6,8.4);float loose=mat==SHINGLE?.62:.28;
  float v=p.y+(grain(p*vec2(.045,.03)+so,1.)-.5)*2.4+(grain(p*vec2(.3,.05)+so,2.)-.5)*1.1,u=p.x+(grain(p*vec2(.02,.09)+so,4.)-.5)*2.5;
  int row=int(floor(v/cell.y)),k=0;float down=0.,l=0.,r=0.,lip=0.;
  for(int turn=0;turn<2;turn++){
    float q=u/cell.x+float(row&1)*.5+(roll(row,3,s)-.5)*.34;k=int(floor(q));float f=q-float(k);
    l=side(k,row,s,loose);r=side(k+1,row,s,loose);
    if(f<l){k--;f+=1.;r=l;l=side(k,row,s,loose);}else if(f>1.+r){k++;f-=1.;l=r;r=side(k+1,row,s,loose);}
    down=v-float(row)*cell.y;lip=cell.y-1.1+(roll(k,row,s+3u)-.5)*1.2;l=f-l;r=1.+r-f;
    if(turn==0&&down>lip){row++;INK=.24;}else break;
  }
  down=max(down,0.);
  float a=roll(k,row,s),b=roll(k,row,s+1u),c=roll(k,row,s+2u);
  float tone=.83+.32*a;if(b>.93)tone*=.79;if(b<.055)tone*=1.24;
  vec3 col=mix(vColor*tone,vColor2,smoothstep(.35,.95,c)*.62);
  col*=.68+.54*clouds(p*vec2(.013,.016)+so,9.,4);col*=.90+.20*clouds(p*vec2(.11,.012)+so,21.,2);col*=.93+.11*clamp(down/cell.y,0.,1.);
  float moss=clouds(p*vec2(.026,.030)+so,31.,4)+.25*(grain(p*.25+so,5.)-.5)+vNumbers.x*.27-.12;
  col=mix(col,mix(vec3(.40,.41,.15),vec3(.60,.56,.20),grain(p*.12+so,6.))*(.75+.4*a),smoothstep(.64,.75,moss)*.66);
  if(vNumbers.y>0.){vec2 h=abs(vec2((float(k)+.5)*cell.x-vNumbers.y,(float(row)+.5)*cell.y-vNumbers.z))/vec2(19.,15.);float d=h.x+h.y+(roll(k,row,s+40u)-.5)*.7;
    if(d<1.)col=mix(vec3(.63,.55,.42),col,.3)*(.86+.26*a);else if(d<1.17&&a>.55)col=vec3(.16,.12,.10);}
  if(c>.992)col*=.6;
  A=col;
  float line=.34+.5*grain(vec2(u*.08,float(row)*2.3)+so,7.);
  INK=max(INK,pen(abs(lip-down),line)*.92);INK=max(INK,pen(min(l,r)*cell.x,.2+.34*roll(k,row,s+11u))*(.5+.35*a));INK=max(INK,clamp(1.-down/2.4,0.,1.)*.24);
  if(grain(vec2(u,v)*.5+so,8.)>.9)INK=max(INK,.3);
  TIP=vec2((b-.5)*.22,(a-.5)*.22-.06);
  if(vNumbers.w>0.&&p.y>vNumbers.w-1.2+(roll(k,99,s)-.5)*2.)discard;
}
// Sheets of copper with standing seams, gone green, with bare brown where rain runs.
void copper(vec2 p,uint s,vec2 so){
  float q=p.x/31.+roll(1,2,s);int k=int(floor(q));float f=q-float(k),d=min(f,1.-f)*31.,y=p.y+roll(k,3,s)*70.;int n=int(floor(y/62.));float e=min(y-float(n)*62.,float(n+1)*62.-y);
  vec3 c=mix(vec3(.24,.44,.36),vec3(.50,.71,.56),smoothstep(.28,.75,clouds(p*vec2(.03,.022)+so,3.,4)))*(.9+.2*roll(k,n,s));
  c*=.84+.32*clouds(p*vec2(.13,.012)+so,13.,3);
  float bare=clouds(p*vec2(.032,.034)+so,23.,4)+.1*(grain(p*.3+so,4.)-.5)+.09*smoothstep(5.,0.,d)+.06*smoothstep(8.,0.,e);
  c=mix(c,mix(vec3(.42,.24,.14),vec3(.58,.38,.22),grain(p*.15+so,3.)),smoothstep(.565,.61,bare)*.86);INK=(1.-smoothstep(0.,.012,abs(bare-.585)))*.34;
  A=c*(.92+.16*grain(p*.45+so,8.));
  INK=max(INK,pen(d,.55)*.9);INK=max(INK,pen(e,.4)*.6);if(d<3.2){TIP.x=f<.5?.55:-.55;A*=1.06;INK=max(INK,pen(3.2-d,.28)*.55);}
  if(vNumbers.w>0.&&p.y>vNumbers.w-.8)discard;
}
void planks(vec2 p,uint s,vec2 so){
  float w=vNumbers.x>0.?vNumbers.x:8.,q=p.x/w+roll(2,1,s);int k=int(floor(q));float f=q-float(k),r=roll(k,5,s),g=grain(vec2(p.x*1.1,p.y*.05+r*30.)+so,1.);
  A=vColor*(.78+.4*r)*(.86+.28*clouds(vec2(p.x*.35+r*20.,p.y*.03)+so,4.,2))*(.93+.14*g);INK=max(pen(min(f,1.-f)*w,.42)*.88,g>.8?.3:0.);TIP.x=(r-.5)*.18;
}
// Rubble in courses, greener toward the foot.
void rubble(vec2 p,uint s,vec2 so){
  float h=vNumbers.x>0.?vNumbers.x:8.5,w=h*1.75,v=p.y+(grain(p*.05+so,1.)-.5)*3.;int row=int(floor(v/h));float g=v/h-float(row);
  float q=(p.x+(grain(p*.1+so,2.)-.5)*2.)/w+roll(row,1,s)*7.;int k=int(floor(q));float f=q-float(k),l=side(k,row,s,.6),r=side(k+1,row,s,.6);
  if(f<l){k--;f+=1.;r=l;l=side(k,row,s,.6);}else if(f>1.+r){k++;f-=1.;l=r;r=side(k+1,row,s,.6);}
  float d=min(min(f-l,1.+r-f)*w,min(g,1.-g)*h),a=roll(k,row,s+2u),b=roll(k,row,s+5u);
  vec3 c=vColor*(.76+.42*a);if(b>.8)c*=vec3(1.04,.93,.82);if(b<.15)c*=vec3(.90,.97,1.06);c*=.8+.4*clouds(p*vec2(.02,.03)+so,3.,3);
  float damp=vNumbers.y>0.?smoothstep(vNumbers.y*.45,vNumbers.y,p.y):0.;c=mix(c,vec3(.40,.42,.20),smoothstep(.52,.66,clouds(p*vec2(.04,.05)+so,6.,3)+damp*.16)*.5);
  A=c;INK=pen(d,.35+.4*grain(p*.09+so,9.))*.82;TIP=vec2(a-.5,roll(k,row,s+3u)-.5)*.35;
}
// Cracked rock in slanting beds.
void crag(vec2 p,uint s){
  float v=p.y+p.x*.16+(grain(p*.03,5.)-.5)*16.,bed=v/13.;int i=int(floor(bed));float g=bed-float(i),d=min(g,1.-g)*13.;
  vec3 c=vColor*(.80+.34*roll(i,77,1u))*(.74+.5*clouds(p*vec2(.035,.05),31.,4))*(.88+.24*grain(p*vec2(.35,.10),3.));
  A=mix(c,vec3(.43,.45,.19),smoothstep(.50,.64,clouds(p*vec2(.03,.04)+7.,9.,3)+vNumbers.x*.16-.03)*.6);
  float q=grain(vec2(p.x*.11+grain(vec2(p.y*.07,3.),2.)*2.4,p.y*.022),12.);
  INK=max(pen(d,.30+.5*grain(vec2(p.x*.06,float(i)*3.),8.))*(grain(vec2(p.x*.045,float(i)*5.1),9.)>.45?.62:.06),abs(q-.5)<.02?.7:0.);
  TIP=vec2((grain(p*vec2(.10,.05),14.)-.5),(grain(p*vec2(.05,.12),15.)-.5)*.8);
}
// Old bronze in chased bands, green where the rain stays.
void bronzed(vec2 p,uint s){
  float w=vNumbers.x,f=w>0.?fract(p.x/w):.5,d=w>0.?min(f,1.-f)*w:9.,old=clouds(p*vec2(.035,.05),3.,4)+.12*(grain(p*.35,4.)-.5);
  A=mix(vColor*(.8+.4*grain(p*.12,5.)),vec3(.30,.47,.39)*(.85+.3*grain(p*.2,6.)),smoothstep(.46,.60,old)*.85);
  if(w>0.){INK=max(pen(d,.7)*.9,pen(abs(d-2.6),.4)*.6);float z=abs(fract(p.x/w*3.)-.5)*2.,row=abs(p.y/vNumbers.y-.5)*vNumbers.y;INK=max(INK,pen(abs(row-3.-z*5.),.55)*.7*step(3.2,d));TIP.x=(f<.5?1.:-1.)*smoothstep(4.,1.,d)*.6;}
}
float stroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
float figure(vec2 p,float h){
  float d=abs(length(p+vec2(0.,h*.86))-h*.13);d=min(d,stroke(p,vec2(0.,-h*.73),vec2(0.,-h*.32)));
  for(int i=-1;i<2;i+=2){float s=float(i);d=min(d,min(stroke(p,vec2(0.,-h*.32),vec2(s*h*.17,0.)),stroke(p,vec2(0.,-h*.62),vec2(s*h*.24,-h*.43))));}
  return d;
}
void main(){
  vec2 p=vAt;uint s=vIds.w;vec2 so=vec2(float(s%977u)*3.1,float(s%613u)*2.7);int mat=int(vIds.x&255u);A=vColor;INK=0.;SHINE=0.;TIP=vec2(0.);
  if(mat==SLATE||mat==CLAY||mat==SHINGLE)tiles(mat,p,s,so);
  else if(mat==COPPER)copper(p,s,so);
  else if(mat==WOOD)planks(p,s,so);
  else if(mat==STONE)rubble(p,s,so);
  else if(mat==PLASTER){
    A*=.84+.3*clouds(p*vec2(.03,.04)+so,3.,4);float e=clouds(p*vec2(.045,.05)+so,14.,3);
    if(e>.62){int row=int(floor(p.y/7.));float q=p.x/12.+float(row&1)*.5;int k=int(floor(q));float f=q-float(k),g=p.y/7.-float(row);A=mix(A,vec3(.60,.50,.38)*(.8+.4*roll(k,row,s)),.85);INK=pen(min(min(f,1.-f)*12.,min(g,1.-g)*7.),.4)*.75;}
    else if(e>.613)INK=.6;
    A*=.9+.18*clouds(p*vec2(.2,.02)+so,9.,2);
  }else if(mat==CLIFF)crag(p,s);else if(mat==BRONZE)bronzed(p,s);else if(mat==WINDOW){
    vec2 size=vNumbers.yz,q=p/size,m=min(q,1.-q)*size;float d=min(m.x,m.y);
    if(d<1.5)INK=pen(1.5-d,.4)*.8;
    else{bool bar=abs(q.x-.5)*size.x<.65||abs(q.y-.45)*size.y<.65;A=bar?A*.7:mix(vec3(.13,.14,.17),vec3(.26,.31,.36),smoothstep(.9,.2,q.x+q.y*.7-.2));
      vec2 c=q-vec2(.5,.62);SHINE=vNumbers.x*(bar?.25:.72+.4*exp(-8.*dot(c,c)));if(vNumbers.x>1.5)SHINE=2.+exp(-26.*dot(c,c));}
  }else if(mat==DOOR){
    float w=vNumbers.y,x=p.x-w*.5,r=w*.5,d=p.y<r*.7?r-length(vec2(x,(r*.7-p.y)*1.42)):r-abs(x);if(d<0.)discard;
    if(d<1.6){A=vec3(.66,.57,.43);INK=pen(1.6-d,.4);}else{float q=p.x/3.2;A*=.8+.4*roll(int(floor(q)),4,s);INK=fract(q)<.2?.6:0.;}
  }else if(mat==CLOTH){
    float w=vNumbers.x;if(w>0.&&(int(floor(p.x/w+.25))&1)==1)A=vColor2;
    float f=grain(p*vec2(.13,.02)+so,1.);A*=(.82+.28*f)*(.92+.14*clouds(p*.05+so,2.,3));TIP.x=(grain(p*vec2(.13,.02)+so+vec2(.4,0.),1.)-f)*2.2;if(f>.7&&f<.735)INK=.3;
    if(vNumbers.y>0.&&p.y>vNumbers.y-2.6+1.9*abs(sin(p.x*.42)))discard;
  }else if(mat==BLOCK){A*=(.84+.26*roll(3,1,s))*(.86+.28*clouds(p*.12+so,1.,3));if(grain(p*.7+so,2.)>.86)INK=.32;
  }else if(mat==CHALK){float d=min(figure(p-vec2(-7.,17.),32.),figure(p-vec2(9.,17.),14.)),w=grain(p*.9,3.);if(d>.6+.3*w||w<.36)discard;
  }else if(mat==HOLE){
    float r=length(p)+9.*(clouds(p*.09+so,3.,3)-.5),R=vNumbers.x,b=length(p-vec2(22.,-38.))-44.,t=(b+8.5)/17.;if(r>R)discard;
    if(abs(b)<8.5&&r<R-1.5){A=mix(vec3(.30,.33,.20),vec3(.55,.52,.31),sin(t*3.14))*(.8+.4*clouds(p*.1,5.,3));TIP.x=(t-.5)*1.4;INK=abs(abs(b)-8.5)<.8?.95:abs(abs(t-.5)-.27)<.03?.5:0.;}
    else{A=vec3(.46,.35,.23)*(.7+.6*grain(p*.3,6.));INK=r>R-1.?.6:0.;}
  }else if(mat==WATER){
    if(vNumbers.x>0.){float w=vNumbers.x-abs(p.x)+(grain(p*.09+so,4.)-.5)*5.;if(w<0.)discard;A=mix(A*1.35,A*.72,smoothstep(0.,vNumbers.x*.7,w));float f=grain(vec2(p.x*.16,p.y*.021)+so,6.);A=mix(A,vec3(.62,.72,.70),smoothstep(.70,.78,f)*.55);INK=max(pen(w,.9)*.85,pen(abs(w-4.),.3)*.45*step(.4,grain(vec2(p.y*.05,2.),3.)));}
    A*=.8+.4*clouds(p*vec2(.05,.09)+so,1.,3);if(vNumbers.x<=0.&&sin(p.y*.7+4.*grain(p*.08+so,2.))>.95)A=mix(A,vec3(.80,.88,.88),.6);
  }else if(mat==FLAG){
    float w=19.;vec2 q=p+(vec2(grain(p*.05+so,1.),grain(p*.05+so,2.))-.5)*5.;int row=int(floor(q.y/w));float t=q.x/(w*1.2)+float(row&1)*.5;int k=int(floor(t));float f=t-float(k),g=q.y/w-float(row),r=roll(k,row,s);
    vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<(vNumbers.x>50.?4.+(r-.4)*14.:1.2))discard;
    float d=min(min(f,1.-f)*w*1.2,min(g,1.-g)*w);A*=(.8+.3*r)*(.84+.32*clouds(p*.06+so,2.,3));if(d<1.2&&grain(p*.1+so,4.)>.55)A=vec3(.42,.44,.20);INK=pen(d,.5)*.7;TIP.x=(r-.5)*.15;
  }else if(mat==SOIL){
    vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<2.2*grain(p*.2+so,3.))discard;
    float f=fract(p.y/9.);TIP.y=(f-.5)*1.1;A*=(.7+.55*clouds(p*.1+so,1.,3))*(.82+.36*(1.-abs(f-.5)*2.));if(grain(p*.6+so,2.)>.84)INK=.38;
  }else if(mat==GLOW)SHINE=vNumbers.x>0.?2.6:1.5;
  else if(mat!=DARK){A*=.85+.3*grain(p*.2+so,1.);if(grain(p*vec2(1.3,.3)+so,2.)>.88)INK=.28;}
  // Painted wood has a mark of its own: below zero, so that it is never taken for a light.
  if(vNumbers.w>0.&&(mat==WOOD||mat==DOOR)){SHINE=-1.;INK*=.5;A=mix(A,vColor,.55);}
  bool lies=(vIds.x&256u)!=0u;vec3 across=cross(vNormal,vAlong);
  oColor=vec4(A,INK);oNormal=vec4(normalize(vNormal+vAlong*TIP.x+across*TIP.y),SHINE);oPlace=lies?vec4(vPlace.z,1.,0.,1.):vec4(vPlace.z,float(vIds.y),float(vIds.z),2.);
}`

/** The same faces for the parchment style: thin lines that follow the roofs, and hardly any colour. */
export const facePaper=head+tools+faceIn+outputs+kinds+surface+`
float line(float q,float w){return abs(q-floor(q)-.5)*w;}
void main(){
  vec2 p=vAt;uint s=vIds.w;vec2 so=vec2(float(s%977u)*3.1,float(s%613u)*2.7);int mat=int(vIds.x&255u);A=vColor;INK=0.;SHINE=0.;
  if(mat==SLATE||mat==CLAY||mat==SHINGLE){float q=(p.x+(grain(p*vec2(.05,.06)+so,3.)-.5)*2.2)/7.5;int k=int(floor(q));INK=pen(line(q,7.5),.42)*(grain(vec2(p.y*.05+roll(k,1,s)*50.,float(k)*3.3),2.)>.24?.72:.12);A*=(.9+.22*clouds(p*.02+so,5.,3))*(.96+.08*roll(k,2,s));}
  else if(mat==COPPER){INK=pen(line(p.x/16.,16.),.4)*.6;A*=.92+.2*clouds(p*.02+so,5.,3);}
  else if(mat==WOOD){float w=vNumbers.x>0.?vNumbers.x:8.;INK=pen(line(p.x/w+roll(2,1,s),w),.3)*.5;}
  else if(mat==STONE){float h=vNumbers.x>0.?vNumbers.x:8.5,q=(p.y+(grain(p*.05+so,1.)-.5)*3.)/h,g=fract(q);INK=pen(min(g,1.-g)*h,.3)*(grain(vec2(p.x*.07,floor(q)*3.1)+so,4.)>.35?.55:0.);A*=.94+.1*clouds(p*.03,3.,3);}
  else if(mat==WINDOW){vec2 m=min(p,vNumbers.yz-p);float d=min(m.x,m.y);if(d<1.5)INK=pen(1.5-d,.4)*.8;else A=vec3(.42,.31,.22);}
  else if(mat==DOOR){float w=vNumbers.y,x=p.x-w*.5,r=w*.5;if((p.y<r*.7?r-length(vec2(x,(r*.7-p.y)*1.42)):r-abs(x))<0.)discard;if(vNumbers.w<=0.)A=vec3(.50,.38,.27);}
  else if(mat==CLOTH){if(vNumbers.y>0.&&p.y>vNumbers.y-2.6+1.9*abs(sin(p.x*.42)))discard;float w=vNumbers.x;if(w>0.&&(int(floor(p.x/w+.25))&1)==1)A=vColor2;SHINE=-1.;}
  else if(mat==WATER){A=vec3(.74,.76,.68);if(vNumbers.x>0.){float w=vNumbers.x-abs(p.x)+(grain(p*.09+so,4.)-.5)*5.;if(w<0.)discard;INK=max(pen(w,.8)*.9,pen(abs(w-3.5),.35)*.55);if(grain(vec2(p.x*.5,p.y*.02)+so,6.)>.80)INK=max(INK,.4);}}
  else if(mat==CHALK||mat==HOLE)discard;
  else if(mat==FLAG){vec2 q=p+(vec2(grain(p*.05+so,1.),grain(p*.05+so,2.))-.5)*5.;float t=q.x/22.8+float(int(floor(q.y/19.))&1)*.5,f=fract(t),g=fract(q.y/19.);vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<1.2)discard;INK=pen(min(min(f,1.-f)*22.8,min(g,1.-g)*19.),.5)*.35;}
  else if(mat==SOIL){vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<2.2*grain(p*.2+so,3.))discard;A=vec3(.80,.70,.52);INK=pen(line(p.y/9.,9.),.35)*.5;}
  else if(mat==CLIFF){float q=p.x*.16+(grain(p.yx*vec2(.05,.02),3.)-.5)*1.6;INK=pen(line(q,1.)/.16,.45)*(grain(vec2(p.y*.06,floor(q)*2.1),2.)>.42?.62:0.);A*=.94+.1*clouds(p*.03,3.,3);}
  else if(mat==BRONZE){float w=vNumbers.x;A=vec3(.70,.60,.42);if(w>0.){INK=pen(abs(fract(p.x/w)-.5)*w,.5)*.7;}}
  else if(mat==DARK)A=vColor*.5+vec3(.22,.15,.10);
  if(vNumbers.w>0.&&(mat==WOOD||mat==DOOR)){SHINE=-1.;INK*=.5;}
  bool lies=(vIds.x&256u)!=0u;oColor=vec4(A,INK);oNormal=vec4(vNormal,SHINE);oPlace=lies?vec4(vPlace.z,1.,0.,1.):vec4(vPlace.z,float(vIds.y),float(vIds.z),2.);
}`

export const ballVertex=head+place+`
layout(location=0) in vec3 aPlace;layout(location=1) in vec3 aSize;layout(location=2) in vec2 aShape;layout(location=3) in vec4 aColor;layout(location=4) in uvec4 aIds;
flat out vec3 vCentre;flat out vec3 vSize;flat out vec2 vShape;flat out vec3 vColor;flat out uvec4 vIds;out vec2 vAt;
void main(){vCentre=aPlace;vSize=aSize;vShape=aShape;vColor=aColor.rgb;vIds=aIds;
  int i=gl_VertexID&3;vec2 c=vec2(i==1||i==2?1.:-1.,i>1?1.:-1.);vAt=c*(max(aSize.x,aSize.y)+uLean*aSize.z)*1.25;
  gl_Position=onScreen(aPlace)+vec4(vAt/uView.zw*2.,0.,0.);}`
const ballIn=`flat in vec3 vCentre;flat in vec3 vSize;flat in vec2 vShape;flat in vec3 vColor;flat in uvec4 vIds;in vec2 vAt;
`
// Where the line of sight meets the egg: a quadratic in the height above its middle.
const meet=`
uniform float uLean;
bool meet(float swell,out float z,out vec3 n){
  float c=cos(vShape.x),s=sin(vShape.x);vec3 r=vSize*swell;z=0.;n=vec3(0.,0.,1.);
  vec3 a=vec3((vAt.x*c+vAt.y*s)/r.x,(-vAt.x*s+vAt.y*c)/r.y,0.),b=vec3(uLean*s/r.x,uLean*c/r.y,1./r.z);
  float A=dot(b,b),B=dot(a,b),D=B*B-A*(dot(a,a)-1.);if(D<0.)return false;
  z=(-B+sqrt(D))/A;vec3 q=(a+b*z)/r;n=normalize(vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z));return true;}
`
export const ballHeight=head+ballIn+meet+`out vec4 o;void main(){float z;vec3 n;if(!meet(1.,z,n))discard;o=vec4(vCentre.z+z);gl_FragDepth=.5-(vCentre.z+z)/8192.;}`
export const ballPaint=(paper:boolean)=>head+tools+ballIn+meet+outputs+kinds+`
const bool PAPER=${paper};void main(){
  float so=float(vIds.w%97u),a=atan(vAt.y,vAt.x),swell=1.+vShape.y*((grain(vec2(a*2.2+7.,so),1.)-.5)*2.+.7*(grain(vec2(a*5.5+20.,so),2.)-.5)*2.);
  float z;vec3 n;if(!meet(swell,z,n))discard;
  vec2 p=vec2(vCentre.x,vCentre.y-uLean*vCentre.z)+vAt;vec3 c=vColor;float ink=0.;int mat=int(vIds.x&255u);bool leaf=mat==LEAF;
  if(leaf&&PAPER){c*=.94+.1*grain(p*.42,so);if(n.x+n.y>.55&&grain(vec2((p.x+p.y)*.5,(p.x-p.y)*.06),so)>.58)ink=.5;}
  else if(mat==ROCK){
    vec2 q=vec2(p.x*.9+p.y*.5,p.y*.9-p.x*.4);float t=grain(q*vec2(.06,.02),so)*5.,f=floor(t)/5.;n.x+=(f-.5)*1.1;n.y+=(grain(q*vec2(.03,.05),so+2.)-.5)*.9;c*=.76+.45*clouds(p*.05,so,3);
    if(fract(t)<.1)ink=.75;if(grain(p*vec2(.4,.1),so+3.)>.86)ink=max(ink,.35);if(!PAPER)c=mix(c,vec3(.42,.44,.18),smoothstep(.55,.66,clouds(p*.035,9.,3))*.55);
  }else if(leaf){float t=grain(p*.42,so),t2=grain(p*.16,so+1.),l=grain(p*.62,so+4.);c*=.70+.42*t+.22*t2;if(l>.70&&l<.79)ink=.55;n+=vec3((t-.5)*1.3,(t2-.5)*.9,0.);}
  else{c*=.86+.28*grain(p*.3,so);if(mat==FUR&&(vIds.w&1u)==1u&&grain(vec2((vAt.x*cos(vShape.x)+vAt.y*sin(vShape.x))*.55,so),so)>.52)c*=.62;}
  oColor=vec4(c,ink);oNormal=vec4(normalize(n),0.);oPlace=vec4(vCentre.z+z,float(vIds.y),float(vIds.z),leaf?3.:2.);gl_FragDepth=.5-(vCentre.z+z)/8192.;
}`

export const groundVertex=head+place+`
uniform sampler2D uGround;uniform vec4 uGrid;uniform ivec4 uCells;uniform int uStride;out vec3 vPlace;out vec3 vNormal;out vec2 vMask;
float up(ivec2 c){return texelFetch(uGround,clamp(c,ivec2(0),uCells.zw-1),0).r;}
void main(){ivec2 c=min(ivec2(uCells.x+(gl_VertexID>>1)*uStride,uCells.y+(gl_InstanceID+(gl_VertexID&1))*uStride),uCells.zw-1);vec2 p=uGrid.xy+vec2(c)*uGrid.z;
  vPlace=vec3(p,up(c));vNormal=vec3(clamp(vec2(up(c-ivec2(1,0))-up(c+ivec2(1,0)),up(c-ivec2(0,1))-up(c+ivec2(0,1)))/(2.*uGrid.z),-.5,.5),1.);vMask=(vec2(c)+.5)/vec2(uCells.zw);gl_Position=onScreen(vPlace);}`
export const groundHeight=head+`in vec3 vPlace;out vec4 o;void main(){o=vec4(vPlace.z);}`
const landIn=crops.map((c,i)=>`const int ${c.toUpperCase()}=${i};`).join('')+`
uniform sampler2D uMask,uCrops;uniform highp usampler2D uFields;uniform vec4 uGrid;
// The field at a place: its crop or -1, then the place along and across its rows, and its seed.
int worked(vec2 p,float wide,out vec2 at,out float seed){
  ivec2 c=ivec2(floor((p+(vec2(grain(p*.13,31.),grain(p*.13,32.))-.5)*5.-uGrid.xy)/uGrid.z+.5));uint n=texelFetch(uFields,clamp(c,ivec2(0),textureSize(uFields,0)-1),0).r;at=vec2(0.);seed=0.;if(n==0u)return -1;
  vec4 f=texelFetch(uCrops,ivec2(int(n)-1,0),0);seed=f.w;at=vec2(p.x*f.y+p.y*f.z,p.y*f.y-p.x*f.z);at.y+=(grain(vec2(at.x*.012,seed),3.)-.5)*7.;return int(f.x);}
// The line where one kind of land ends.
float bank(vec2 p,int crop){vec2 at;float s,r=0.,d=max(1.1,uPixel*.6);for(int k=0;k<4;k++)if(worked(p+d*vec2(k<2?float(k*2-1):0.,k<2?0.:float(k*2-5)),0.,at,s)!=crop)r=.9;return r;}
`
export const groundPaint=head+tools+outputs+landIn+`
in vec3 vPlace;in vec3 vNormal;in vec2 vMask;
void main(){
  vec2 p=vPlace.xy,mask=textureLod(uMask,vMask,0.).rg;vec3 n=vNormal;float ink=0.;
  float wide=clouds(p*.011,1.,4),mid=clouds(p*.05,2.,3),fine=grain(p*.33,3.);
  float paved=smoothstep(.42,.60,mask.r+(mid-.5)*.55+(fine-.5)*.16),green=smoothstep(.44,.60,mask.g+(wide-.5)*.75+(mid-.5)*.42+(fine-.5)*.12);
  // Trodden earth with pebbles.
  vec3 earth=mix(vec3(.60,.43,.24),vec3(.80,.62,.36),smoothstep(.25,.75,wide*.55+mid*.45))*(.93+.14*fine);
  {ivec2 g=ivec2(floor(p/7.));if(roll(g.x,g.y,41u)>.8){vec2 d=p-(vec2(g)+.3+.4*vec2(roll(g.x,g.y,42u),roll(g.x,g.y,43u)))*7.;float r=.8+1.5*roll(g.x,g.y,44u),l=length(d*vec2(1.,1.25));if(l<r){earth=vec3(.74,.64,.47)*(.8+.4*roll(g.x,g.y,45u));n.xy+=d/r*.5;}ink=pen(abs(l-r),.32)*.75*(1.-paved);}
   float t=grain(vec2(p.x*.035+mid*2.,p.y*.24),6.);ink=max(ink,.24*(1.-paved)*(1.-green)*smoothstep(.79,.84,t));}
  // Grass in tufts of three blades.
  vec3 turf=mix(vec3(.36,.37,.13),vec3(.66,.59,.24),smoothstep(.25,.75,mid*.55+grain(p*.018,7.)*.45));
  if(green>0.&&paved<1.)for(int layer=0;layer<2;layer++){float c=layer==0?7.:10.;vec2 q=p+float(layer)*vec2(3.3,5.1);ivec2 g=ivec2(floor(q/c));
    for(int j=0;j<2;j++){ivec2 e=g+ivec2(0,j);uint s=uint(50+layer*8);float r=roll(e.x,e.y,s);if(r<.45)continue;
      vec2 foot=(vec2(e)+vec2(.3+.4*roll(e.x,e.y,s+1u),roll(e.x,e.y,s+2u)*.8))*c;float t=(foot.y-q.y)/(c*(.5+.6*r));if(t<0.||t>1.)continue;float bend=(roll(e.x,e.y,s+3u)-.5)*4.;
      for(int b=-1;b<2;b++){float d=abs(q.x-foot.x-float(b)*(1.+1.5*t)-bend*t*t);turf=mix(turf,b==0?vec3(.68,.64,.27):vec3(.27,.29,.10),pen(d,.62*(1.-t))*.65);}}}
  turf*=.9+.2*fine;if(grain(p*.21,8.)>.85)turf=mix(turf,vec3(.80,.68,.36),.35);
  vec2 at;float seed;int crop=worked(p,wide,at,seed);
  if(crop>=0){
    ink=0.;green=1.;
    if(crop==PLOUGH){float f=fract(at.y/8.5);turf=mix(vec3(.40,.27,.16),vec3(.60,.43,.26),1.-abs(f-.45)*2.)*(.86+.28*fine);n.y+=(f-.5)*.9;ink=f<.12?.4:0.;}
    else if(crop==CORN){float q=at.y/5.5,k=floor(q),f=q-k,t=grain(vec2(at.x*.55,k*4.3+seed),4.);turf=mix(vec3(.66,.50,.20),vec3(.90,.74,.36),.35*mid+.65*t)*(.84+.2*f);ink=f<.16&&t>.35?.42:t>.8?.3:0.;if(abs(fract(q*.055)-.5)<.028)turf*=.72;}
    else if(crop==GREENS){float q=at.y/12.;int k=int(floor(q));float f=q-float(k),u=at.x/9.+roll(k,3,uint(seed));int j=int(floor(u));vec2 d=vec2((u-float(j)-.5)*9.,(f-.5)*12.);float l=length(d),r=3.2+1.6*roll(j,k,uint(seed));
      turf=vec3(.47,.33,.20)*(.85+.3*fine);if(l<r){turf=mix(vec3(.34,.44,.20),vec3(.56,.58,.28),roll(k/5,3,uint(seed)))*(.8+.4*(1.-l/r));n.xy+=d/vec2(8.,11.);}ink=pen(abs(l-r),.35)*.75;}
    else if(crop==MEADOW){float q=at.y/24.,k=floor(q);turf=mix(turf,mod(k,2.)>.5?vec3(.76,.70,.36):vec3(.66,.64,.30),.72);if(abs(q-k-.5)*24.>10.5&&grain(vec2(at.x*.12,k*3.+seed),5.)>.5)ink=.3;}
    else if(crop==WATER){float f=grain(vec2(at.x*.021,at.y*.16),6.);turf=mix(vec3(.24,.37,.40),vec3(.35,.51,.52),wide)*(.88+.24*mid);turf=mix(turf,vec3(.62,.72,.70),smoothstep(.70,.78,f)*.55);n=vec3(0.,0.,1.);ink=bank(p,crop);}
    else if(crop==SNOW){turf=vec3(.90,.93,.95)*(.86+.18*mid);if(grain(vec2(at.x*.05,at.y*.2),6.)>.8)ink=.12;}
    else if(grain(p*.45,seed)>.86)turf=mix(turf,roll(int(p.x*.3),int(p.y*.3),9u)>.5?vec3(.92,.86,.62):vec3(.80,.44,.34),.8);
  }
  vec3 c=mix(earth,turf,green);if(crop>=0)paved=0.;float edge=abs(green-.5);if(edge<.5&&grain(p*.5,9.)>.6)ink=max(ink,(.5-edge)*.5*(1.-paved));
  // Cobbles: each belongs to the nearest of a scatter of points.
  if(paved>.01){
    float size=7.4;vec2 q=p/size*vec2(1.,1.12)+(vec2(mid,wide)-.5)*.6;ivec2 g=ivec2(floor(q)),best=g;float d1=9.,d2=9.;vec2 off=vec2(0.);
    for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 e=g+ivec2(i,j);uint w=stir(uint(e.x)+stir(uint(e.y)+61u));
      vec2 d=q-vec2(e)-.5-(vec2(float(w&1023u),float((w>>10)&1023u))/1023.-.5)*vec2(.82,.72)-vec2((e.y&1)==1?.25:-.25,0.);float l=length(d)-.1*float(w>>20)/4095.;
      if(l<d1){d2=d1;d1=l;best=e;off=d;}else d2=min(d2,l);}
    float rim=(d2-d1)*size*.5,a=roll(best.x,best.y,64u),b=roll(best.x,best.y,65u),t=roll(best.x,best.y,66u);
    vec3 st=mix(vec3(.66,.58,.46),vec3(.79,.71,.57),a);if(b>.82)st*=vec3(.90,.95,1.04);if(b<.14)st*=vec3(1.,.92,.82);if(t>.93)st*=.78;st*=(.84+.32*clouds(p*.008,10.,4))*(.95+.1*fine);
    float gap=(.4+.55*grain(p*.05,11.))*.62;vec3 joint=mix(vec3(.36,.28,.19),vec3(.42,.43,.17),smoothstep(.62,.80,(wide+mid)*.5));float line;
    if(t<.012+.05*smoothstep(.6,.85,wide)){st=vec3(.50,.38,.23)*(.8+.3*fine);line=pen(rim,.5)*.6;}
    else{st*=.86+.16*clamp(rim/3.,0.,1.);line=pen(rim,gap)*(.5+.32*grain(p*.04,12.));if(rim<gap+.5)st=mix(st,joint,.5);n.xy+=off*.42*paved;}
    c=mix(c,st,paved);ink=max(ink*(1.-paved),line*paved);
  }
  oColor=vec4(c,ink);oNormal=vec4(normalize(n),0.);oPlace=vec4(vPlace.z,1.,0.,1.);
}`

export const groundPaper=head+tools+outputs+landIn+`
in vec3 vPlace;in vec3 vNormal;in vec2 vMask;
void main(){
  vec2 p=vPlace.xy,mask=textureLod(uMask,vMask,0.).rg;float ink=0.,wide=clouds(p*.011,1.,4),mid=clouds(p*.05,2.,3),fine=grain(p*.33,3.);
  float paved=smoothstep(.42,.60,mask.r+(mid-.5)*.55+(fine-.5)*.16),green=smoothstep(.44,.60,mask.g+(wide-.5)*.75+(mid-.5)*.42+(fine-.5)*.12);
  vec3 c=mix(vec3(.945,.885,.755),mix(vec3(.83,.78,.58),vec3(.75,.71,.49),mid),green*(.55+.35*wide)*(1.-paved));c=mix(c,vec3(.88,.80,.63),(1.-green)*(1.-paved)*.35)*(.96+.07*mid);
  ivec2 g=ivec2(floor(p/26.));float r=roll(g.x,g.y,5u);vec2 d=p-(vec2(g)+.2+.6*vec2(roll(g.x,g.y,6u),roll(g.x,g.y,7u)))*26.;
  if(green>.5&&paved<.3){if(r>.62&&d.y<0.&&d.y>-7.)for(int i=-1;i<2;i++)ink=max(ink,pen(abs(d.x-float(i)*(2.2-d.y*.257)),.4)*.6);}
  else if(paved>.5&&r>.86)ink=pen(abs(length(d*vec2(1.,1.5))-2.2),.35)*.45;
  vec2 at;float seed;int crop=worked(p,wide,at,seed);
  if(crop==WATER){c=vec3(.74,.76,.68);ink=max(bank(p,crop),grain(vec2(at.x*.02,at.y*.5),6.)>.80?.4:0.);}
  else if(crop==SNOW)c=vec3(.95,.93,.88);
  else if(crop>=0&&crop!=FLOWERS){
    float w=crop==PLOUGH?9.:crop==CORN?7.:crop==GREENS?12.:20.,q=at.y/w;c=crop==PLOUGH?vec3(.80,.70,.52):crop==CORN?vec3(.90,.80,.54):crop==GREENS?vec3(.78,.76,.52):vec3(.88,.83,.61);
    ink=pen(abs(fract(q)-.5)*w,.38)*(grain(vec2(at.x*(crop==CORN?.3:.05),floor(q)*3.+seed),4.)>.35?.5:.05);
  }else if(mask.g>.9&&vNormal.x*vNormal.x+vNormal.y*vNormal.y>.0009){float t=grain(vec2((p.x*cos((wide*9.+p.x*.004)*.12)+p.y*.25)*.22,p.y*.018),9.);if(t>.8&&mid>.5)ink=max(ink,.42*smoothstep(.80,.86,t));}
  oColor=vec4(c,ink);oNormal=vec4(normalize(vNormal),0.);oPlace=vec4(vPlace.z,1.,0.,1.);
}`

export const sheetVertex=head+`void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`
/** Softens the height map in one direction. What lies below its soft surroundings sees less of the sky. */
export const soften=head+`uniform sampler2D uFrom;uniform vec2 uStep;uniform float uLod;out vec4 o;
void main(){vec2 size=vec2(textureSize(uFrom,int(uLod))),p=gl_FragCoord.xy/size;float r=0.,t=0.;
  for(int i=-12;i<13;i++){float w=exp(-float(i*i)/40.5);r+=w*textureLod(uFrom,p+uStep*float(i)/size,uLod).r;t+=w;}o=vec4(r/t);}`

/** The light of one lamp on whatever stands in its reach. All lamps are added up before the picture is finished. */
export const lampVertex=head+place+`
layout(location=0) in vec4 aLamp;layout(location=1) in float aPower;flat out vec4 vLamp;flat out float vPower;
void main(){vLamp=aLamp;vPower=aPower;vec2 c=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1)*aLamp.w*vec2(1.,1.09);gl_Position=onScreen(aLamp.xyz)+vec4(c/uView.zw*2.,0.,0.);gl_Position.z=0.;}`
const heights=`uniform sampler2D uHeight;uniform vec4 uWorld;
float heightAt(vec2 p){return textureLod(uHeight,(p-uWorld.xy)*uWorld.zw,0.).r;}
`
export const lampPaint=head+place+heights+`
uniform sampler2D uNormal,uPlace;uniform vec2 uCell;flat in vec4 vLamp;flat in float vPower;out vec4 o;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);float z=texelFetch(uPlace,q,0).x;vec2 at=uView.xy+(vec2(q)+.5)*uCell;vec3 P=vec3(at.x,at.y+uLean*z,z),d=vLamp.xyz-P;float dd=dot(d,d);if(dd>vLamp.w*vLamp.w)discard;
  float l=sqrt(dd)+.001,f=1.-l/vLamp.w;f*=f*vPower*2.1/(1.+dd*.00042)*clamp(dot(texelFetch(uNormal,q,0).xyz,d)/l*.75+.25,0.,1.);if(f<.004)discard;
  float free=1.;for(int k=1;k<7;k++){vec3 m=P+d*float(k)*.131;free=min(free,1.-clamp((heightAt(m.xy)-m.z-5.)/9.,0.,1.));}
  o=vec4(f*free);}`

/** What shines by night, softened: this lies as a glow over the whole town. */
export const shine=head+`uniform sampler2D uFrom;uniform vec2 uStep;uniform float uWide;uniform bool uFirst;out vec4 o;
void main(){vec2 size=vec2(textureSize(uFrom,0)),p=gl_FragCoord.xy/size;vec3 r=vec3(0.);float t=0.;int n=int(ceil(uWide*2.6));
  for(int i=-n;i<=n;i++){float w=exp(-float(i*i)/(2.*uWide*uWide));vec3 c=textureLod(uFrom,p+uStep*float(i)/size,0.).rgb;if(uFirst)c*=clamp((c.r-c.b)*1.5-.235,0.,1.);r+=w*c;t+=w;}o=vec4(r/t,1.);}`

/** Wisps of smoke that all drift with one wind. */
export const smokeVertex=head+`
layout(location=0) in vec4 aWisp;layout(location=1) in float aRank;uniform vec4 uView;uniform float uShare;out vec2 vAt;flat out vec4 vWisp;
void main(){vWisp=aWisp;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1),lo=aWisp.xy-vec2(30.,aWisp.w),hi=aWisp.xy+vec2(aWisp.w+30.,0.);vAt=mix(lo,hi,c);vec2 q=(vAt-uView.xy)/uView.zw*2.-1.;gl_Position=aRank<uShare?vec4(q.x,-q.y,0.,1.):vec4(2.,2.,2.,1.);}`
export const smokePaint=(night:boolean)=>head+tools+`
in vec2 vAt;flat in vec4 vWisp;out vec4 o;
void main(){vec2 p=vAt;vec4 w=vWisp;float t=(w.y-p.y)/w.w;
  float x=p.x-w.x-pow(t,1.25)*w.w*.62-sin(w.z+t*7.)*6.5*t,r=2.6+11.*pow(t,1.1),body=exp(-x*x/(r*r))*pow(1.-t,.8),away=(1.2+8.*pow(t,1.1));
  float curl=max(pen(abs(x-away*(.8+.3*sin(t*20.+w.z+1.))),.5),pen(abs(x+away*(.8+.3*sin(t*20.+w.z-1.))),.5))*(1.-t);
  float a=body*(.4+.9*(clouds(p*.04,12.,3)-.2));${night?'o=vec4(.70,.73,.83,clamp(a*.98+curl*.5,0.,.8));':'o=vec4(.92,.88,.81,clamp(a*.36+curl*.05,0.,.8));'}}`

/** Puts ink, sun or lamps and the last colour over what the other shaders laid down. */
export const finish=(samples:number,style:Style)=>head+tools+heights+`
const float LEAN=${LEAN};const int SS=${samples};const bool NIGHT=${style==='night'},PAPER=${style==='parchment'};
uniform sampler2D uColor,uNormal,uPlace,uSky,uLamps,uNear,uWide;uniform vec4 uTile,uGlow;uniform float uScale,uTall,uShine;uniform int uPad;uniform ivec3 uAt;
out vec4 o;
// Walks toward the sun over the roofs. The further away the edge that throws the shadow, the softer it is.
// The samples of a pixel start apart, which hides the length of the steps.
float sunny(vec3 p,vec2 dir,float rise,float start){
  // From far away the smaller copies of the height map are fine enough, and much faster to read.
  float hid=0.,s=start,apart=1./(uScale*float(SS)),lod=log2(max(1.,apart*float(textureSize(uHeight,0).x)*uWorld.z)),least=max(2.,apart);
  for(int i=0;i<72;i++){float ray=p.z+s*rise;if(s>330.||ray>uTall)break;hid=max(hid,(textureLod(uHeight,(p.xy+dir*s-uWorld.xy)*uWorld.zw,lod).r-ray)/(s*.085+1.6)+.5);if(hid>=1.)return 0.;s+=least+s*.022;}
  return 1.-hid;
}
vec3 paint(ivec2 at,vec2 screen,float start){
  // A hand does not draw straight: look a little beside the place.
  vec2 bend=(vec2(grain(screen*.030,1.),grain(screen*.030,3.))-.5)*2.+(vec2(grain(screen*.11,2.),grain(screen*.11,4.))-.5)*1.2,sp=screen+bend;
  float S=uScale*float(SS);ivec2 q=at+ivec2(round(bend*S));
  vec4 place=texelFetch(uPlace,q,0),laid=texelFetch(uColor,q,0),nor=texelFetch(uNormal,q,0);int kind=int(place.w);
  float press=grain(sp*.035,5.)*.6+grain(sp*.13,6.)*.4,wide=max((PAPER?.725:.875)*(.62+.8*press)*S,.71),thin=max((PAPER?.425:.39)*(.55+.9*press)*S,.71),ink=laid.a;
  for(int k=0;k<8;k++){
    float a=float(k)*.7853982;vec2 d=vec2(cos(a),sin(a));vec4 t=texelFetch(uPlace,q+ivec2(round(d*wide)),0);
    if(t.y!=place.y)ink=max(ink,t.w==3.&&kind==3?.85:1.);
    else{
      if(kind!=1&&abs(t.x-place.x)>14.)ink=max(ink,.95);
      if(t.z!=place.z){vec4 e=texelFetch(uPlace,q+ivec2(round(d*thin)),0);if(e.z!=place.z)ink=max(ink,kind!=3?.88:e.x-place.x>1.5&&grain(sp*.2,7.)>.3?.62:0.);}
    }
  }
  // Lines get lighter, not thicker, when the town is far away.
  ink*=min(1.,.35+uScale*.9);
  vec3 N=nor.xyz,P=vec3(sp.x,sp.y+LEAN*place.x,place.x),c=laid.rgb;
  vec3 sun=normalize(NIGHT?vec3(-.55,-.62,.95):vec3(-.68,-.64,.84));float flatly=length(sun.xy),facing=max(dot(N,sun),0.);
  float lit=facing>0.?sunny(P+vec3(N.xy*2.,1.2+N.z*1.5),sun.xy/flatly,sun.z/flatly,start):0.;
  float open=1.-clamp((textureLod(uSky,(P.xy-uWorld.xy)*uWorld.zw,0.).r-P.z-2.)/62.,0.,1.)*.55;if(kind==3)open=mix(open,1.,.4);
  float wash=.88+.24*clouds(sp*.02,8.,4),grey=dot(c,vec3(.33,.48,.19));
  if(PAPER){
    float dark=smoothstep(.35,.65,1.-lit),l=dot(c,vec3(.32,.5,.18));
    if(nor.w<0.){float g=dot(c,vec3(.3,.5,.2));c=mix(vec3(.90,.82,.68),clamp(g+(c-g)*1.25,0.,1.)*1.12,.80);dark*=.5;}
    else if(kind==3)c=mix(vec3(.52,.49,.33),vec3(.74,.69,.48),clamp((l-.25)*2.,0.,1.));
    else if(kind!=1){float red=clamp((c.r-c.g-.18)*6.,0.,1.);vec3 b=mix(vec3(.84,.76,.62),vec3(.80,.52,.37),red);b=mix(b,vec3(.70,.62,.55),clamp((c.b-c.r)*4.,0.,1.));b=mix(b,vec3(.66,.66,.52),clamp((c.g-c.r)*4.,0.,1.));c=mix(l>.62&&red<.8?vec3(.90,.83,.69):b*(.62+.62*l),c*.62+vec3(.27,.25,.21),smoothstep(.2,.36,c.b-c.r));}
    c*=N.z>.97?1.:.80+.30*facing;c=mix(c,c*(kind==1?vec3(.80,.74,.68):vec3(.86,.82,.78)),kind==1?dark:dark*.7);c*=.88+.12*open;
    c=mix(c,vec3(.95,.89,.76),.10+.24*smoothstep(.4,.8,clouds(sp*.012,8.,4)));
    if(kind==1&&dark>.6)ink=max(ink,pen(abs(fract((sp.x+sp.y)*.2)-.5)*5.,.38)*.3);
    c*=.53+.5*(.95+.05*clouds(sp*.0033,2.,4)+.04*(clouds(sp*.023,3.,4)-.5));return mix(c,vec3(.27,.17,.095),min(ink,1.)*.88);
  }
  if(!NIGHT){
    vec3 light=vec3(.56,.53,.60)*(.66+.34*N.z)*(1.+.22*clamp(-N.y,-.7,.7))*open+vec3(1.24,1.06,.78)*pow(facing,1.15)*lit+vec3(.10,.07,.03)*(1.-N.z);
    if(nor.w<0.)light=mix(light,vec3(1.16,1.10,1.02),.62);
    c*=light*wash;if(lit<.35&&kind==1&&grain(vec2((sp.x+sp.y)*.42,(sp.x-sp.y)*.035),9.)>.74)ink=max(ink,.18*(1.-lit));
    float l=dot(c,vec3(.3,.55,.15));c=mix(c,l*vec3(1.03,1.,.93),nor.w<0.?.04:.24);c=mix(c,vec3(1.,.72,.30),nor.w>1.9?clamp((nor.w-2.)*1.4,0.,1.):clamp(nor.w-1.2,0.,.12));return mix(c,vec3(.105,.065,.045),min(ink,1.)*.93);
  }
  c=mix(c,grey*vec3(1.02,1.,.98),.46);
  vec3 light=vec3(.33,.37,.55)*(.7+.3*N.z)*open+vec3(.24,.29,.44)*facing*lit;
  light+=vec3(1.3,.81,.31)*texelFetch(uLamps,q,0).r;
  c=mix(c,grey*vec3(1.02,.98,1.),clamp((c.b-c.r)*6.,0.,1.)*.62)*light*wash;
  c=mix(c,vec3(.10,.10,.17)*(.5+light*.35),min(ink,1.)*.88);
  float shine=min(nor.w,1.5);return mix(c,vec3(1.,.80,.38)*(.75+.3*shine),clamp(shine*1.15,0.,1.)*(1.-min(ink,1.)*.5));
}
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy)-uAt.xy;if(uAt.z>0)cell.y=uAt.z-1-cell.y;vec3 c=vec3(0.);
  for(int j=0;j<SS;j++)for(int i=0;i<SS;i++){ivec2 at=cell*SS+ivec2(i,j);c+=paint(at+uPad,uTile.xy+(vec2(at)+.5)/(uScale*float(SS)),2.4+2.*float(i*SS+j)/float(SS*SS));}
  c/=float(SS*SS);vec2 p=uTile.xy+(vec2(cell)+.5)/uScale;
  if(NIGHT&&uShine>0.){vec2 g=(p-uGlow.xy)*uGlow.zw;c+=(textureLod(uNear,g,0.).rgb*.66+textureLod(uWide,g,0.).rgb*.85)*vec3(1.,.74,.38)*uShine;}
  o=vec4(c*(1.+(grain(p*1.1,13.)-.5)*.045),1.);
}`
