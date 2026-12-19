/* Independent AC3D reader. Source assets are GPL-2.0-or-later, unmodified.
   Coordinates: AC x fore/aft (negative forward), y up, z left.
   Three coordinates: x right, y up, z aft. */
(function(root){
'use strict';
function parse(text){
 const lines=text.replace(/\r/g,'').split('\n'),materials=[],objects=[];let at=1;
 const next=()=>{while(at<lines.length&&!lines[at].trim())at++;return lines[at++]?.trim()||'';};
 const words=s=>s.trim().split(/\s+/);
 const quoted=s=>s.match(/"([^"]*)"/)?.[1]||'';
 function object(header){
  if(!header.startsWith('OBJECT '))throw Error('AC object expected: '+header);
  const o={type:header.slice(7),name:'',texture:'',loc:[0,0,0],rot:[1,0,0,0,1,0,0,0,1],repeat:[1,1],offset:[0,0],vertices:[],surfaces:[],children:[]};
  for(;;){const l=next();if(!l)throw Error('Truncated AC object');const w=words(l),k=w[0];
   if(k==='name')o.name=quoted(l);
   else if(k==='texture')o.texture=quoted(l);
   else if(k==='loc')o.loc=w.slice(1).map(Number);
   else if(k==='rot')o.rot=w.slice(1).map(Number);
   else if(k==='texrep')o.repeat=w.slice(1).map(Number);
   else if(k==='texoff')o.offset=w.slice(1).map(Number);
   else if(k==='data'){let n=+w[1],bytes=0;while(bytes<n&&at<lines.length){bytes+=lines[at++].length+1;}}
   else if(k==='numvert'){for(let i=0;i<+w[1];i++)o.vertices.push(words(next()).map(Number));}
   else if(k==='numsurf'){for(let i=0;i<+w[1];i++){
     const surf=next(),mat=next(),refs=next();
     if(!surf.startsWith('SURF ')||!mat.startsWith('mat ')||!refs.startsWith('refs '))throw Error('Invalid surface');
     const a={flags:Number(surf.slice(5)),mat:+mat.slice(4),refs:[]};
     for(let j=0;j<+refs.slice(5);j++)a.refs.push(words(next()).map(Number));
     o.surfaces.push(a);
   }}
   else if(k==='kids'){for(let i=0;i<+w[1];i++)o.children.push(object(next()));return o;}
  }
 }
 while(at<lines.length){const l=next();if(!l)break;if(l.startsWith('MATERIAL ')){const w=words(l),r=w.indexOf('rgb'),tr=w.indexOf('trans');materials.push({name:quoted(l),rgb:w.slice(r+1,r+4).map(Number),trans:tr<0?0:+w[tr+1]});}else if(l.startsWith('OBJECT '))objects.push(object(l));}
 if(!objects.length)throw Error('No AC3D geometry');return {materials,objects};
}
function build(data,T,base,loader,filter=()=>true){
 const rootGroup=new T.Group(),cache=new Map(),mats=new Map();let triangles=0;
 function texture(path){if(!path)return null;const url=new URL(path,base).href;if(!cache.has(url)){const t=loader.load(url);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;cache.set(url,t);}return cache.get(url);}
 function visit(o,parent){
  const g=new T.Group();g.name=o.name;const r=o.rot;
  const m=new T.Matrix4().set(r[0],r[1],r[2],o.loc[0],r[3],r[4],r[5],o.loc[1],r[6],r[7],r[8],o.loc[2],0,0,0,1);
  g.matrix.copy(m);g.matrixAutoUpdate=false;parent.add(g);
  if(filter(o)){
   const batches=new Map();
   for(const s of o.surfaces){if((s.flags&15)!==0||s.refs.length<3)continue;const key=s.mat+':'+(s.flags&32)+':'+(s.flags&16);let b=batches.get(key);if(!b){b={pos:[],uv:[],ind:[],lookup:new Map(),surface:s};batches.set(key,b);}
    function vert(ref){const [i,u,v]=ref;const p=o.vertices[i];if(!p||p.some(x=>!Number.isFinite(x)))throw Error('Invalid AC vertex');const k=(s.flags&16)?ref.join(','):b.pos.length/3;if(b.lookup.has(k))return b.lookup.get(k);const idx=b.pos.length/3;b.pos.push(...p);b.uv.push(u*o.repeat[0]+o.offset[0],v*o.repeat[1]+o.offset[1]);b.lookup.set(k,idx);return idx;}
    for(let i=1;i<s.refs.length-1;i++){b.ind.push(vert(s.refs[0]),vert(s.refs[i]),vert(s.refs[i+1]));triangles++;}
   }
   for(const b of batches.values()){
    const s=b.surface,mat=data.materials[s.mat]||{rgb:[.4,.4,.4],trans:0};
    const key=o.texture+':'+s.mat+':'+(s.flags&32);
    if(!mats.has(key)){const color=new T.Color(...mat.rgb);color.convertSRGBToLinear();mats.set(key,new T.MeshStandardMaterial({color,map:texture(o.texture),roughness:.72,metalness:.05,side:T.DoubleSide,transparent:mat.trans>.01,opacity:1-mat.trans,alphaTest:o.texture.includes('f16trans')?.15:0}));}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));geo.setIndex(b.ind);geo.computeVertexNormals();geo.computeBoundingSphere();g.add(new T.Mesh(geo,mats.get(key)));
   }
  }
  for(const child of o.children)visit(child,g);
 }
 for(const o of data.objects)visit(o,rootGroup);
 return {group:rootGroup,triangles};
}
function acToThree(T){return new T.Matrix4().set(0,0,-1,0,0,1,0,0,1,0,0,0,0,0,0,1);}
async function load(T){
 const dir=new URL('../v08/assets/flightgear/',location.href),extras=new URL('../v09/assets/flightgear/',location.href),loader=new T.TextureLoader(),core='Models/Cockpit/Main/cockpit.ac',mfd='Models/Cockpit/Avionics/MFD/mfd.ac';
 const get=async (path,base=dir)=>{const url=new URL(path,base),res=await fetch(url);if(!res.ok)throw Error('Missing model '+path);return {data:parse(await res.text()),url};};
 const [a,b,icp,stick]=await Promise.all([get(core),get(mfd),get('Models/Cockpit/Panels/icp.ac',extras),get('Models/Cockpit/Main/F-16-FS.ac',extras)]);
 const shell=build(a.data,T,a.url,loader,o=>o.name!=='hud-optic');
 const group=new T.Group();group.name='FlightGear F-16 cockpit (source geometry)';
 const fixed=new T.Group();fixed.applyMatrix4(acToThree(T));fixed.position.set(0,-.8579,4.105);fixed.add(shell.group);group.add(fixed);
 const frames=[];
 for(const side of [-1,1]){
  const q=build(b.data,T,b.url,loader,o=>!o.texture.includes('tranbg'));
  const pivot=new T.Group();pivot.position.set(side*.157,-.3779,-.650);pivot.rotation.x=.241;
  q.group.applyMatrix4(acToThree(T));pivot.add(q.group);group.add(pivot);frames.push(pivot);
 }
 // Install the actual upstream ICP and side stick at their model offsets.
 const entry=build(icp.data,T,icp.url,loader,o=>!['a-a','a-g'].includes(o.name));entry.group.applyMatrix4(acToThree(T));entry.group.position.set(0,-.2079,-.446);group.add(entry.group);
 const grip=build(stick.data,T,stick.url,loader);grip.group.applyMatrix4(acToThree(T));const gripPivot=new T.Group();gripPivot.position.set(.239,-.5889,-.329);gripPivot.add(grip.group);group.add(gripPivot);
 // Soft bounce illumination prevents black, textureless-looking panels in daylight.
 group.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(m.map){m.emissive=new T.Color(0x626262);m.emissiveMap=m.map;m.emissiveIntensity=.22;}else{m.emissive=new T.Color(0x1e2426);m.emissiveIntensity=.12;}});
 return {group,frames,gripPivot,triangles:shell.triangles+entry.triangles+grip.triangles,source:'FlightGear F-16'};
}
const api={parse,build,load,acToThree};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FlightGearCockpit=api;
})(typeof window!=='undefined'?window:globalThis);
