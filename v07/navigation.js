(function(root){
'use strict';
const D=180/Math.PI,wrap=a=>(a%360+360)%360,relative=a=>wrap(a+180)-180;
const base={x:0,z:-1020},threshold={x:0,z:630},north={x:0,z:-2670};
function info(s){
  const dx=base.x-s.x,dz=base.z-s.z,distance=Math.hypot(dx,dz)/1000,bearing=wrap(Math.atan2(dx,-dz)*D),delta=relative(bearing-wrap(s.heading*D));
  const bearingText=String(Math.round(bearing)%360).padStart(3,'0')+'°';
  const turnText=distance<.3?'SOBRE BASE':Math.abs(delta)<8?'BASE AL FRENTE':(delta<0?'← ':'→ ')+Math.round(Math.abs(delta))+'°';
  return {distance,bearing,bearingText,delta,turnText};
}
function draw(c,s){const w=c.canvas.width,h=c.canvas.height,n=info(s),span=Math.max(3600,n.distance*1000*1.28);
  c.fillStyle='#081c21';c.fillRect(0,0,w,h);
  const target=root.FlightMission?.guidance(s.mission,s),g=target?.type==='gate'?target:null,minX=Math.min(s.x,0,g?.x??0),maxX=Math.max(s.x,0,g?.x??0),minZ=Math.min(s.z,north.z,g?.z??0),maxZ=Math.max(s.z,threshold.z,g?.z??0),cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,scale=Math.min((w-38)/Math.max(span,maxX-minX+600),(h-40)/Math.max(span,maxZ-minZ+600));
  const x=v=>w/2+(v-cx)*scale,z=v=>h/2+(v-cz)*scale;
  c.strokeStyle='#19383c';c.lineWidth=1;
  const grid=span>18000?5000:span>9000?2000:1000;
  for(let m=Math.floor((cx-w/2/scale)/grid)*grid;m<cx+w/2/scale;m+=grid){c.beginPath();c.moveTo(x(m),0);c.lineTo(x(m),h);c.stroke();}
  for(let m=Math.floor((cz-h/2/scale)/grid)*grid;m<cz+h/2/scale;m+=grid){c.beginPath();c.moveTo(0,z(m));c.lineTo(w,z(m));c.stroke();}
  if(root.FlightGeo){c.font='10px sans-serif';c.fillStyle='#8dbcb2';for(const [name,lat,lon] of [['Córdoba',-31.4167,-64.1833],['Carlos Paz',-31.4208,-64.4992],['San Roque',-31.373,-64.466],['La Calera',-31.345,-64.335],['Villa Allende',-31.295,-64.296],['Cosquín',-31.245,-64.465]]){const p=root.FlightGeo.point(lat,lon),a=x(p.x),b=z(p.z);if(a<8||a>w-55||b<12||b>h-16)continue;c.beginPath();c.arc(a,b,2,0,Math.PI*2);c.fill();c.fillText(name,a+4,b-3);}}
  c.strokeStyle='#79a995';c.lineWidth=1.5;c.setLineDash([4,5]);c.beginPath();c.moveTo(x(s.x),z(s.z));c.lineTo(x(base.x),z(base.z));c.stroke();c.setLineDash([]);
  c.strokeStyle='#78c4c9';c.lineWidth=2;c.beginPath();c.moveTo(x(0),z(3400));c.lineTo(x(0),z(630));c.stroke();
  c.fillStyle='#c2d0c5';c.fillRect(x(0)-3,z(-2670),6,z(630)-z(-2670));c.fillStyle='#c8e7d6';c.font='11px monospace';c.fillText('18',x(0)+7,z(-2670)+9);c.fillText('36',x(0)+7,z(630));c.fillText('BASE',x(0)+9,z(-1020));
  if(g){c.strokeStyle='#83dce6';c.lineWidth=1.8;c.setLineDash([5,4]);c.beginPath();c.moveTo(x(s.x),z(s.z));c.lineTo(x(g.x),z(g.z));c.stroke();c.setLineDash([]);c.beginPath();c.arc(x(g.x),z(g.z),5,0,Math.PI*2);c.stroke();}c.save();c.translate(x(s.x),z(s.z));c.rotate(s.heading);c.fillStyle='#e5ffab';c.beginPath();c.moveTo(0,-10);c.lineTo(6,8);c.lineTo(0,4);c.lineTo(-6,8);c.closePath();c.fill();c.restore();
  c.fillStyle='#91b4ac';c.font='11px monospace';c.fillText('N ↑',9,15);c.fillText((grid/1000)+' km cuadrícula',9,h-8);
}
const api={base,threshold,north,info,draw};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FlightNav=api;
})(typeof window!=='undefined'?window:globalThis);
