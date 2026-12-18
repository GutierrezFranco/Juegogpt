/* Extract the actual custom material shaders and selected scene geometry for Mesa GLES validation. */
const fs=require('node:fs'),vm=require('node:vm'),THREE=require('../lib/three.min.js'),P=require('../physics.js');
const c2d=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
const canvas=()=>({width:0,height:0,getContext:()=>c2d});
let frame;
class TestRenderer{constructor(){this.domElement=canvas()}setPixelRatio(){}setSize(){}render(s,c){frame={s,c}}}
const ctx={THREE:{...THREE,WebGLRenderer:TestRenderer},window:{THREE,FlightPhysics:P,addEventListener(){}},document:{createElement:canvas},innerWidth:960,innerHeight:540,devicePixelRatio:1};
for(const name of ['world','weather','aircraft','navigation','scene'])vm.runInNewContext(fs.readFileSync(name+'.js','utf8'),ctx);
const sim=ctx.window.FlightScene.create({appendChild(){}}),s=P.initial(process.argv[4]||'air');
for(let i=0;i<15;i++)sim.render(s,100+i*16.666,false);
frame.s.updateMatrixWorld(true);frame.c.updateMatrixWorld(true);
const shaders=[],materials=new Map();
function expand(s){return s.replace(/#include <(\w+)>/g,(_,k)=>expand(THREE.ShaderChunk[k]||''));}
function serial(v){if(typeof v==='number')return v;if(v?.isColor)return [v.r,v.g,v.b];if(v?.isVector2||v?.isVector3)return v.toArray();if(v?.isTexture){const im=v.image;return {texture:true,w:im.width,h:im.height,data:im.data?Buffer.from(im.data).toString('base64'):null,wrap:v.wrapS};}return null;}
function shader(m){
  if(materials.has(m))return materials.get(m);
  const record={vertex:"precision highp float;\nattribute vec3 position,normal;\nuniform mat4 modelMatrix,modelViewMatrix,viewMatrix,projectionMatrix;\nuniform mat3 normalMatrix;\n"+expand(m.vertexShader),
    fragment:"precision highp float;\nuniform vec3 cameraPosition;\n#define TONE_MAPPING\n"+THREE.ShaderChunk.tonemapping_pars_fragment+"\nvec3 toneMapping(vec3 c){return ACESFilmicToneMapping(c);}\n"+THREE.ShaderChunk.encodings_pars_fragment+"\nvec4 linearToOutputTexel(vec4 c){return LinearTosRGB(c);}\n"+expand(m.fragmentShader),
    type:m.uniforms.wood?'ground':m.uniforms.volumeNoise?'cloud':m.uniforms.eye?'sky':m.uniforms.uTime?'water':'canopy'};
  const index=shaders.length;shaders.push(record);materials.set(m,index);return index;
}
frame.s.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial)shader(o.material)});
const unique=shaders.filter((v,i,a)=>a.findIndex(x=>x.type===v.type)===i);
fs.writeFileSync(process.argv[2]||'/tmp/flight-shaders.json',JSON.stringify(unique));
if(process.argv[3]){
  const geometry=[],meshes=[];let uuid=new Map();const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(frame.c.projectionMatrix,frame.c.matrixWorldInverse));
  frame.s.traverse(o=>{
    if(!o.isMesh||!o.visible||!o.material.isShaderMaterial||!o.geometry.attributes.position)return;
    const index=materials.get(o.material);const kind=shaders[index].type;if(kind==='canopy'||(kind!=='sky'&&!frustum.intersectsObject(o)))return;
    let gi=uuid.get(o.geometry.uuid);if(gi===undefined){gi=geometry.length;uuid.set(o.geometry.uuid,gi);const g=o.geometry;geometry.push({position:Array.from(g.attributes.position.array),normal:Array.from(g.attributes.normal.array),index:g.index?Array.from(g.index.array):null});}
    const values={};for(const k in o.material.uniforms)values[k]=serial(o.material.uniforms[k].value);
    // Shared cloud noise is serialized only once in this preview format.
    if(kind==='cloud'&&values.volumeNoise){if(!global.noiseSaved){global.noiseSaved=values.volumeNoise;}delete values.volumeNoise;}
    meshes.push({kind,gi,matrix:o.matrixWorld.toArray(),view:new THREE.Matrix4().multiplyMatrices(frame.c.matrixWorldInverse,o.matrixWorld).toArray(),uniforms:values,side:o.material.side,depthWrite:o.material.depthWrite,transparent:o.material.transparent,distance:o.getWorldPosition(new THREE.Vector3()).distanceTo(frame.c.getWorldPosition(new THREE.Vector3()))});
  });
  fs.writeFileSync(process.argv[3],JSON.stringify({meshes,geometry,projection:frame.c.projectionMatrix.elements,view:frame.c.matrixWorldInverse.elements,camera:frame.c.getWorldPosition(new THREE.Vector3()).toArray(),noise:global.noiseSaved}));
}
console.log('Extracted:',unique.map(x=>x.type).join(', '));
