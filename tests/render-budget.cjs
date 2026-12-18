const fs=require('fs'),vm=require('vm'),THREE=require('../lib/three.min.js'),P=require('../physics.js');
const ctx2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(x,k)=>k in x?x[k]:()=>{},set:(x,k,v)=>(x[k]=v,true)});
let frame;class Renderer{constructor(){this.domElement={};}setPixelRatio(){}setSize(){}render(s,c){frame={s,c};s.updateMatrixWorld(true);}}
const ctx={THREE:{...THREE,WebGLRenderer:Renderer},window:{THREE,FlightPhysics:P,addEventListener(){}},document:{createElement:()=>({getContext:()=>ctx2d})},innerWidth:1920,innerHeight:1080};
for(const n of ['world','weather','aircraft','navigation','scene'])vm.runInNewContext(fs.readFileSync(n+'.js','utf8'),ctx);
const sim=ctx.window.FlightScene.create({appendChild(){}});
function stat(mode){const s=P.initial(mode);for(let i=0;i<20;i++)sim.render(s,100+i*17,false);
const {s:scene,c}=frame,fr=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
let triangles=0,instanced=0,calls=0;scene.traverseVisible(o=>{if(!o.isMesh||o.frustumCulled!==false&&!fr.intersectsObject(o))return;const t=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);triangles+=t;if(o.isInstancedMesh)instanced+=t;calls++;});return {triangles,instanced,calls}}
for(const mode of ['runway','low','air','scenic']){const r=stat(mode);console.log(mode,r);if(r.triangles>850000)throw Error('Triangle budget regression: '+mode);}
