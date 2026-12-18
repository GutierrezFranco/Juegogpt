const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path'),P=require('../physics.js'),N=require('../navigation.js'),THREE=require('../lib/three.min.js');
const elements={},callbacks=[],actions={};let clock=0,ctx,lastRendered;
const c2d=new Proxy({canvas:{width:260,height:230}},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
function elem(id){return elements[id]||(elements[id]={classList:{toggle(){},remove(){},add(){}},checked:id!=='shake'&&id!=='diag',value:1,textContent:'',onclick:null,addEventListener(){},getContext:()=>c2d,blur(){},setPointerCapture(){}})}
const scene={render(s,now,shake){lastRendered={s,shake}},quality(){},toggleView(){return 'chase'},centerView(){},lookBy(){}},link={slots:{stick:{pitch:.8,roll:.6},throttle:{power:0,rudder:1,wheel:false}},valid(){return true},lost(){return true},preset(v){this.power=v},feedback(){},release(){}};
const controlsContext={window:{},THREE,document:{getElementById:elem}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../controls.js'),'utf8'),controlsContext);
ctx={document:{getElementById:elem},window:{FlightPhysics:P,THREE:{},Peer:{},qrcode:{},addEventListener(k,cb){actions[k]=cb}},FlightNav:N,FlightScene:{create:()=>scene},FlightControls:{...controlsContext.window.FlightControls,hostLink:cb=>{actions.remote=cb;return link}},location:{search:''},URLSearchParams,performance:{now:()=>clock},requestAnimationFrame:cb=>callbacks.push(cb),console};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'),ctx);
assert(ctx.window.__flight);
elem('stability').onclick();assert.equal(ctx.window.__flight.getState().y,1600);
for(let i=0;i<120;i++){clock+=1000/60;callbacks.shift()(clock);}
assert(ctx.window.__flight.getState().elapsed>1.9);assert(elem('diag-mode').textContent.includes('MANDOS IGNORADOS'));assert(elem('diag-input').textContent.includes('80% → 0%'));assert.equal(lastRendered.shake,false);assert(!elem('fatal').textContent);
link.lost=()=>false;elem('start').onclick();assert(ctx.window.__flight.getState().ground);actions.remote('gear');assert(ctx.window.__flight.getState().gear);actions.remote('approach');assert(ctx.window.__flight.getState().z===3400&&link.power===.35);
actions.remote('reset');assert(ctx.window.__flight.getState().z===3400);elem('acro').onclick();assert.equal(ctx.window.__flight.getState().y,4200);
console.log('PASS stability mode ignores remote steering/disconnection, diagnostics, reset and return to approach');
