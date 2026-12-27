/* Ringside optical diagnostics — planar marker geometry. Coordinates are webcam-
   relative: x right as seen in unmirrored camera, y down, z away from camera. */
(function(g){
'use strict';
const CODES=[0x15eeb0e,0x1ce49d9],NAME='RINGSIDE_25',GRID=5,BORDER=7,OUTER=8,DISPLAY_WIDTH=.07125,SIZE=DISPLAY_WIDTH*BORDER/OUTER;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.hypot(...a),scale=(a,s)=>a.map(x=>x*s),sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>scale(a,1/norm(a)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
function install(AR){AR.DICTIONARIES[NAME]={nBits:25,tau:2,codeList:CODES};return new AR.Detector({dictionaryName:NAME,maxHammingDistance:2});}
function bits(id){return CODES[id].toString(2).padStart(25,'0');}
function paint(ctx,id,x,y,outer){const s=outer/OUTER,m=s*.5,b=bits(id);ctx.fillStyle='#fff';ctx.fillRect(x,y,outer,outer);ctx.fillStyle='#000';ctx.fillRect(x+m,y+m,s*BORDER,s*BORDER);ctx.fillStyle='#fff';for(let i=0;i<25;i++)if(b[i]==='1')ctx.fillRect(x+m+s*(1+i%GRID),y+m+s*(1+Math.floor(i/GRID)),s,s);}
function measure(c){const sides=c.map((p,i)=>dist(p,c[(i+1)%4]));const edge=sides.reduce((a,b)=>a+b,0)/4,ratio=Math.min(...sides)/Math.max(...sides);let area=0;for(let i=0;i<4;i++){const a=c[i],b=c[(i+1)%4];area+=a.x*b.y-b.x*a.y;}return{edge,ratio,area:Math.abs(area)/2,min:Math.min(...sides),cx:c.reduce((s,p)=>s+p.x,0)/4,cy:c.reduce((s,p)=>s+p.y,0)/4};}
function solve(A,b){const n=b.length,M=A.map((r,i)=>r.concat(b[i]));for(let j=0;j<n;j++){let p=j;for(let i=j+1;i<n;i++)if(Math.abs(M[i][j])>Math.abs(M[p][j]))p=i;if(Math.abs(M[p][j])<1e-11)return null;[M[j],M[p]]=[M[p],M[j]];let k=M[j][j];for(let i=j;i<=n;i++)M[j][i]/=k;for(let i=0;i<n;i++)if(i!==j){let f=M[i][j];for(let q=j;q<=n;q++)M[i][q]-=f*M[j][q];}}return M.map(r=>r[n]);}
const plane=s=>[[-s/2,-s/2],[s/2,-s/2],[s/2,s/2],[-s/2,s/2]];
function pose(c,size,f,w,h){
 if(!c||c.length!==4||!Number.isFinite(size)||!Number.isFinite(f)||size<=0||f<=0)return null;
 const q=measure(c);if(q.edge<17||q.min<9||q.area<140||q.ratio<.20)return null;
 const model=plane(size),A=[],b=[];for(let i=0;i<4;i++){const [x,y]=model[i],u=(c[i].x-w/2)/f,v=(c[i].y-h/2)/f;A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v);}
 const H=solve(A,b);if(!H)return null;const a=[H[0],H[3],H[6]],bb=[H[1],H[4],H[7]],k=2/(norm(a)+norm(bb));if(!Number.isFinite(k)||k<=0)return null;
 let r1=unit(a),r2=unit(sub(bb,scale(r1,dot(r1,bb)))),r3=cross(r1,r2),t=scale([H[2],H[5],1],k);
 const project=(r1,r2,t)=>model.flatMap(([x,y])=>{const X=t[0]+r1[0]*x+r2[0]*y,Y=t[1]+r1[1]*x+r2[1]*y,Z=t[2]+r1[2]*x+r2[2]*y;return[f*X/Z+w/2,f*Y/Z+h/2];});
 const observed=c.flatMap(p=>[p.x,p.y]);let output=project(r1,r2,t),error=norm(sub(observed,output));
 // Refine translation and rotation by damped least squares in image space.
 // This makes the 3D estimate less sensitive to pixel rounding of the corners.
 function rotate(r,omega){const n=norm(omega);if(n<1e-12)return r.slice();const u=scale(omega,1/n),a=Math.cos(n),b=Math.sin(n),v=cross(u,r),d=dot(u,r);return r.map((x,i)=>x*a+v[i]*b+u[i]*d*(1-a));}
 for(let iter=0;iter<6;iter++){
  const J=Array.from({length:8},()=>Array(6).fill(0)),eps=1e-5;
  for(let j=0;j<6;j++){let nt=t.slice(),om=[0,0,0];if(j<3)nt[j]+=eps;else om[j-3]=eps;let vals=project(rotate(r1,om),rotate(r2,om),nt);for(let i=0;i<8;i++)J[i][j]=(vals[i]-output[i])/eps;}
  let residual=sub(observed,output),M=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>J.reduce((a,r)=>a+r[i]*r[j],0)+(i===j?.08:0))),rhs=Array.from({length:6},(_,i)=>J.reduce((a,r,j)=>a+r[i]*residual[j],0));
  let d=solve(M,rhs);if(!d||!d.every(Number.isFinite))break;let nt=t.map((x,i)=>x+d[i]),om=d.slice(3),nr1=rotate(r1,om),nr2=rotate(r2,om),vals=project(nr1,nr2,nt),err=norm(sub(observed,vals));if(err>=error||nt[2]<=0)break;t=nt;r1=nr1;r2=nr2;output=vals;error=err;if(norm(d)<1e-5)break;
 }
 r3=cross(r1,r2);error/=Math.sqrt(4);const tilt=Math.acos(clamp(Math.abs(r3[2]),0,1))*180/Math.PI;
 if(!t.every(Number.isFinite)||t[2]<.12||t[2]>5||!Number.isFinite(error)||error>Math.max(2.5,q.edge*.08)||tilt>78)return null;
 return{position:t,rotation:[r1,r2,r3],error,tilt,...q};
}
function focalSample(c,size,z,w,h){const q=measure(c);if(q.edge<45||q.ratio<.90||Math.abs(q.cx-w/2)>w*.14||Math.abs(q.cy-h/2)>h*.20)return null;const f=z*q.edge/size;return f>w*.35&&f<w*2.6?f:null;}
function createTrack(){return{last:0,raw:null,position:null,velocity:0,history:[],sample:null};}
function track(t,p,now){
 const gap=now-t.last;if(!t.position||gap>250){t.position=p.position.slice();t.history=[];t.velocity=0;}
 else{const alpha=clamp(1-Math.exp(-gap/48),.25,.90);t.position=t.position.map((x,i)=>x+(p.position[i]-x)*alpha);}
 t.last=now;t.raw=p.position.slice();t.sample=p;t.history.push({at:now,p:p.position.slice()});while(t.history.length>5||t.history[0].at<now-180)t.history.shift();
 if(t.history.length>=3){const a=t.history[0],b=t.history[t.history.length-1],dt=(b.at-a.at)/1000;if(dt>.035)t.velocity=norm(sub(b.p,a.p))/dt;}
 return t;
}
const api={CODES,NAME,SIZE,DISPLAY_WIDTH,OUTER,BORDER,paint,install,bits,measure,pose,focalSample,median,createTrack,track,plane};g.Optical=api;if(typeof module==='object')module.exports=api;
})(globalThis);
