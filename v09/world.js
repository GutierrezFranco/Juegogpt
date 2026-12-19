/* Real geographic world, imagery hierarchy; no fictional vegetation, lake or villages. */
(function(root){
'use strict';
const G=root.FlightGeo,P=root.FlightPhysics,T=root.THREE;
const sunDir=new T.Vector3(-.58,.53,-.62).normalize();
function create(scene){
 const b=G.bounds(), nodes=[], queue=[], detailQueue=[];
 let active=0,failed=0,loaded=0,visible=0,quality=1,last=0,compatible=false;
 const mat=new T.MeshStandardMaterial({color:0x777b68,roughness:1,metalness:0,vertexColors:true});
 // Meters, not screen pixels. Add a subtle sub-satellite-resolution surface
 // texture which disappears smoothly as the viewing distance increases.
 const detailBytes=new Uint8Array(128*128*4);let seed=943;
 for(let i=0;i<128*128;i++){seed=(seed*1664525+1013904223)>>>0;const a=112+Math.floor(seed/4294967296*32);detailBytes.set([a,a,a,255],i*4);}
 const detail=new T.DataTexture(detailBytes,128,128,T.RGBAFormat);detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.magFilter=T.LinearFilter;detail.minFilter=T.LinearMipmapLinearFilter;detail.generateMipmaps=true;detail.needsUpdate=true;
 function detailMaterial(m){
  m.onBeforeCompile=shader=>{
   shader.uniforms.pulsoGroundDetail={value:detail};shader.uniforms.pulsoForest={value:macro[0]};shader.uniforms.pulsoRock={value:macro[1]};shader.uniforms.pulsoGrass={value:macro[2]};shader.uniforms.pulsoFields={value:macro[3]};
   shader.vertexShader='varying vec3 pulsoWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','pulsoWorld=(modelMatrix*vec4(transformed,1.0)).xyz;\n#include <project_vertex>');
   shader.fragmentShader='uniform sampler2D pulsoGroundDetail,pulsoForest,pulsoRock,pulsoGrass,pulsoFields; varying vec3 pulsoWorld;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n float pulsoDistance=length(cameraPosition-pulsoWorld);float pulsoFade=1.0-smoothstep(500.0,5200.0,pulsoDistance);vec3 base=diffuseColor.rgb;float veg=smoothstep(0.0,.13,base.g-base.r);float wet=smoothstep(.01,.10,base.b-base.r);float high=smoothstep(150.0,850.0,pulsoWorld.y);vec3 fine=texture2D(pulsoGrass,pulsoWorld.xz/42.0).rgb;vec3 forest=texture2D(pulsoForest,pulsoWorld.xz/135.0).rgb;vec3 rock=texture2D(pulsoRock,pulsoWorld.xz/180.0).rgb;vec3 field=texture2D(pulsoFields,pulsoWorld.xz/280.0).rgb;vec3 pattern=mix(mix(fine,field,.28*(1.0-high)),mix(rock,forest,veg),high*.75+veg*.20);float lum=dot(pattern,vec3(.299,.587,.114));float contrast=clamp((lum-.44)*.9,-.25,.25);float pulsoGrain=texture2D(pulsoGroundDetail,pulsoWorld.xz/18.0).r;diffuseColor.rgb*=1.0+(contrast+(pulsoGrain-.5)*.22)*pulsoFade*(1.0-wet);');
  };m.customProgramCacheKey=()=> 'pulso-terrain-detail-v09';return m;
 }
 const loader=new T.TextureLoader();loader.setCrossOrigin('anonymous');
 const macro=['woodland','granite','meadow','fields'].map(n=>{const t=loader.load('../assets/'+n+'.jpg');t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;});

 const status=document.getElementById('geo-status');
 function tex(level,x,z){return new Promise((resolve,reject)=>{let finished=false;const timeout=setTimeout(()=>{finished=true;reject(Error('imagen: tiempo agotado'));},18000);loader.load(G.imageUrl(level,x,z),t=>{if(finished){t.dispose();return;}finished=true;clearTimeout(timeout);t.encoding=T.sRGBEncoding;t.anisotropy=4;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;resolve(t);},undefined,e=>{if(finished)return;finished=true;clearTimeout(timeout);reject(e);});});}
 function createNode(level,x,z,parent=null){
  const div=2**(level-G.Z),size=b.tileSize/div,x0=(x/div-b.ox)*b.tileSize,z0=(z/div-b.oz)*b.tileSize;
  const res=64,geo=new T.PlaneGeometry(size,size,res,res);geo.rotateX(-Math.PI/2);
  const a=geo.attributes.position,c=new Float32Array(a.count*3);
  for(let i=0;i<a.count;i++){const wx=x0+size/2+a.getX(i),wz=z0+size/2+a.getZ(i);const h=P.terrain(wx,wz);a.setY(i,h);const shade=Math.min(1,Math.max(0,(h+100)/1400));c.set([.72+shade*.13,.80-shade*.13,.66-shade*.12],i*3);}
  // Shared edge samples: finer tiles use the parent grid at their outer boundaries.
  if(parent){
    const pg=parent.mesh.geometry.attributes.position,pr=parent.res;
    const sample=(wx,wz)=>{const px=Math.min(pr,Math.max(0,(wx-parent.x0)/parent.size*pr)),pz=Math.min(pr,Math.max(0,(wz-parent.z0)/parent.size*pr));const ix=Math.floor(px),iz=Math.floor(pz),u=px-ix,v=pz-iz,jx=Math.min(pr,ix+1),jz=Math.min(pr,iz+1);const f=(i,j)=>pg.getY(j*(pr+1)+i);return (f(ix,iz)*(1-u)+f(jx,iz)*u)*(1-v)+(f(ix,jz)*(1-u)+f(jx,jz)*u)*v;};
    for(let j=0;j<=res;j++)for(let i=0;i<=res;i++){
      const edge=(x%2===0&&i===0)||(x%2===1&&i===res)||(z%2===0&&j===0)||(z%2===1&&j===res);
      if(edge){const k=j*(res+1)+i;a.setY(k,sample(x0+size/2+a.getX(k),z0+size/2+a.getZ(k)));}
    }
  }
  geo.setAttribute('color',new T.BufferAttribute(c,3));geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,mat);mesh.position.set(x0+size/2,0,z0+size/2);mesh.visible=!parent;scene.add(mesh);
  const n={level,x,z,x0,z0,size,res,mesh,parent,children:null,state:0,dist:Infinity};nodes.push(n);return n;
 }
 // Coverage exactly matches the physics limit; extra elevation tiles are for interpolation.
 const roots=[];
 for(let z=b.minZ+1;z<b.maxZ;z++)for(let x=b.minX+1;x<b.maxX;x++){const n=createNode(12,x,z);roots.push(n);queue.push(n);}
 const coarse=new Map(),coarseTextures=new Map();
 function coarseKey(n){return Math.floor(n.x/4)+','+Math.floor(n.z/4);}
 for(const n of roots){const k=coarseKey(n);if(!coarse.has(k))coarse.set(k,{x:Math.floor(n.x/4),z:Math.floor(n.z/4)});}
 function applyCoarse(n,t){if(n.state===2)return;const c=t.clone();c.offset.set((n.x%4)/4,(3-n.z%4)/4);c.repeat.set(.25,.25);c.needsUpdate=true;coarseTextures.set(n,c);n.mesh.material=detailMaterial(new T.MeshStandardMaterial({map:c,color:0xffffff,roughness:1,metalness:0}));}
 const ready=(async()=>{let jobs=[...coarse.entries()],next=0,done=0;const p=document.getElementById('geo-loading');async function worker(){while(next<jobs.length){const [k,a]=jobs[next++];try{const t=await tex(10,a.x,a.z);for(const n of roots)if(coarseKey(n)===k)applyCoarse(n,t);}catch(e){}done++;if(p)p.textContent='Preparando horizonte satelital: '+done+' / '+jobs.length;}}await Promise.all(Array.from({length:4},worker));if(status)status.dataset.coarse=String(coarseTextures.size);})();
 function split(n){if(n.children||n.level>=14)return;n.children=[];for(let j=0;j<2;j++)for(let i=0;i<2;i++){const c=createNode(n.level+1,n.x*2+i,n.z*2+j,n);n.children.push(c);detailQueue.push(c);}}
 const trunkGeo=new T.CylinderGeometry(.12,.21,3,5),leafGeo=new T.IcosahedronGeometry(1,0),trunkMat=new T.MeshStandardMaterial({color:0x67533e,roughness:1}),leafMat=new T.MeshStandardMaterial({color:0x566c3f,roughness:1});
 const dummy=new T.Object3D();
 function plant(n,tex){try{
  const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(tex.image,0,0,128,128);const d=ctx.getImageData(0,0,128,128).data,pts=[];let rand=((n.x*1836311903)^(n.z*2971215073))>>>0;
  const r=()=>{rand=(rand*1664525+1013904223)>>>0;return rand/4294967296;};
  for(let i=0;i<1700&&pts.length<480;i++){const u=r(),v=r(),a=(Math.floor(v*128)*128+Math.floor(u*128))*4,red=d[a],green=d[a+1],blue=d[a+2];if(green<red*1.05||green<blue*1.15||green>182||green<40)continue;
   const x=n.x0+u*n.size,z=n.z0+v*n.size;if(Math.abs(x)<380&&Math.abs(z+1020)<2450)continue;
   const h=P.terrain(x,z);if(h<25||Math.abs(P.terrain(x+8,z)-h)>5)continue;pts.push([x,h,z,.6+r()*1.2]);}
  if(!pts.length)return;
  const g=new T.Group(),trunk=new T.InstancedMesh(trunkGeo,trunkMat,pts.length),leaf=new T.InstancedMesh(leafGeo,leafMat,pts.length);trunk.frustumCulled=leaf.frustumCulled=false;
  pts.forEach(([x,h,z,s],i)=>{dummy.rotation.set(0,r()*6.28,0);dummy.position.set(x,h+1.5*s,z);dummy.scale.setScalar(s);dummy.updateMatrix();trunk.setMatrixAt(i,dummy.matrix);dummy.position.y=h+3.4*s;dummy.scale.set(2.1*s,2.5*s,2.1*s);dummy.updateMatrix();leaf.setMatrixAt(i,dummy.matrix);});
  g.add(trunk,leaf);g.visible=false;scene.add(g);n.vegetation=g;
 }catch(e){/* Imagery without readable pixels remains usable. */}}
 function distance(n,s){return Math.hypot(Math.max(0,n.x0-s.x,s.x-n.x0-n.size),Math.max(0,n.z0-s.z,s.z-n.z0-n.size));}
 function update(s){
  const now=performance.now();if(now-last<350)return;last=now;
  function visit(n,on){n.dist=distance(n,s);const wants=on&&n.level<14&&n.dist<(n.level===12?(quality<.9?3500:6500):2200);
   if(wants&&n.state===2)split(n);
   const childrenReady=wants&&n.children&&n.children.every(c=>c.state===2);
   n.mesh.visible=on&&!childrenReady;if(n.vegetation)n.vegetation.visible=n.mesh.visible&&n.dist<2800&&quality>=.75;
   if(n.children)for(const c of n.children)visit(c,!!childrenReady);
  }
  for(const n of roots)visit(n,true);
  // Keep base imagery ahead of refinement. Limit traffic to three concurrent requests.
  queue.sort((a,b)=>a.dist-b.dist);detailQueue.sort((a,b)=>a.dist-b.dist);
  while(active<3&&(queue.length||detailQueue.length)){
   const useDetail=detailQueue.length&&(!queue.length||(detailQueue[0].dist<6500&&queue[0].dist>8500));const n=useDetail?detailQueue.shift():queue.shift();if(n.state!==0)continue;
   n.state=1;active++;
   tex(n.level,n.x,n.z).then(t=>{if(coarseTextures.has(n)){coarseTextures.get(n).dispose();coarseTextures.delete(n);n.mesh.material.dispose();}n.mesh.material=detailMaterial(new T.MeshStandardMaterial({map:t,color:0xffffff,roughness:1,metalness:0}));if(n.level===14)plant(n,t);n.state=2;loaded++;}).catch(()=>{n.state=3;failed++;}).finally(()=>active--);
  }
  visible=nodes.filter(n=>n.mesh.visible&&n.state===2).length;
  if(status)status.textContent='Córdoba real · imágenes '+loaded+(failed?' · '+failed+' sin imagen':'')+' · '+visible+' visibles';
 }
 return {ready,update,updateTrees(){},setQuality(q){quality=q;},setCloudShadow(){},setCompatibility(on){compatible=!!on;},checkRenderer(){return {compatible,automatic:false};}};
}
root.FlightWorld={create,sunDir};
})(window);
