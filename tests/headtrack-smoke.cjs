const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),{poseFromMatrix,filterPose}=require('../headtrack.js');
const R=Math.PI/180;
const mat=(yaw=0,pitch=0)=>{const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);return [c,-s*b,s*a,1,0,a,b,2,-s,-c*b,c*a,-45,0,0,0,1]};
const neutral=poseFromMatrix(mat());assert(Math.abs(neutral.yaw)<1e-9);
const turn=filterPose(poseFromMatrix(mat(15*R,0)),neutral,3);assert(turn.yaw>39*R&&turn.yaw<42*R);assert.equal(turn.pitch,0);assert(filterPose(poseFromMatrix(mat(-15*R)),neutral,3).yaw<0);assert(filterPose(poseFromMatrix(mat(0,15*R)),neutral,3).pitch>0);
assert(filterPose(poseFromMatrix(mat(15*R)),neutral,3,true).yaw<0);
const transposed=Array.from({length:16},(_,i)=>mat(15*R)[(i%4)*4+Math.floor(i/4)]);assert(Math.abs(poseFromMatrix(transposed).yaw-15*R)<1e-8);
assert.equal(filterPose(poseFromMatrix(mat(.5*R)),neutral).yaw,0);assert.equal(poseFromMatrix([0]),null);
let clock=0,worker,tick,closed=0,stopped=0,events=[],messages=[];
const video={srcObject:null,readyState:3,videoHeight:480,videoWidth:640,currentTime:0,play:async()=>{}},media={getTracks:()=>[{stop(){stopped++}}],getVideoTracks:()=>[{addEventListener(){}}]};
class Worker{constructor(){worker=this;}postMessage(m){messages.push(m)}terminate(){closed++}}
const context={window:{},navigator:{mediaDevices:{getUserMedia:async()=>media,enumerateDevices:async()=>[]}},Worker,performance:{now:()=>clock},setInterval(fn){tick=fn;return 1;},clearInterval(){},createImageBitmap:async()=>({close(){}})};
vm.runInNewContext(fs.readFileSync('headtrack.js','utf8'),context);
(async()=>{const h=context.window.FlightHead.create(video,e=>events.push(e));await h.start();assert(h.active());assert.equal(messages[0].type,'init');worker.onmessage({data:{type:'ready'}});clock=100;video.currentTime=1;await tick();assert.equal(messages.at(-1).type,'frame');worker.onmessage({data:{type:'pose',matrix:mat()}});assert(h.get().valid);clock=200;video.currentTime=2;await tick();worker.onmessage({data:{type:'pose',matrix:mat(15*R)}});assert(h.get().yaw>.6);clock=700;video.currentTime=3;await tick();assert(!h.get().valid);assert.equal(h.status().state,'lost');worker.onmessage({data:{type:'pose',matrix:mat()}});h.calibrate();assert(!h.get().valid);h.stop();assert(!h.active());assert.equal(stopped,1);assert.equal(closed,1);
console.log('PASS head pose, two matrix layouts, calibration, deadzone, inversion, timeout, camera/worker release (mock video/worker)');})().catch(e=>{console.error(e);process.exit(1)});
