/* Tracking-space motion. The camera has no dependency on impact physics. */
(function(g){
'use strict';
const T=g.THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function conf(l,i){return !!l?.[i]&&Number.isFinite(l[i].x)&&Number.isFinite(l[i].y)&&(l[i].visibility??1)>.5&&(l[i].presence??1)>.5;}
function facialReference(l,width=.38){
 if(!conf(l,0)||!conf(l,11)||!conf(l,12))return null;
 const w=Math.hypot(l[11].x-l[12].x,l[11].y-l[12].y);if(w<.035)return null;
 let x=l[0].x,y=l[0].y;if(conf(l,2)&&conf(l,5)){x=(l[2].x+l[5].x)/2;y=(l[2].y+l[5].y)/2;}
 return {x,y,w,scale:clamp(width/w,.6,5)};
}
function headTarget(ref,base,aspect=1.333){
 if(!ref||!base)return null;
 // Shoulder width varies with shoulder rotation during a punch; never infer
 // camera depth from it. Use a fixed, calibrated scale for lateral/vertical pose.
 return V(clamp((ref.x-base.x)*base.scale,-.6,.6),1.62-clamp((ref.y-base.y)*base.scale/aspect,-.32,.5),0);
}
function medianRef(frames){if(!frames.length)return null;const m=k=>{let a=frames.map(v=>v[k]).sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};return{x:m('x'),y:m('y'),w:m('w'),scale:m('scale')};}
class Pendulum{
 constructor(scene,bag,distance=.38){
  this.scene=scene;this.bag=bag;this.r=.19;this.h=1.24;this.distance=distance;this.angle=V();this.velocity=V();this.latch={L:false,R:false};this.normals={};
  this.pivot=new T.Group();this.pivot.position.set(0,2.22,distance+this.r);scene.add(this.pivot);this.pivot.add(bag);bag.position.set(0,-.36,0);
  const cable=new T.Mesh(new T.CylinderGeometry(.007,.007,3.1,12),new T.MeshStandardMaterial({color:0x888b90,metalness:.8,roughness:.33}));cable.position.set(0,3.77,distance+this.r);scene.add(cable);this.cable=cable;
  this.sync();
 }
 reset(distance=this.distance){this.distance=distance;this.angle.set(0,0,0);this.velocity.set(0,0,0);this.latch={L:false,R:false};this.normals={};this.pivot.position.z=distance+this.r;this.cable.position.z=distance+this.r;this.sync();}
 sync(){this.pivot.rotation.set(-this.angle.z,0,this.angle.x);this.pivot.updateMatrixWorld(true);}
 step(dt){dt=clamp(dt,.001,.05);this.velocity.addScaledVector(this.angle,-7.5*dt);this.velocity.multiplyScalar(Math.exp(-1.75*dt));this.angle.addScaledVector(this.velocity,dt);if(this.angle.length()>.62){this.angle.setLength(.62);this.velocity.multiplyScalar(.3);}this.sync();}
 inside(p){return p.y>=-this.h-.09&&p.y<=.09&&Math.hypot(p.x,p.z)<this.r+.060;}
 // Collision projection uses the same swept sphere dimensions as contact.
 // The nearest entry normal keeps the visible glove on the near surface.
 outside(side,point,previous){
  const p=this.bag.worldToLocal(point.clone());if(!this.inside(p))return null;
  const old=previous?this.bag.worldToLocal(previous.clone()):null;
  let normal=this.normals[side]?.clone();
  if(!normal&&old&&Math.hypot(old.x,old.z)>this.r+.06)normal=V(old.x,0,old.z).normalize();
  if(!normal)normal=V(p.x,0,p.z).normalize();
  if(normal.lengthSq()<1e-5)normal=V(0,0,-1);
  const r=this.r+.061;p.x=normal.x*r;p.z=normal.z*r;
  return this.bag.localToWorld(p);
 }
 contact(side,old,point,dt){
  if(!old||!point){this.latch[side]=false;delete this.normals[side];return null;}
  const a=this.bag.worldToLocal(old.clone()),b=this.bag.worldToLocal(point.clone()),delta=b.clone().sub(a),speed=point.distanceTo(old)/Math.max(.005,dt);
  let steps=clamp(Math.ceil(delta.length()/.025),4,32),entry=null;for(let i=0;i<=steps;i++){const s=a.clone().lerp(b,i/steps);if(this.inside(s)){entry=s;break;}}
  const was=this.latch[side];this.latch[side]=this.inside(b);if(!this.latch[side])delete this.normals[side];if(was||!entry||speed<.65)return null;
  let outward=V(entry.x,0,entry.z);if(outward.lengthSq()<.0001)outward.copy(V(a.x,0,a.z));if(outward.lengthSq()<.0001)return null;outward.normalize();this.normals[side]=outward.clone();outward.applyQuaternion(this.bag.getWorldQuaternion(new T.Quaternion()));outward.y=0;outward.normalize();
  const vel=point.clone().sub(old).divideScalar(Math.max(.005,dt)),approach=-vel.dot(outward);if(approach<.45)return null;
  // Apply the inward contact normal; a front strike pushes the bag forward,
  // a hook from the side drives it laterally. The hanger stays fixed.
  const strength=clamp(approach*.43,.30,2.1),impulse=outward.clone().multiplyScalar(-strength);
  this.velocity.add(impulse);if(this.velocity.length()>2.8)this.velocity.setLength(2.8);
  return {speed:Math.min(18,speed),approach,impulse};
 }
}
g.POVMotion={facialReference,headTarget,medianRef,Pendulum};
})(globalThis);
