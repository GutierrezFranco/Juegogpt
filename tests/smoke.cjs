const assert=require('node:assert/strict'),P=require('../physics.js'),fs=require('node:fs'),vm=require('node:vm'),THREE=require('../lib/three.min.js');
function run(s,seconds,c){for(let i=0;i<seconds*120;i++)P.step(s,typeof c==='function'?c(s):c,1/120);return s;}
function check(name,fn){fn();console.log('PASS',name);}
check('stationary without thrust',()=>{const s=run(P.initial(),10,{power:0});assert.equal(s.v,0);assert(s.ground);});
check('takeoff and climb from runway',()=>{const s=run(P.initial(),22,s=>({power:1,pitch:s.v>60&&s.pitch<.2?.45:0}));assert(!s.ground&&!s.crash&&s.y>50);console.log('  altitude',s.y.toFixed(0),'m; speed',s.v.toFixed(0),'m/s')});
check('bank right produces heading right and release preserves bank',()=>{const s=P.initial(true);run(s,1,{power:.65,roll:.45});const bank=s.bank;run(s,2,{power:.65,roll:0});assert(s.bank>bank*.8&&s.heading>0);});
check('gentle runway touchdown',()=>{const s=P.initial(true);Object.assign(s,{y:3,z:0,v:75,pitch:0,gamma:-.035,gear:true});run(s,1,{power:.3});assert(s.ground&&!s.crash);});
check('gear-up contact ends flight',()=>{const s=P.initial(true);Object.assign(s,{y:3,z:0,v:75,pitch:0,gamma:-.07,gear:false});run(s,1,{power:.3});assert(s.crash);});
check('wheel braking slows down more than rolling',()=>{let a=P.initial(),b=P.initial();a.v=b.v=30;run(a,2,{power:0,wheel:true});run(b,2,{power:0});assert(a.v<b.v-8);});
const context={window:{},THREE,document:{getElementById:()=>null}};vm.runInNewContext(fs.readFileSync('controls.js','utf8'),context);const C=context.window.FlightControls;
const v01=(a,r)=>{const d=Math.atan2(Math.sin(a-r),Math.cos(a-r));return Math.sign(d)*Math.max(0,Math.min(1,(Math.abs(d)-.027)/.573));};
check('upright sensor center and signs vs v0.1',()=>{const ref=C.angles({alpha:22,beta:90,gamma:0});const center=C.axes(ref,ref);assert.equal(Math.abs(center.pitch),0);assert.equal(Math.abs(center.roll),0);for(const event of [{alpha:22,beta:110,gamma:0},{alpha:22,beta:70,gamma:0},{alpha:22,beta:90,gamma:20},{alpha:22,beta:90,gamma:-20}]){const a=C.angles(event),out=C.axes(a,ref);if(Math.abs(v01(a[0],ref[0]))>.1)assert.equal(Math.sign(out.pitch),-Math.sign(v01(a[0],ref[0])));if(Math.abs(v01(a[1],ref[1]))>.1)assert.equal(Math.sign(out.roll),-Math.sign(v01(a[1],ref[1])));}});
check('yaw changes do not change stick',()=>{const a=C.angles({alpha:0,beta:100,gamma:12}),b=C.angles({alpha:150,beta:100,gamma:12});assert(Math.abs(a[0]-b[0])<1e-10&&Math.abs(a[1]-b[1])<1e-10);});
check('deadzone and invert toggles',()=>{const r=[0,0],a=[.2,.3],n=C.axes(a,r),m=C.axes(a,r,35,2,true,true);assert.equal(n.roll,-m.roll);assert.equal(n.pitch,-m.pitch);assert.equal(Math.abs(C.axes([.01,.01],r).roll),0);});
