// The shaders of the painted look. Every pattern hangs on places in the town or on the seed of an object, so a tile shows the
// same stones and tiles at every zoom and next to every neighbour.
import {LEAN,materials} from './mesh.ts'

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

export const facePaint=head+tools+faceIn+outputs+kinds+`
vec3 A;float INK,SHINE;vec2 TIP;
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
  }else if(mat==WINDOW){
    vec2 size=vNumbers.yz,q=p/size,m=min(q,1.-q)*size;float d=min(m.x,m.y);
    if(d<1.5)INK=pen(1.5-d,.4)*.8;
    else{bool bar=abs(q.x-.5)*size.x<.65||abs(q.y-.45)*size.y<.65;A=bar?A*.7:mix(vec3(.13,.14,.17),vec3(.26,.31,.36),smoothstep(.9,.2,q.x+q.y*.7-.2));
      vec2 c=q-vec2(.5,.62);SHINE=vNumbers.x*(bar?.25:.72+.4*exp(-8.*dot(c,c)));}
  }else if(mat==DOOR){
    float w=vNumbers.y,x=p.x-w*.5,r=w*.5,d=p.y<r*.7?r-length(vec2(x,(r*.7-p.y)*1.42)):r-abs(x);if(d<0.)discard;
    if(d<1.6){A=vec3(.66,.57,.43);INK=pen(1.6-d,.4);}else{float q=p.x/3.2;A*=.8+.4*roll(int(floor(q)),4,s);INK=fract(q)<.2?.6:0.;}
  }else if(mat==CLOTH){
    float w=vNumbers.x;if(w>0.&&(int(floor(p.x/w+.25))&1)==1)A=vColor2;
    float f=grain(p*vec2(.13,.02)+so,1.);A*=(.82+.28*f)*(.92+.14*clouds(p*.05+so,2.,3));TIP.x=(grain(p*vec2(.13,.02)+so+vec2(.4,0.),1.)-f)*2.2;if(f>.7&&f<.735)INK=.3;
    if(vNumbers.y>0.&&p.y>vNumbers.y-2.6+1.9*abs(sin(p.x*.42)))discard;
  }else if(mat==BLOCK){A*=(.84+.26*roll(3,1,s))*(.86+.28*clouds(p*.12+so,1.,3));if(grain(p*.7+so,2.)>.86)INK=.32;
  }else if(mat==WATER){A*=.8+.4*clouds(p*vec2(.05,.09)+so,1.,3);if(sin(p.y*.7+4.*grain(p*.08+so,2.))>.95)A=mix(A,vec3(.80,.88,.88),.6);
  }else if(mat==FLAG){
    float w=19.;vec2 q=p+(vec2(grain(p*.05+so,1.),grain(p*.05+so,2.))-.5)*5.;int row=int(floor(q.y/w));float t=q.x/(w*1.2)+float(row&1)*.5;int k=int(floor(t));float f=t-float(k),g=q.y/w-float(row),r=roll(k,row,s);
    vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<(vNumbers.x>50.?4.+(r-.4)*14.:1.2))discard;
    float d=min(min(f,1.-f)*w*1.2,min(g,1.-g)*w);A*=(.8+.3*r)*(.84+.32*clouds(p*.06+so,2.,3));if(d<1.2&&grain(p*.1+so,4.)>.55)A=vec3(.42,.44,.20);INK=pen(d,.5)*.7;TIP.x=(r-.5)*.15;
  }else if(mat==SOIL){
    vec2 e=vNumbers.xy-abs(p);if(min(e.x,e.y)<2.2*grain(p*.2+so,3.))discard;
    float f=fract(p.y/9.);TIP.y=(f-.5)*1.1;A*=(.7+.55*clouds(p*.1+so,1.,3))*(.82+.36*(1.-abs(f-.5)*2.));if(grain(p*.6+so,2.)>.84)INK=.38;
  }else if(mat==GLOW)SHINE=1.5;
  else if(mat!=DARK){A*=.85+.3*grain(p*.2+so,1.);if(grain(p*vec2(1.3,.3)+so,2.)>.88)INK=.28;}
  bool lies=(vIds.x&256u)!=0u;vec3 across=cross(vNormal,vAlong);
  oColor=vec4(A,INK);oNormal=vec4(normalize(vNormal+vAlong*TIP.x+across*TIP.y),SHINE);oPlace=lies?vec4(vPlace.z,1.,0.,1.):vec4(vPlace.z,float(vIds.y),float(vIds.z),2.);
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
export const ballPaint=head+tools+ballIn+meet+outputs+kinds+`
void main(){
  float so=float(vIds.w%97u),a=atan(vAt.y,vAt.x),swell=1.+vShape.y*((grain(vec2(a*2.2+7.,so),1.)-.5)*2.+.7*(grain(vec2(a*5.5+20.,so),2.)-.5)*2.);
  float z;vec3 n;if(!meet(swell,z,n))discard;
  vec2 p=vec2(vCentre.x,vCentre.y-uLean*vCentre.z)+vAt;vec3 c=vColor;float ink=0.;bool leaf=int(vIds.x&255u)==LEAF;
  if(leaf){float t=grain(p*.42,so),t2=grain(p*.16,so+1.),l=grain(p*.62,so+4.);c*=.70+.42*t+.22*t2;if(l>.70&&l<.79)ink=.55;n+=vec3((t-.5)*1.3,(t2-.5)*.9,0.);}
  else c*=.86+.28*grain(p*.3,so);
  oColor=vec4(c,ink);oNormal=vec4(normalize(n),0.);oPlace=vec4(vCentre.z+z,float(vIds.y),float(vIds.z),leaf?3.:2.);gl_FragDepth=.5-(vCentre.z+z)/8192.;
}`

export const groundVertex=head+place+`
uniform sampler2D uGround;uniform vec4 uGrid;uniform ivec4 uCells;out vec3 vPlace;out vec3 vNormal;out vec2 vMask;
float up(ivec2 c){return texelFetch(uGround,clamp(c,ivec2(0),uCells.zw-1),0).r;}
void main(){ivec2 c=ivec2(uCells.x+(gl_VertexID>>1),uCells.y+gl_InstanceID+(gl_VertexID&1));vec2 p=uGrid.xy+vec2(c)*uGrid.z;
  vPlace=vec3(p,up(c));vNormal=vec3(clamp(vec2(up(c-ivec2(1,0))-up(c+ivec2(1,0)),up(c-ivec2(0,1))-up(c+ivec2(0,1)))/(2.*uGrid.z),-.5,.5),1.);vMask=(vec2(c)+.5)/vec2(uCells.zw);gl_Position=onScreen(vPlace);}`
export const groundHeight=head+`in vec3 vPlace;out vec4 o;void main(){o=vec4(vPlace.z);}`
export const groundPaint=head+tools+outputs+`
uniform sampler2D uMask;in vec3 vPlace;in vec3 vNormal;in vec2 vMask;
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
  vec3 c=mix(earth,turf,green);float edge=abs(green-.5);if(edge<.5&&grain(p*.5,9.)>.6)ink=max(ink,(.5-edge)*.5*(1.-paved));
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

export const sheetVertex=head+`void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`
/** Softens the height map in one direction. What lies below its soft surroundings sees less of the sky. */
export const soften=head+`uniform sampler2D uFrom;uniform vec2 uStep;uniform float uLod;out vec4 o;
void main(){vec2 size=vec2(textureSize(uFrom,int(uLod))),p=gl_FragCoord.xy/size;float r=0.,t=0.;
  for(int i=-12;i<13;i++){float w=exp(-float(i*i)/40.5);r+=w*textureLod(uFrom,p+uStep*float(i)/size,uLod).r;t+=w;}o=vec4(r/t);}`

/** Puts ink, sun or lamps, smoke and the last colour over what the other shaders laid down. */
export const finish=(samples:number,wisps:number)=>head+tools+`
const float LEAN=${LEAN};const int SS=${samples};
uniform sampler2D uColor,uNormal,uPlace,uHeight,uSky,uLamps;uniform vec4 uTile,uWorld;uniform float uScale,uTall;uniform int uPad,uCount,uWisps,uTop;uniform bool uNight;uniform vec4 uSmoke[${wisps}];
out vec4 o;
float heightAt(vec2 p){return textureLod(uHeight,(p-uWorld.xy)*uWorld.zw,0.).r;}
// Walks toward the sun over the roofs. The further away the edge that throws the shadow, the softer it is.
// The samples of a pixel start apart, which hides the length of the steps.
float sunny(vec3 p,vec2 dir,float rise,float start){
  float hid=0.,s=start;
  for(int i=0;i<72;i++){float ray=p.z+s*rise;if(s>330.||ray>uTall)break;hid=max(hid,(heightAt(p.xy+dir*s)-ray)/(s*.085+1.6)+.5);if(hid>=1.)return 0.;s+=2.+s*.022;}
  return 1.-hid;
}
vec3 paint(ivec2 at,vec2 screen,float start){
  // A hand does not draw straight: look a little beside the place.
  vec2 bend=(vec2(grain(screen*.030,1.),grain(screen*.030,3.))-.5)*2.+(vec2(grain(screen*.11,2.),grain(screen*.11,4.))-.5)*1.2,sp=screen+bend;
  float S=uScale*float(SS);ivec2 q=at+ivec2(round(bend*S));
  vec4 place=texelFetch(uPlace,q,0),laid=texelFetch(uColor,q,0),nor=texelFetch(uNormal,q,0);int kind=int(place.w);
  float press=grain(sp*.035,5.)*.6+grain(sp*.13,6.)*.4,wide=max(.875*(.62+.8*press)*S,.71),thin=max(.39*(.55+.9*press)*S,.71),ink=laid.a;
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
  vec3 sun=normalize(uNight?vec3(-.55,-.62,.95):vec3(-.68,-.64,.84));float flatly=length(sun.xy),facing=max(dot(N,sun),0.);
  float lit=facing>0.?sunny(P+vec3(N.xy*2.,1.2+N.z*1.5),sun.xy/flatly,sun.z/flatly,start):0.;
  float open=1.-clamp((textureLod(uSky,(P.xy-uWorld.xy)*uWorld.zw,0.).r-P.z-2.)/62.,0.,1.)*.55;if(kind==3)open=mix(open,1.,.4);
  float wash=.88+.24*clouds(sp*.02,8.,4),grey=dot(c,vec3(.33,.48,.19));
  if(!uNight){
    vec3 light=vec3(.56,.53,.60)*(.66+.34*N.z)*(1.+.22*clamp(-N.y,-.7,.7))*open+vec3(1.24,1.06,.78)*pow(facing,1.15)*lit+vec3(.10,.07,.03)*(1.-N.z);
    c*=light*wash;if(lit<.35&&kind==1&&grain(vec2((sp.x+sp.y)*.42,(sp.x-sp.y)*.035),9.)>.74)ink=max(ink,.18*(1.-lit));
    float l=dot(c,vec3(.3,.55,.15));c=mix(c,l*vec3(1.03,1.,.93),.24);c=mix(c,vec3(1.,.72,.30),clamp(nor.w-1.2,0.,.12));return mix(c,vec3(.105,.065,.045),min(ink,1.)*.93);
  }
  c=mix(c,grey*vec3(1.02,1.,.98),.46);
  vec3 light=vec3(.33,.37,.55)*(.7+.3*N.z)*open+vec3(.24,.29,.44)*facing*lit;
  for(int i=0;i<uCount;i++){
    vec4 lamp=texelFetch(uLamps,ivec2(i,0),0);vec3 d=lamp.xyz-P;float dd=dot(d,d);if(dd>lamp.w*lamp.w)continue;
    float power=texelFetch(uLamps,ivec2(i,1),0).r,l=sqrt(dd)+.001,face=clamp(dot(N,d)/l*.75+.25,0.,1.),f=1.-l/lamp.w;f*=f*power*2.1/(1.+dd*.00042)*face;if(f<.004)continue;
    float free=1.;for(int k=1;k<7;k++){vec3 m=P+d*float(k)*.131;free=min(free,1.-clamp((heightAt(m.xy)-m.z-5.)/9.,0.,1.));}
    light+=vec3(1.3,.81,.31)*f*free;
  }
  c=mix(c,grey*vec3(1.02,.98,1.),clamp((c.b-c.r)*6.,0.,1.)*.62)*light*wash;
  c=mix(c,vec3(.10,.10,.17)*(.5+light*.35),min(ink,1.)*.88);
  return mix(c,vec3(1.,.80,.38)*(.75+.3*nor.w),clamp(nor.w*1.15,0.,1.)*(1.-min(ink,1.)*.5));
}
void main(){
  ivec2 cell=ivec2(gl_FragCoord.x,uTop-1-int(gl_FragCoord.y));vec3 c=vec3(0.);
  for(int j=0;j<SS;j++)for(int i=0;i<SS;i++){ivec2 at=cell*SS+ivec2(i,j);c+=paint(at+uPad,uTile.xy+(vec2(at)+.5)/(uScale*float(SS)),2.4+2.*float(i*SS+j)/float(SS*SS));}
  c/=float(SS*SS);vec2 p=uTile.xy+(vec2(cell)+.5)/uScale;
  for(int i=0;i<uWisps;i++){vec4 w=uSmoke[i];float t=(w.y-p.y)/w.w;if(t<0.||t>1.)continue;
    float x=p.x-w.x-pow(t,1.25)*w.w*.62-sin(w.z+t*7.)*6.5*t,r=2.6+11.*pow(t,1.1),body=exp(-x*x/(r*r))*pow(1.-t,.8),away=(1.2+8.*pow(t,1.1));
    float curl=max(pen(abs(x-away*(.8+.3*sin(t*20.+w.z+1.))),.5),pen(abs(x+away*(.8+.3*sin(t*20.+w.z-1.))),.5))*(1.-t);
    float a=body*(.4+.9*(clouds(p*.04,12.,3)-.2));c=mix(c,uNight?vec3(.62,.66,.78):vec3(.92,.88,.81),clamp(a*(uNight?.75:.36)+curl*(uNight?.5:.05),0.,.8));}
  o=vec4(c*(1.+(grain(p*1.1,13.)-.5)*.045),1.);
}`
