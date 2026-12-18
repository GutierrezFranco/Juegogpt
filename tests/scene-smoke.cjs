const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),THREE=require('../lib/three.min.js'),P=require('../physics.js');
const context2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(obj,key)=>key in obj?obj[key]:()=>{},set:(obj,key,val)=>(obj[key]=val,true)});
const canvas=()=>({width:0,height:0,getContext:()=>context2d});
const rendered=[];
class TestRenderer{constructor(){this.domElement=canvas();}setPixelRatio(){}setSize(){}render(scene,camera){rendered.push({scene,camera});}}
const ctx={THREE:{...THREE,WebGLRenderer:TestRenderer},window:{THREE,FlightPhysics:P,addEventListener(){}},document:{createElement:canvas},innerWidth:1280,innerHeight:720,devicePixelRatio:1};
vm.runInNewContext(fs.readFileSync('scene.js','utf8'),ctx);
const sim=ctx.window.FlightScene.create({appendChild(){}});sim.render(P.initial(),100,true);sim.render(P.initial(true),200,false);assert.equal(rendered.length,2);
let meshes=0;rendered[0].scene.traverse(o=>{if(o.isMesh)meshes++});assert(meshes>100);assert.equal(rendered[1].camera.parent.position.y,1050);
console.log('PASS scene assembly, camera, instrument texture calls:',meshes,'meshes (mock renderer; no WebGL test)');
