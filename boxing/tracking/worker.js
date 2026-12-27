importScripts('vendor/cv.js','vendor/aruco.js','marker-core.js');
const detector=Optical.install(AR),buffers=new Map();
let prior=[],frame=0,lastW=0,lastH=0;
function buffer(key,w,h){
 let b=buffers.get(key);if(!b){let canvas=new OffscreenCanvas(w,h);b={canvas,context:canvas.getContext('2d',{willReadFrequently:true})};buffers.set(key,b);}
 if(b.canvas.width!==w||b.canvas.height!==h){b.canvas.width=w;b.canvas.height=h;}return b;
}
function region(m,w,h){
 const r=Math.min(420,Math.max(125,m.edge*2.0)),x=Math.max(0,Math.floor((m.cx-r)/32)*32),y=Math.max(0,Math.floor((m.cy-r)/32)*32),x2=Math.min(w,Math.ceil((m.cx+r)/32)*32),y2=Math.min(h,Math.ceil((m.cy+r)/32)*32);
 return{x,y,w:x2-x,h:y2-y};
}
function scan(bitmap,r,key,w,h,f,sizes){
 const b=buffer(key,r.w,r.h),sx=bitmap.width/w,sy=bitmap.height/h;
 b.context.drawImage(bitmap,r.x*sx,r.y*sy,r.w*sx,r.h*sy,0,0,r.w,r.h);
 const marks=detector.detect(b.context.getImageData(0,0,r.w,r.h)),out=[];
 for(const m of marks){if(m.id!==0&&m.id!==1)continue;const corners=m.corners.map(p=>({x:p.x+r.x,y:p.y+r.y})),size=sizes[m.id]||Optical.SIZE,p=Optical.pose(corners,size,f,w,h);if(p)out.push({id:m.id,corners,hamming:m.hammingDistance,...p});}return out;
}
self.onmessage=e=>{
 const {bitmap,w,h,stamp,f,sizes}=e.data;const start=performance.now();
 try{
  if(lastW!==w||lastH!==h){prior=[];frame=0;lastW=w;lastH=h;}
  frame++;
  // Full-frame acquisition periodically and immediately after losing a phone.
  // In-between, padded windows follow both markers; all corners are mapped back
  // to the original camera coordinates before solving their 3D poses.
  const regions=prior.map(m=>region(m,w,h));
  let full=prior.length!==2||frame%7===0||regions.reduce((a,r)=>a+r.w*r.h,0)>w*h*.66;
  let output=full?scan(bitmap,{x:0,y:0,w,h},'full',w,h,f,sizes):regions.flatMap((r,i)=>scan(bitmap,r,'roi'+i,w,h,f,sizes));
  const unique=[];for(const id of [0,1]){const hits=output.filter(p=>p.id===id).sort((a,b)=>a.hamming-b.hamming||b.area-a.area);if(hits.length)unique.push(hits[0]);}
  bitmap.close();prior=unique;postMessage({stamp,w,h,markers:unique,ms:performance.now()-start,full});
 }catch(error){prior=[];try{bitmap.close()}catch{}postMessage({stamp,error:String(error)});}
};
