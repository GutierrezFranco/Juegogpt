/* Camera landmarks -> actual joint rotations, no playback or punch animation. */
(function(g){
'use strict';
const T=g.THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ids={L:[11,13,15,17,19],R:[12,14,16,18,20]};
const readable=(l,i)=>!!l?.[i]&&[l[i].x,l[i].y,l[i].z].every(Number.isFinite)&&(l[i].visibility??1)>.45&&(l[i].presence??1)>.45;
const xyz=l=>V(l.x,-l.y,-l.z);
const median=a=>{let b=a.slice().sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};
function sample(w){
 if(!w||![0,11,12,13,14,15,16].every(i=>readable(w,i)))return null;
 let l=xyz(w[11]),r=xyz(w[12]),u={};for(const s of ['L','R']){let [a,b,c]=ids[s];u[s]={upper:xyz(w[a]).distanceTo(xyz(w[b])),lower:xyz(w[b]).distanceTo(xyz(w[c]))};}
 let width=l.distanceTo(r);if(width<.20||width>.70||Object.values(u).some(v=>v.upper<.15||v.upper>.52||v.lower<.14||v.lower>.46))return null;
 return {width,L:u.L,R:u.R};
}
function calibrate(frames,knownSpan=0){
 let f=frames.map(sample).filter(Boolean);if(f.length<10)return null;
 const med={width:median(f.map(v=>v.width)),L:{upper:median(f.map(v=>v.L.upper)),lower:median(f.map(v=>v.L.lower))},R:{upper:median(f.map(v=>v.R.upper)),lower:median(f.map(v=>v.R.lower))}};
 f=f.filter(v=>Math.abs(v.width-med.width)<.065&&['L','R'].every(s=>Math.abs(v[s].upper-med[s].upper)<.055&&Math.abs(v[s].lower-med[s].lower)<.055));if(f.length<10)return null;
 let width=median(f.map(v=>v.width)),L={upper:median(f.map(v=>v.L.upper)),lower:median(f.map(v=>v.L.lower))},R={upper:median(f.map(v=>v.R.upper)),lower:median(f.map(v=>v.R.lower))};
 // Optional measured fingertip span. Estimate hand length as a proportion of forearm.
 let derived=width+L.upper+L.lower+R.upper+R.lower+.64*(L.lower+R.lower);
 const scale=knownSpan>1.2&&knownSpan<2.3?clamp(knownSpan/derived,.7,1.3):1;
 return {width:width*scale,L:{upper:L.upper*scale,lower:L.lower*scale},R:{upper:R.upper*scale,lower:R.lower*scale},span:derived*scale,scale,measured:scale!==1};
}
function readPose(w,cal){
 if(!w||!readable(w,0)||!readable(w,11)||!readable(w,12))return null;
 const l=xyz(w[11]),r=xyz(w[12]),center=l.clone().lerp(r,.5),nose=xyz(w[0]),head=nose.clone();
 // Nose is in front of the optical center; put the eyes above and behind it.
 head.add(V(0,.035,-.075)); const scale=cal?.scale||1;
 let out={head,center,lateral:l.clone().sub(r).normalize(),arms:{}};
 for(const s of ['L','R']){
  let [a,b,c,p,i]=ids[s];if(![a,b,c].every(k=>readable(w,k)))continue;
  let sh=xyz(w[a]).sub(head).multiplyScalar(scale),el=xyz(w[b]).sub(head).multiplyScalar(scale),wr=xyz(w[c]).sub(head).multiplyScalar(scale);
  let upper=el.clone().sub(sh),lower=wr.clone().sub(el);if(upper.length()<.07||lower.length()<.07)continue;
  let u=cal?.[s]?.upper||clamp(upper.length(),.20,.40),f=cal?.[s]?.lower||clamp(lower.length(),.18,.36);
  // Preserve measured directions, keep calibrated lengths invariant.
  el=sh.clone().add(upper.normalize().multiplyScalar(u));wr=el.clone().add(lower.normalize().multiplyScalar(f));
  // Pose landmarks on a closed fist are noisy. Only allow a small, plausible bend.
  let hand=lower.clone().normalize();if(readable(w,p)&&readable(w,i)){let d=xyz(w[p]).lerp(xyz(w[i]),.5).sub(xyz(w[c]));if(d.length()>.035&&d.normalize().dot(hand)>.60)hand=limitDirection(hand,d,Math.PI/12,.55);}
  out.arms[s]={sh,el,wr,hand,upper:u,lower:f,confidence:Math.min(w[a].visibility??1,w[b].visibility??1,w[c].visibility??1)};
 }
 return out;
}
// Solve the measured wrist target with a two-bone chain, keeping the elbow
// in the observed bending plane. No punch animation and no changing limb lengths.
function solveArm(sh,wrist,elbow,u,f){
 const delta=wrist.clone().sub(sh),d=clamp(delta.length(),Math.abs(u-f)+.008,u+f-.002);
 const axis=delta.lengthSq()>1e-6?delta.normalize():V(0,0,1);
 let pole=elbow.clone().sub(sh);pole.addScaledVector(axis,-pole.dot(axis));
 if(pole.lengthSq()<1e-5){pole=V(0,-1,0).addScaledVector(axis,axis.y);if(pole.lengthSq()<1e-5)pole=V(1,0,0).addScaledVector(axis,-axis.x);}
 pole.normalize();const a=(u*u-f*f+d*d)/(2*d),h=Math.sqrt(Math.max(0,u*u-a*a));
 return {el:sh.clone().addScaledVector(axis,a).addScaledVector(pole,h),wr:sh.clone().addScaledVector(axis,d)};
}
function medianVector(frames){return V(...['x','y','z'].map(k=>median(frames.map(v=>v[k]))));}
function setGuard(cal,poses){
 if(!cal||poses.length<8)return false;cal.guard={};cal.reach={};
 for(const s of ['L','R']){
  const a=poses.map(p=>p.arms[s]).filter(Boolean);if(a.length<8)return false;
  const wr=medianVector(a.map(v=>v.wr)),sh=medianVector(a.map(v=>v.sh)),el=medianVector(a.map(v=>v.el));
  // The virtual eyes must not be intersected by a fist; the user's guard
  // itself remains the reference, rather than a canned hand pose.
  cal.guard[s]={wr,sh,el,depth:clamp(wr.z,.20,.25)};
 }
 return true;
}
function retarget(p,cal){
 if(!p||!cal?.guard)return p;
 for(const s of ['L','R']){
  const a=p.arms[s],g=cal.guard[s];if(!a||!g)continue;
  const w=a.wr.clone(),rawDepth=w.z-g.wr.z;
  const reach=cal.reach?.[s],gain=reach?clamp((reach.target-g.depth)/Math.max(.035,reach.raw-g.wr.z),.8,2.1):1.18;
  w.z=Math.max(.16,g.depth+rawDepth*(rawDepth>0?gain:.85));
  // Keep a clear optical near-space without snapping to a predefined guard.
  // The elbow follows its measured pole and the measured wrist x/y are retained.
  const result=solveArm(a.sh,w,a.el,a.upper,a.lower);
  a.el=result.el;a.wr=result.wr;a.hand=a.wr.clone().sub(a.el).normalize();
 }
 return p;
}
function wristPoint(a){return a.wr.clone().addScaledVector(a.wr.clone().sub(a.el).normalize(),.095);}
function learnReach(cal,side,poses){
 const g=cal?.guard?.[side],a=poses.map(p=>p.arms[side]).filter(Boolean);if(!g||a.length<8)return false;
 const wr=medianVector(a.map(v=>v.wr)),sh=medianVector(a.map(v=>v.sh)),el=medianVector(a.map(v=>v.el));if(wr.z-g.wr.z<.025)return false;
 const sample=a[0],maxDepth=sh.z+Math.sqrt(Math.max(.001,(sample.upper+sample.lower-.018)**2-(wr.x-sh.x)**2-(wr.y-sh.y)**2));
 const target=clamp(Math.min(maxDepth,g.depth+Math.max(.10,(wr.z-g.wr.z)*1.35)),g.depth+.06,.67);
 cal.reach[side]={raw:wr.z,target};
 const p={arms:{[side]:{...sample,sh,el,wr,hand:sample.hand.clone()}}};retarget(p,cal);cal.reach[side].point=wristPoint(p.arms[side]);return true;
}
function bagReach(cal){
 if(!cal?.reach?.L?.point||!cal?.reach?.R?.point)return .38;
 const front=['L','R'].map(s=>{const p=cal.reach[s].point;return p.z+Math.sqrt(Math.max(.0025,.25**2-Math.min(.23,Math.abs(p.x))**2))-.19-.045;});
 return Math.round(clamp(Math.min(...front),.27,.75)*100)/100;
}
function onlyArms(asset){
 const geo=asset.geo.clone(),si=geo.attributes.skinIndex,sw=geo.attributes.skinWeight,arms=new Set(asset.meta.bones.map((b,i)=>/^(upper|fore|hand)/.test(b.name)?i:-1).filter(i=>i>=0)),src=geo.index,by={L:[],R:[]};
 const weight=(i,s)=>{let n=0;for(let k=0;k<4;k++){let j=si.array[i*4+k];if(arms.has(j)&&(!s||asset.meta.bones[j].name.endsWith(s)))n+=sw.array[i*4+k];}return n;};
 const handWeight=j=>{let n=0;for(let k=0;k<4;k++)if(asset.meta.bones[si.array[j*4+k]].name.startsWith('hand'))n+=sw.array[j*4+k];return n;};for(let i=0;i<src.count;i+=3){let a=src.getX(i),b=src.getX(i+1),c=src.getX(i+2);if((weight(a)+weight(b)+weight(c))/3>.35&&(handWeight(a)+handWeight(b)+handWeight(c))/3<.55){let l=weight(a,'L')+weight(b,'L')+weight(c,'L'),r=weight(a,'R')+weight(b,'R')+weight(c,'R');by[l>=r?'L':'R'].push(a,b,c);}}
 geo.setIndex(by.L.concat(by.R));geo.userData.leftCount=by.L.length;geo.computeVertexNormals();return {meta:asset.meta,geo};
}
function limitDirection(axis,desired,maxAngle,weight=1){
 const a=axis.clone().normalize(),b=desired.clone().normalize(),angle=a.angleTo(b);if(!Number.isFinite(angle)||angle<.0001)return a;
 const rotation=new T.Quaternion().setFromUnitVectors(a,b),q=new T.Quaternion().slerp(rotation,Math.min(weight,maxAngle/angle));return a.applyQuaternion(q).normalize();
}
function axialFrame(axis,lateral,prior=null){
 const z=axis.clone().normalize(),x=lateral.clone().addScaledVector(z,-lateral.dot(z));
 if(prior){const oldZ=V(0,0,1).applyQuaternion(prior),oldX=V(1,0,0).applyQuaternion(prior),transport=new T.Quaternion().setFromUnitVectors(oldZ,z),continueX=oldX.applyQuaternion(transport).normalize();
  const strength=x.length();if(strength<.001)x.copy(continueX);else{x.normalize();if(x.dot(continueX)<0)x.negate();x.lerp(continueX,clamp(1-strength,.12,.94));}}
 if(x.lengthSq()<.0001){x.copy(V(0,1,0).cross(z));if(x.lengthSq()<.0001)x.copy(V(1,0,0));}
 x.addScaledVector(z,-x.dot(z)).normalize();const y=z.clone().cross(x).normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}
function phoneTwist(q,zero){
 const d=zero.clone().invert().multiply(q).normalize();let angle=2*Math.atan2(d.z,d.w);while(angle>Math.PI)angle-=2*Math.PI;while(angle< -Math.PI)angle+=2*Math.PI;return clamp(-angle,-.62,.62);
}
const turn=(parent,bone,dir,rest)=>{let inv=parent.getWorldQuaternion(new T.Quaternion()).invert(),local=dir.clone().applyQuaternion(inv).normalize();bone.quaternion.setFromUnitVectors(rest.clone().normalize(),local);bone.updateMatrixWorld(true);};
class LiveArms{
 constructor(asset,color=0x22252a){
  this.f=new RealFighter.Fighter(onlyArms(asset),color,'POV');
  this.group=this.f.group;this.group.visible=false;this.group.position.set(0,-1.6,0);
  this.f.b.head.traverse(o=>{if(o.isMesh)o.visible=false});this.arm={};this.live={L:false,R:false};
  for(const s of ['L','R']){let b=this.f.b,upper=b['upper'+s],fore=b['fore'+s],hand=b['hand'+s],glove=hand.children.find(x=>x.isGroup);this.arm[s]={upper,fore,hand,glove,ur:fore.position.clone(),fr:hand.position.clone(),hr:glove.quaternion.clone(),rest:new T.Vector3(0,0,1).applyQuaternion(glove.quaternion),foreRest:axialFrame(hand.position.clone(),V(1,0,0)),frame:null,roll:0,current:null,prev:null,velocity:0,stamp:0,lastSeen:0,rawPoint:null,target:null};glove.scale.setScalar(.82);}
 }
 apply(data,origin,now,phone,sampleStamp=now,constrain=null){
  this.group.position.copy(origin).add(V(0,-1.6,0));this.group.updateMatrixWorld(true);const visible={};
  for(const s of ['L','R']){
   let a=this.arm[s],target=data?.arms[s],observed=!!target&&now-sampleStamp<145;
   if(observed){a.lastSeen=sampleStamp;a.target=target;}
   this.live[s]=observed;target=a.target;
   const held=!!target&&now-a.lastSeen<215;visible[s]=held;a.glove.visible=held;
   if(!held){a.prev=null;a.velocity=0;a.current=null;a.frame=null;a.stamp=0;a.rawPoint=null;a.point=null;continue;}
   const dt=a.stamp?clamp((now-a.stamp)/1000,.005,.2):.034;a.stamp=now;
   const k=1-Math.exp(-dt*32);let p=a.current;
   if(!p){p=a.current={sh:target.sh.clone(),el:target.el.clone(),wr:target.wr.clone(),hand:target.hand.clone()};}
   else for(const q of ['sh','el','wr','hand'])p[q].lerp(target[q],k);
   const sh=p.sh.clone().add(origin),hint=p.el.clone().add(origin),goal=p.wr.clone().add(origin);
   let {el,wr}=solveArm(sh,goal,hint,target.upper,target.lower);
   let upper=el.clone().sub(sh).normalize(),lower=wr.clone().sub(el).normalize(),fist=limitDirection(lower,p.hand,Math.PI/12,.55);
   const raw=wr.clone().addScaledVector(fist,.115*.82);
   a.rawPoint=raw;a.velocity=observed&&a.prev?clamp(raw.distanceTo(a.prev)/dt,0,18):0;a.prev=observed?raw.clone():null;
   // Track and score the unconstrained fist. The visual fist may stop at a
   // virtual solid surface, without ever changing the camera or raw capture.
   if(constrain){const point=constrain(s,raw);if(point){const adjusted=wr.clone().add(point.clone().sub(raw));({el,wr}=solveArm(sh,adjusted,hint,target.upper,target.lower));upper=el.clone().sub(sh).normalize();lower=wr.clone().sub(el).normalize();fist=limitDirection(lower,fist,Math.PI/12,.55);}}
   a.upper.position.copy(a.upper.parent.worldToLocal(sh.clone()));
   a.fore.position.copy(a.ur).setLength(target.upper);a.hand.position.copy(a.fr).setLength(target.lower);
   a.upper.updateMatrixWorld(true);turn(a.upper.parent,a.upper,upper,a.ur);
   // Fixed anatomical thumb-in frame, with only narrowly bounded, optional
   // phone roll. A temporary loss of tracking keeps the previous orientation.
   const lateral=data?.lateral||V(1,0,0),neutral=axialFrame(lower,lateral,a.frame);a.frame=neutral.clone();
   const roll=Number.isFinite(phone?.[s])?clamp(phone[s],-.30,.30):0;a.roll+=(roll-a.roll)*(1-Math.exp(-dt*14));
   const foreFrame=neutral.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),a.roll));
   a.fore.quaternion.copy(a.fore.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(foreFrame).multiply(a.foreRest.clone().invert()));a.fore.updateMatrixWorld(true);
   const bend=new T.Quaternion().setFromUnitVectors(lower,fist),gloveWorld=bend.multiply(foreFrame);
   a.hand.quaternion.copy(a.hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(gloveWorld).multiply(a.hr.clone().invert()));
   a.hand.updateMatrixWorld(true);a.point=this.f.glove(s);
  }
  const geo=this.f.mesh.geometry,n=geo.userData.leftCount;geo.setDrawRange(visible.L?0:n,visible.L?(visible.R?geo.index.count:n):visible.R?geo.index.count-n:0);this.group.visible=!!(visible.L||visible.R);this.group.updateMatrixWorld(true);this.f.mesh.skeleton.update();
 }
}
function phoneReference(q){
 const up=V(0,0,1),forward=V(0,0,-1).applyQuaternion(q);forward.z=0;if(forward.length()<.25)return null;forward.normalize();const lateral=up.clone().cross(forward).normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(lateral,up,forward)).invert();
}
function phoneGlove(q,ref){return ref.clone().multiply(q).multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI));}
g.POVPose={calibrate,readPose,LiveArms,onlyArms,phoneReference,phoneGlove,phoneTwist,limitDirection,axialFrame,readable,solveArm,setGuard,retarget,learnReach,bagReach,wristPoint};
})(globalThis);
