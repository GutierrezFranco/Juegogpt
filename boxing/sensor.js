(function(root){
'use strict';
const norm=a=>Math.hypot(...a),valid=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class MotionDetector{
 constructor(){this.reset();}
 reset(){this.calibrating=false;this.ready=false;this.samples=[];this.baseline=null;this.g=null;this.last=0;this.lastPunch=-1e9;this.peak=null;this.threshold=13;this.lastMagnitude=0;this.angle=null;this.signal='none';this.count=0;}
 calibrate(now){this.ready=false;this.calibrating=true;this.start=now;this.samples=[];this.g=null;this.baseline=null;this.peak=null;this.lastPunch=-1e9;this.count=0;}
 update({ts,a,g,gyro=0}){
  if(!Number.isFinite(ts)||(!valid(a)&&!valid(g)))return null;
  if(valid(a))this.signal='linear';else this.signal='gravity-filtered';
  const hasGravity=valid(g),dt=this.last?clamp(ts-this.last,1,100):16;this.last=ts;
  if(hasGravity){if(!this.g)this.g=g.slice();let alpha=Math.exp(-dt/250);this.g=this.g.map((q,i)=>alpha*q+(1-alpha)*g[i]);}
  const linear=valid(a)?a:g.map((x,i)=>x-this.g[i]),mag=norm(linear);this.lastMagnitude=mag;this.count++;
  if(this.calibrating){
   this.samples.push({mag,g:hasGravity?g.slice():null});
   if(ts-this.start>=1700&&this.samples.length>=20){
    const mean=this.samples.reduce((s,x)=>s+x.mag,0)/this.samples.length;
    if(mean>4.5){this.start=ts;this.samples=[];return {type:'unstable'};}
    const gs=this.samples.filter(x=>x.g);this.baseline=gs.length?[0,1,2].map(i=>gs.reduce((s,x)=>s+x.g[i],0)/gs.length):null;
    this.threshold=clamp(10+mean*2.5,10,23);this.ready=true;this.calibrating=false;return {type:'calibrated'};
   }return null;
  }
  if(!this.ready)return null;
  if(this.baseline&&this.g&&norm(this.baseline)>5&&norm(this.g)>5){const dot=this.g.reduce((s,x,i)=>s+x*this.baseline[i],0)/(norm(this.g)*norm(this.baseline));this.angle=Math.acos(clamp(dot,-1,1))*180/Math.PI;}else this.angle=null;
  if(this.peak){
    this.peak.max=Math.max(this.peak.max,mag);this.peak.gyro=Math.max(this.peak.gyro,Math.abs(gyro)||0);
    if(ts-this.peak.at>=85||(ts-this.peak.at>=25&&mag<this.threshold*.45)){
      const p=this.peak;this.peak=null;this.lastPunch=ts;return {type:'punch',peak:Math.round(p.max*10)/10,rotation:Math.round(p.gyro)};
    }
  }else if(ts-this.lastPunch>420&&mag>=this.threshold){this.peak={at:ts,max:mag,gyro:Math.abs(gyro)||0};}
  return null;
 }
 neutral(now){return this.ready&&this.angle!==null&&this.angle<28&&this.lastMagnitude<6&&now-this.lastPunch>340&&now-this.last<500;}
}
root.BoxMotion=MotionDetector;if(typeof module!=='undefined')module.exports=MotionDetector;
})(typeof window!=='undefined'?window:globalThis);
