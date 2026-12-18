const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),THREE=require('../lib/three.min.js'),P=require('../physics.js');
const context2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(obj,key)=>key in obj?obj[key]:()=>{},set:(obj,key,val)=>(obj[key]=val,true)});
const canvas=()=>({width:0,height:0,getContext:()=>context2d});
const rendered=[];
class TestRenderer{constructor(){this.domElement=canvas();}setPixelRatio(){}setSize(){}render(scene,camera){rendered.push({scene,camera});}}
const ctx={THREE:{...THREE,WebGLRenderer:TestRenderer},window:{THREE,FlightPhysics:P,addEventListener(){}},document:{createElement:canvas},innerWidth:1280,innerHeight:720,devicePixelRatio:1};
for(const name of ['world','weather','aircraft','navigation','scene'])vm.runInNewContext(fs.readFileSync(name+'.js','utf8'),ctx);
const sim=ctx.window.FlightScene.create({appendChild(){}});sim.render(P.initial(),100,true);sim.render(P.initial(true),200,false);assert.equal(rendered.length,2);
let meshes=0;rendered[0].scene.traverse(o=>{if(o.isMesh)meshes++});assert(meshes>100);assert.equal(rendered[1].camera.parent.position.y,1600);
const s=P.initial('acro');s.q.setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI);sim.render(s,300,false);assert(Math.abs(rendered[2].camera.parent.quaternion.dot(s.q))>.99999);assert.equal(sim.toggleView(),'chase');sim.render(s,400,false);assert.equal(rendered[3].camera.position.z,15.5);
console.log('PASS scene assembly, camera, instrument texture calls:',meshes,'meshes (mock renderer; no WebGL test)');
sim.toggleView();const level=P.initial('air');level.stall=false;for(let i=0;i<15;i++){sim.render(level,600+i*16.67,true);const c=rendered.at(-1).camera;assert.equal(c.position.y,0);assert.equal(c.rotation.x,0);}
console.log('PASS normal flight camera does not vibrate even with buffet enabled');
const cloud=rendered[0].scene.children.find(o=>o.material?.uniforms?.volumeNoise);
assert(cloud);
const cloudP=cloud.position.clone(),camBefore=cloud.material.uniforms.cameraLocal.value.clone();
const moved=P.initial('air');moved.x+=700;moved.elapsed=0;sim.render(moved,1200,false);
assert.equal(cloud.position.distanceTo(cloudP),0);assert(cloud.material.uniforms.cameraLocal.value.distanceTo(camBefore)>.1);
moved.elapsed=30;sim.render(moved,1250,false);assert(cloud.position.distanceTo(cloudP)>100);
sim.weather('clear');sim.render(moved,1300,false);assert.equal(cloud.visible,false);
sim.weather('scattered');sim.render(moved,1400,false);assert(cloud.visible);
sim.fov(58);assert.equal(rendered.at(-1).camera.fov,58);
console.log('PASS cloud world anchoring, wind drift, clear/scattered weather and adjustable FOV');
// Simulate Three r128 marking the terrain's compiled program as unusable.
sim.renderer.properties={get(material){return material.uniforms?.wood?{currentProgram:{diagnostics:{runnable:false}}}:{};}};
const groundShader=rendered[0].scene.children.find(o=>o.material?.uniforms?.wood);
assert(groundShader&&groundShader.material.isShaderMaterial);
sim.render(moved,1500,false);
assert(sim.getTerrainState().automatic&&sim.getTerrainState().compatible);
assert(groundShader.material.isMeshStandardMaterial);
assert(groundShader.geometry.getAttribute('color'));
console.log('PASS automatic terrain fallback replaces failed GLSL material with visible standard mesh');
// Head movement rotates only the view, not the aircraft. Losing face returns to the manually centered view.
sim.centerView();sim.headLook({valid:true,yaw:.65,pitch:.15});const qBefore=moved.q.clone();
for(let i=0;i<25;i++)sim.render(moved,1600+i*17,false);
assert(rendered.at(-1).camera.rotation.y>.6);assert(rendered.at(-1).camera.rotation.x>.12);assert(moved.q.dot(qBefore)>.99999);
sim.headLook({valid:false});for(let i=0;i<30;i++)sim.render(moved,2100+i*17,false);
assert(Math.abs(rendered.at(-1).camera.rotation.y)<.02);
sim.quality('auto');assert(sim.renderScale()<=1);for(let i=0;i<150;i++)sim.adapt(28,3000+i*28,true);assert(sim.renderScale()<1);
console.log('PASS head view separated from flight pose, smooth lost-face recenter, adaptive resolution');
