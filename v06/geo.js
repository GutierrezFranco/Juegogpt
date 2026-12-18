/* v0.6 real Córdoba terrain. Web Mercator locally scaled to meters. */
(function(root){
'use strict';
const lat0=-31.3008,lon0=-64.20833,Z=12, N=2**Z,R=6378137, scale=Math.cos(lat0*Math.PI/180), tileSize=2*Math.PI*R*scale/N;
function project(lat,lon){const r=lat*Math.PI/180;return [(lon+180)/360*N,(1-Math.asinh(Math.tan(r))/Math.PI)/2*N];}
const [ox,oz]=project(lat0,lon0), radius=32000, tiles=new Map();
const minX=Math.floor(ox-radius/tileSize)-1,maxX=Math.floor(ox+radius/tileSize)+1,minZ=Math.floor(oz-radius/tileSize)-1,maxZ=Math.floor(oz+radius/tileSize)+1;
let datum=0,ready=false;
const key=(x,z)=>x+','+z;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const xyz=(x,z)=>[ox+x/tileSize,oz+z/tileSize];
function point(lat,lon){const [x,z]=project(lat,lon);return {x:(x-ox)*tileSize,z:(z-oz)*tileSize};}
function inverse(x,z){const [tx,tz]=xyz(x,z);return {lon:tx/N*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*tz/N)))*180/Math.PI};}
const demUrl=(x,z)=>'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+Z+'/'+x+'/'+z+'.png';
const imageUrl=(level,x,z)=>'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'+level+'/'+z+'/'+x+'.jpg';
const decode=(r,g,b)=>r*256+g+b/256-32768;
function raw(x,z){
 const [tx,tz]=xyz(x,z),px=tx*256-.5,pz=tz*256-.5,ix=Math.floor(px),iz=Math.floor(pz),u=px-ix,v=pz-iz;
 function pixel(i,j){const a=Math.floor(i/256),b=Math.floor(j/256),t=tiles.get(key(a,b));if(!t)throw Error('Altura fuera de cobertura');return t[(j-b*256)*256+i-a*256];}
 const a=pixel(ix,iz)*(1-u)+pixel(ix+1,iz)*u,b=pixel(ix,iz+1)*(1-u)+pixel(ix+1,iz+1)*u;return a*(1-v)+b*v;
}
function height(x,z){
 if(!ready)throw Error('DEM todavía no disponible');
 // The old fictional north/south runway is kept as a local gameplay overlay.
 const h=raw(clamp(x,-radius-1000,radius+1000),clamp(z,-radius-1000,radius+1000))-datum;
 const f=smooth(180,650,Math.abs(x)),g=smooth(1850,2450,Math.abs(z+1020));
 const blend=1-(1-f)*(1-g);return blend===0?0:h*blend;
}
async function loadImage(url){
 const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),18000);
 try{const r=await fetch(url,{mode:'cors',signal:ctrl.signal,cache:'force-cache'});if(!r.ok)throw Error('HTTP '+r.status);return await createImageBitmap(await r.blob());}finally{clearTimeout(timeout);}
}
async function load(status=()=>{}){
 if(ready)return;
 const jobs=[];for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++)jobs.push([x,z]);
 jobs.sort((a,b)=>Math.hypot(a[0]+.5-ox,a[1]+.5-oz)-Math.hypot(b[0]+.5-ox,b[1]+.5-oz));
 let next=0,done=0,error=null;
 async function worker(){while(!error&&next<jobs.length){const [x,z]=jobs[next++];try{
  const im=await loadImage(demUrl(x,z));if(im.width!==256||im.height!==256){im.close();throw Error('DEM inválido');}
  const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);im.close();const bytes=ctx.getImageData(0,0,256,256).data,h=new Float32Array(65536);
  for(let i=0;i<h.length;i++)h[i]=decode(bytes[i*4],bytes[i*4+1],bytes[i*4+2]);
  tiles.set(key(x,z),h);status(++done,jobs.length);
 }catch(e){error=e;}}}
 await Promise.all(Array.from({length:5},worker));if(error){tiles.clear();throw error;}
 datum=raw(0,-1020);if(!Number.isFinite(datum)||datum<200||datum>1000)throw Error('Elevación base fuera del intervalo esperado: '+datum);
 ready=true;
}
function bounds(){return {minX,maxX,minZ,maxZ,ox,oz,tileSize,radius};}
function getDatum(){return datum;}
function installTestData(fn){for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){const a=new Float32Array(65536);for(let j=0;j<256;j++)for(let i=0;i<256;i++)a[j*256+i]=fn((x+(i+.5)/256-ox)*tileSize,(z+(j+.5)/256-oz)*tileSize);tiles.set(key(x,z),a);}datum=raw(0,-1020);ready=true;}
const api={project,point,inverse,xyz,height,load,loadImage,imageUrl,demUrl,bounds,getDatum,decode,Z,tileSize};
if(typeof module!=='undefined'&&module.exports){module.exports={...api,installTestData};}else root.FlightGeo=api;
})(typeof window!=='undefined'?window:globalThis);
