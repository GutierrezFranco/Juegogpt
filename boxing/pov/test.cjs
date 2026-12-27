const assert=require('assert'),fs=require('fs');global.THREE=require('../../lib/three.min.js');require('../real3d/fighter.js');require('./pose.js');const T=THREE,V=(x,y,z)=>new T.Vector3(x,y,z);
const meta=JSON.parse(fs.readFileSync('../real3d/assets/fighter.json')),asset=RealFighter.decode(meta,Buffer.concat(meta.parts.map(p=>fs.readFileSync('../real3d/assets/'+p))));
function tpose(){let a=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:1}));a[0]={x:0,y:-.62,z:-.10,visibility:1};for(const [i,s] of [[11,1],[12,-1]]){a[i]={x:s*.19,y:-.38,z:0,visibility:1};a[i+2]={x:s*.47,y:-.38,z:0,visibility:1};a[i+4]={x:s*.72,y:-.38,z:0,visibility:1};a[i+6]={x:s*.79,y:-.38,z:-.04,visibility:1};a[i+8]={x:s*.79,y:-.38,z:-.04,visibility:1};}return a;}
let t=tpose(),c=POVPose.calibrate(Array.from({length:18},tpose));assert(c);assert(Math.abs(c.L.upper-.28)<1e-5);assert(Math.abs(c.R.lower-.25)<1e-5);
let p=POVPose.readPose(t,c),a=new POVPose.LiveArms(asset),head=V(0,1.62,0);a.apply(p,head,1000,{});assert(a.live.L&&a.live.R);let first=a.f.b.handL.getWorldPosition(V(0,0,0)),goal=p.arms.L.wr.clone().add(head);assert(first.distanceTo(goal)<.003,'hand joint follows measured target');
let guard=tpose();guard[13]={x:.22,y:-.19,z:-.10,visibility:1};guard[15]={x:.12,y:-.44,z:-.16,visibility:1};guard[17]=guard[19]={x:.12,y:-.45,z:-.24,visibility:1};let g=POVPose.readPose(guard,c);for(let i=0;i<15;i++)a.apply(g,head,1033+i*33,{});let second=a.f.b.handL.getWorldPosition(V(0,0,0));assert(second.distanceTo(g.arms.L.wr.clone().add(head))<.005);assert(first.distanceTo(second)>.2);
guard[15].visibility=.1;a.apply(POVPose.readPose(guard,c),head,1600,{});assert(!a.live.L&&a.live.R);assert(a.arm.L.glove.visible,'brief tracking loss holds visual hand');assert(!a.live.L,'held hand must not score');a.apply(POVPose.readPose(guard,c),head,1750,{});assert(!a.arm.L.glove.visible);assert(a.f.mesh.geometry.drawRange.start>0);
a.apply(null,head,2000,{});assert(!a.group.visible);
let q=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,0,0)),ref=POVPose.phoneReference(q);assert(ref);let dir=V(0,0,1).applyQuaternion(POVPose.phoneGlove(q,ref));assert(dir.distanceTo(V(0,0,1))<.001);assert(POVPose.phoneReference(new T.Quaternion())===null);
console.log('PASS: calibrated lengths; observed wrist position; continuous elbow/wrist change; short occlusion hold and lost-hand masking; phone frame calibration; no animation trigger.');console.log('Demo arm mesh triangles:',a.f.mesh.geometry.index.count/3);
require('./motion.js');
// Wrist always bends within 20 degrees of the tracked forearm, even when phone
// orientation is completely inconsistent. Verify both handedness and continuity.
let f=new POVPose.LiveArms(asset),pose=POVPose.readPose(t,c),prevQ={};
for(let i=0;i<=50;i++){
 const ang=-1.55+i*3.10/50;
 for(const s of ['L','R']){const a=pose.arms[s];a.wr.copy(a.el).add(V(Math.sin(ang),.12,Math.cos(ang)).normalize().multiplyScalar(a.lower));a.hand.copy(V(0,-1,-1));}
 f.apply(pose,head,2000+i*33,{L:.62,R:-.62});
 for(const s of ['L','R']){let arm=f.arm[s],dir=arm.hand.getWorldPosition(V(0,0,0)).sub(arm.fore.getWorldPosition(V(0,0,0))).normalize(),q=arm.glove.getWorldQuaternion(new T.Quaternion()),fist=V(0,0,1).applyQuaternion(q);
 assert(dir.angleTo(fist)<=Math.PI/9+.0001,'wrist cannot hyperextend');
 if(prevQ[s])assert(prevQ[s].angleTo(q)<1.1,'no roll flip');
 prevQ[s]=q;
 }
}
let zero=new T.Quaternion(),rollQ=new T.Quaternion().setFromAxisAngle(V(0,0,1),2.7);assert(Math.abs(POVPose.phoneTwist(rollQ,zero))<=.62);
const base={x:.5,y:.4,w:.22,scale:1.8},newRef={x:.5,y:.4,w:.11,scale:3.6};assert(POVMotion.headTarget(newRef,base).distanceTo(V(0,1.62,0))<.001,'shoulder-width change cannot move the camera backwards');
const scene=new T.Scene(),bag=new T.Group();scene.add(bag);const swing=new POVMotion.Pendulum(scene,bag,.55),fixed=swing.pivot.position.clone();
const strike=swing.contact('L',V(0,1.45,.40),V(0,1.45,.70),.07);assert(strike&&strike.impulse.z>0,'front hit pushes away');
let before=bag.localToWorld(V(0,-.6,0));for(let i=0;i<20;i++)swing.step(1/60);let after=bag.localToWorld(V(0,-.6,0));assert(after.z>before.z+.02,'bag swings forward');assert(swing.pivot.position.distanceTo(fixed)<.0001,'anchor fixed');
swing.reset();let sideHit=swing.contact('R',V(-.45,1.45,.74),V(-.12,1.45,.74),.07);assert(sideHit&&sideHit.impulse.x>0,'hook drives bag sideways');swing.reset();assert(!swing.contact('L',V(0,1.45,.65),V(0,1.45,.35),.07),'withdrawal does not generate an impact');
console.log('PASS: no backward wrist, no axial flips, bounded phone roll, camera depth fixed, pendulum moves away and sideways, anchor stationary, no withdrawal hit.');
// Regression cases for the observed gameplay: short effective reach and
// collision with fists that are too close to the optical center.
const c2={width:.38,scale:1,L:{upper:.28,lower:.25},R:{upper:.28,lower:.25}};
function syntheticPose(z){let arms={};for(const s of ['L','R']){let sign=s==='L'?1:-1,sh=V(sign*.17,-.21,-.09),wr=V(sign*.12,-.14,z),hint=V(sign*.24,-.40,.10),j=POVPose.solveArm(sh,wr,hint,.28,.25);arms[s]={sh,el:j.el,wr:j.wr,hand:j.wr.clone().sub(j.el).normalize(),upper:.28,lower:.25,confidence:1};}return{arms};}
assert(POVPose.setGuard(c2,Array.from({length:12},()=>syntheticPose(.11))));
assert(POVPose.retarget(syntheticPose(.11),c2).arms.L.wr.z>.19,'guard must not touch camera');
assert(POVPose.learnReach(c2,'L',Array.from({length:10},()=>syntheticPose(.31))));
assert(POVPose.learnReach(c2,'R',Array.from({length:10},()=>syntheticPose(.29))));
const fitted=POVPose.bagReach(c2);assert(fitted>=.27&&fitted<.55,'fit measured rather than theoretical reach');
let mapped=POVPose.retarget(syntheticPose(.29),c2).arms.R;assert(Math.abs(mapped.sh.distanceTo(mapped.el)-.28)<.001&&Math.abs(mapped.el.distanceTo(mapped.wr)-.25)<.001,'retarget preserves lengths');
swing.reset(.38);const handIn=V(0,1.45,.52),projected=swing.outside('R',handIn,V(0,1.45,.25));
assert(projected&&projected.z<.38,'rendered fist stops at bag surface');assert(!swing.inside(bag.worldToLocal(projected.clone())));
assert(!swing.contact('R',null,handIn,.03),'reacquisition cannot generate a phantom hit');
console.log('PASS: measured guard and reach, calibrated length conservation, bag collision projection, no hit on tracking reacquisition.');
