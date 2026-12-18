/* Original regional terrain, generated aerial material textures, common collision heightfield. */
(function(root){
'use strict';
const P=root.FlightPhysics,THREE=root.THREE,clamp=P.clamp;
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}}
function fract(n){return n-Math.floor(n);}
function hash(x,z){return fract(Math.sin(x*127.1+z*311.7)*43758.5453);}
function noise(x,z){let i=Math.floor(x),j=Math.floor(z),a=fract(x),b=fract(z);a=a*a*(3-2*a);b=b*b*(3-2*b);const m=(x,y,t)=>x+(y-x)*t;return m(m(hash(i,j),hash(i+1,j),a),m(hash(i,j+1),hash(i+1,j+1),a),b);}
function rough(x,z){return .57*noise(x,z)+.27*noise(x*2.13,z*2.13)+.11*noise(x*4.73,z*4.73)+.05*noise(x*9.4,z*9.4);}
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const sunDir=new THREE.Vector3(-.58,.53,-.62).normalize();
function texture(name,base){
  // Stable procedural fallback while optimized JPEG assets load or if a connection fails.
  const N=64,bytes=new Uint8Array(N*N*4),r=rng(73);
  for(let i=0;i<N*N;i++){let a=.82+r()*.28;bytes[i*4]=base[0]*a;bytes[i*4+1]=base[1]*a;bytes[i*4+2]=base[2]*a;bytes[i*4+3]=255;}
  const t=new THREE.DataTexture(bytes,N,N,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.MirroredRepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;
}
function terrainMaterial(){
  const uniforms={wood:{value:texture('woodland',[72,100,37])},rock:{value:texture('granite',[135,130,112])},grass:{value:texture('meadow',[126,130,71])},farm:{value:texture('fields',[115,130,67])},sunDir:{value:sunDir},lightColor:{value:new THREE.Color(0xffefda)},hazeColor:{value:new THREE.Vector3(.25,.39,.48)},cloudShadow:{value:null},shadowOrigin:{value:new THREE.Vector2(-32000,-32000)},shadowScale:{value:64000}};
  const assets=[['wood','woodland'],['rock','granite'],['grass','meadow'],['farm','fields']];
  // Use fallback pixels immediately; no await/network dependency in the render loop.
  if(typeof Image!=='undefined')for(const [key,name] of assets){
    new THREE.TextureLoader().load('assets/'+name+'.jpg?v=04',tex=>{tex.wrapS=tex.wrapT=THREE.MirroredRepeatWrapping;tex.anisotropy=8;tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;uniforms[key].value.dispose();uniforms[key].value=tex;},undefined,()=>{});
  }
  // World-space texture coordinates with two scales, biome blending, terrain-normal lighting, and haze.
  const mat=new THREE.ShaderMaterial({uniforms,vertexShader:`
    varying vec3 wPos;varying vec3 wNormal;
    void main(){vec4 p=modelMatrix*vec4(position,1.0);wPos=p.xyz;wNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}
  `,fragmentShader:`
    uniform sampler2D wood;uniform sampler2D rock;uniform sampler2D grass;uniform sampler2D farm;uniform sampler2D cloudShadow;
    uniform vec3 sunDir,lightColor,hazeColor;uniform vec2 shadowOrigin;uniform float shadowScale;
    varying vec3 wPos,wNormal;
    float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
    float fractal(vec2 p){return noise2(p)*.58+noise2(p*2.07+13.0)*.27+noise2(p*4.2-9.0)*.15;}
    vec3 lin(vec3 c){return pow(max(c,vec3(.001)),vec3(2.2));}
    void main(){
      vec2 p=wPos.xz;vec3 n=normalize(wNormal);float h=wPos.y;
      float big=fractal(p/1900.0+vec2(5.0,19.0));float biomePatch=fractal(p/440.0+vec2(7.1,3.0));
      float slope=1.0-max(0.0,n.y);
      float wooded=smoothstep(.45,.64,big*.69+biomePatch*.31)*smoothstep(25.0,150.0,h)*(1.0-smoothstep(.13,.31,slope));
      float rocky=max(smoothstep(.065,.32,slope),smoothstep(1100.0,1750.0,h)*.78)*smoothstep(.28,.62,biomePatch)*.91;
      float agriculture=(1.0-smoothstep(.015,.12,slope))*(1.0-smoothstep(110.0,400.0,h))*smoothstep(.38,.57,big)*smoothstep(100.0,530.0,abs(p.x));
      float dist=length(cameraPosition-wPos);
      vec2 r=mat2(.82,-.57,.57,.82)*p;
      vec3 meadow=lin(texture2D(grass,p/115.0).rgb);
      vec3 detail=lin(texture2D(grass,r/21.0).rgb);
      meadow=mix(meadow,detail,.40*(1.0-smoothstep(650.0,3200.0,dist)));
      // World-locked near-field detail supplies optical flow along the runway and low flight.
      if(dist<900.0){vec3 closeGrass=lin(texture2D(grass,r/3.2).rgb);meadow=mix(meadow,closeGrass,.48*(1.0-smoothstep(80.0,900.0,dist)));}
      vec3 forest=lin(texture2D(wood,r/340.0).rgb);
      vec3 stone=lin(texture2D(rock,p/230.0).rgb);vec3 cliff=lin(texture2D(rock,(abs(n.x)>abs(n.z)?wPos.zy:wPos.xy)/190.0).rgb);stone=mix(stone,cliff,smoothstep(.13,.48,slope)*.83);
      vec3 fieldA=lin(texture2D(farm,p/780.0).rgb);vec3 fieldB=lin(texture2D(farm,r/1150.0+vec2(.37,.17)).rgb);vec3 field=mix(fieldA,fieldB,smoothstep(.35,.65,noise2(p/1800.0)));
      vec3 col=mix(meadow,field,agriculture*.93);
      col=mix(col,forest,wooded*.97);col=mix(col,stone,rocky*.95);
      col*=mix(.63,1.23,noise2(p/720.0));col*=mix(.91,1.08,noise2(p/120.0));
      float beach=(1.0-smoothstep(0.0,7.0,h))*smoothstep(1900.0,2600.0,abs(p.x));
      col=mix(col,vec3(.30,.23,.135),beach*.73);
      float shade=texture2D(cloudShadow,clamp((p-shadowOrigin)/shadowScale,vec2(.0),vec2(1.0))).r;
      float direct=max(0.0,dot(n,sunDir))*mix(.44,1.0,shade);
      col*=vec3(.39,.48,.57)+direct*vec3(1.09,1.03,.84);
      float fog=1.0-exp(-dist*.000024*exp(-max(0.0,h+cameraPosition.y)*.00009));
      col=mix(col,hazeColor,pow(clamp(fog,0.0,1.0),1.02)*.85);
      gl_FragColor=vec4(col,1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }
  `});
  // Full light fallback texture; replaced by projected cloud shadows.
  const blank=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1,THREE.RGBAFormat);blank.needsUpdate=true;uniforms.cloudShadow.value=blank;
  return mat;
}
function create(scene){
  const mat=terrainMaterial(),tiles=[],size=4000,half=32000,count=16,BASE=24,FINE=96;
  let compatible=false,autoFallback=false;
  const simpleMat=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:mat.uniforms.grass.value,roughness:1,metalness:0});
  function prepareSimple(geo,tile){
    if(geo.getAttribute('color'))return;const pos=geo.attributes.position,uv=geo.attributes.uv,col=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){const x=pos.getX(i)+tile.x,z=pos.getZ(i)+tile.z,h=pos.getY(i),n=rough(x/1700,z/1700);const rock=smooth(810,1550,h);uv.setXY(i,x/115,z/115);col[i*3]=.61+.20*n+rock*.13;col[i*3+1]=.68+.16*n-rock*.10;col[i*3+2]=.43+.25*n+rock*.23;}
    uv.needsUpdate=true;geo.setAttribute('color',new THREE.BufferAttribute(col,3));
  }
  function setCompatibility(on,automatic=false){if(automatic)autoFallback=true;on=!!on||autoFallback;if(on===compatible)return;compatible=on;
    for(const t of tiles){if(on){prepareSimple(t.low,t);prepareSimple(t.mesh.geometry,t);}t.mesh.material=on?simpleMat:mat;}
    if(on)simpleMat.map=mat.uniforms.grass.value;
  }
  function checkRenderer(renderer){const program=renderer.properties?.get(mat)?.currentProgram;if(!compatible&&program?.diagnostics?.runnable===false){setCompatibility(true,true);console.warn('Pulso Flight: terreno compatible activado al detectar un shader no compilado');}return {compatible,automatic:autoFallback};}
  function geometry(tile,res){
    const geo=new THREE.PlaneGeometry(size,size,res,res);geo.rotateX(-Math.PI/2);const a=geo.attributes.position;
    for(let i=0;i<a.count;i++)a.setY(i,P.terrain(a.getX(i)+tile.x,a.getZ(i)+tile.z));
    geo.computeVertexNormals();if(compatible)prepareSimple(geo,tile);return geo;
  }
  function stitch(geo,res){
    if(res===BASE)return;const a=geo.attributes.position,step=res/BASE;
    for(let row=0;row<=res;row++)for(let col=0;col<=res;col++){
      if(row!==0&&row!==res&&col!==0&&col!==res)continue;
      if(row===0||row===res){const lo=Math.floor(col/step)*step,hi=Math.min(res,lo+step),t=(col-lo)/step;const h1=a.getY(row*(res+1)+lo),h2=a.getY(row*(res+1)+hi);a.setY(row*(res+1)+col,h1+(h2-h1)*t);}
      else{const lo=Math.floor(row/step)*step,hi=Math.min(res,lo+step),t=(row-lo)/step;const h1=a.getY(lo*(res+1)+col),h2=a.getY(hi*(res+1)+col);a.setY(row*(res+1)+col,h1+(h2-h1)*t);}
    }a.needsUpdate=true;geo.computeVertexNormals();
  }
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){const t={x:-half+(i+.5)*size,z:-half+(j+.5)*size,res:BASE};t.low=geometry(t,BASE);t.mesh=new THREE.Mesh(t.low,mat);t.mesh.position.set(t.x,0,t.z);scene.add(t.mesh);tiles.push(t);}
  let cx=Infinity,cz=Infinity,queue=[],quality=1;
  function update(s){
    const nx=Math.floor(s.x/size),nz=Math.floor(s.z/size);
    if(nx!==cx||nz!==cz){cx=nx;cz=nz;queue=tiles.map(t=>({t,wanted:Math.hypot(t.x-s.x,t.z-s.z)<(quality<.9?4800:6600)?FINE:BASE})).filter(e=>e.t.res!==e.wanted).sort((a,b)=>Math.hypot(a.t.x-s.x,a.t.z-s.z)-Math.hypot(b.t.x-s.x,b.t.z-s.z));}
    if(queue.length){const {t,wanted}=queue.shift();if(t.res!==wanted){if(t.res!==BASE)t.mesh.geometry.dispose();const g=wanted===BASE?t.low:geometry(t,wanted);if(wanted!==BASE)stitch(g,wanted);t.mesh.geometry=g;t.res=wanted;}}
  }
  function setQuality(n){quality=n;cx=Infinity;}
  function setCloudShadow(tex,dx=0,dz=0){if(tex)mat.uniforms.cloudShadow.value=tex;mat.uniforms.shadowOrigin.value.set(-32000+dx,-32000+dz);}
  const rand=rng(822),dummy=new THREE.Object3D();
  // Multi-crown trees, shading and variable species/sizes; placed in groves, not a regular pattern.
  const crownGeo=new THREE.IcosahedronGeometry(1,1),trunkGeo=new THREE.CylinderGeometry(.15,.28,3.3,6),treeMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.98}),trunkMat=new THREE.MeshStandardMaterial({color:0x66523b,roughness:1});
  const placements=[];
  for(let i=0;i<1600;i++){const side=i%2?1:-1,x=side*(83+rand()*360),z=760-rand()*5500;if(x>0&&x<270&&z>-1050&&z<620)continue;if(rough(x*.005,z*.005)<.35)continue;placements.push([x,z]);}
  // Extra dense vegetation along the valley route and lower slopes, where low flight needs parallax.
  for(let i=0;i<11000;i++){const x=(rand()-.5)*9500,z=1900-rand()*14900,h=P.terrain(x,z);if(Math.abs(x)<570||h<12||h>1150||rough(x*.0023,z*.0023)<.50)continue;placements.push([x,z]);}
  for(let i=0;i<14000;i++){const x=(rand()-.5)*26000,z=(rand()-.5)*32000,h=P.terrain(x,z);if(Math.abs(x)<450||h<9||h>1450||rough(x*.001,z*.001)<.53)continue;placements.push([x,z]);}
  // Spatial cells with a cheap distant LOD. r128 InstancedMesh does not frustum-cull instances.
  // Separate the batches rather than submitting every tree in the 64 km world every frame.
  const treeCells=[],byCell=new Map(),cellSize=1400,farGeo=new THREE.IcosahedronGeometry(1,0);
  for(const [x,z] of placements){const key=Math.floor(x/cellSize)+','+Math.floor(z/cellSize);let list=byCell.get(key);if(!list){list=[];byCell.set(key,list);}const h=P.terrain(x,z),scale=.58+rand()*1.35,rot=rand()*6.28;
    const color=new THREE.Color().setHSL(.20+rand()*.10,.34+rand()*.22,.23+rand()*.12).convertSRGBToLinear();list.push({x,z,h,scale,rot,color});}
  for(const list of byCell.values()){
    const crowns=new THREE.InstancedMesh(crownGeo,treeMat,list.length*2),trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,list.length),far=new THREE.InstancedMesh(farGeo,treeMat,list.length);
    const bounds=new THREE.Box3();
    for(let i=0;i<list.length;i++){
      const {x,z,h,scale,rot,color}=list[i];bounds.expandByPoint(new THREE.Vector3(x-6*scale,h,z-6*scale));bounds.expandByPoint(new THREE.Vector3(x+6*scale,h+10*scale,z+6*scale));
      dummy.rotation.set(0,rot,0);dummy.position.set(x,h+1.5*scale,z);dummy.scale.setScalar(scale);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
      for(let j=0;j<2;j++){dummy.position.set(x+(j?.7:-.6)*scale,h+(j?6.0:4.6)*scale,z+(j?-.5:.5)*scale);dummy.scale.set((j?2.1:2.75)*scale,(j?2.5:2.9)*scale,(j?2:2.5)*scale);dummy.updateMatrix();crowns.setMatrixAt(i*2+j,dummy.matrix);crowns.setColorAt(i*2+j,color.clone().multiplyScalar(j?1.18:.85));}
      dummy.position.set(x,h+4.9*scale,z);dummy.scale.set(3.0*scale,4.2*scale,2.9*scale);dummy.updateMatrix();far.setMatrixAt(i,dummy.matrix);far.setColorAt(i,color);
    }
    const sphere=bounds.getBoundingSphere(new THREE.Sphere());scene.add(crowns,trunks,far);treeCells.push({crowns,trunks,far,sphere,detail:false});
  }
  const treeFrustum=new THREE.Frustum(),treeMatrix=new THREE.Matrix4(),treeEye=new THREE.Vector3();
  function updateTrees(camera){
    camera.getWorldPosition(treeEye);treeFrustum.setFromProjectionMatrix(treeMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const cell of treeCells){const d=cell.sphere.center.distanceTo(treeEye)-cell.sphere.radius,visible=d<(quality<.9?9000:14500)&&treeFrustum.intersectsSphere(cell.sphere);
      const limit=quality<.9?950:quality>1?3000:1750;
      cell.detail=d<limit+(cell.detail?300:0);
      cell.crowns.visible=cell.trunks.visible=visible&&cell.detail;cell.far.visible=visible&&!cell.detail;
    }
  }
  const c=new THREE.Color();
  // Layered regional roads: verge, actual asphalt, center markings on flat approaches.
  const roadMaterial=new THREE.MeshStandardMaterial({color:0x555b59,roughness:.93,side:THREE.DoubleSide});
  const roadEdge=new THREE.MeshStandardMaterial({color:0x9d977d,roughness:1,side:THREE.DoubleSide});
  const lineMat=new THREE.MeshStandardMaterial({color:0xd6cbb1,roughness:1,side:THREE.DoubleSide});
  function road(points,width){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
    function strip(w,mat,offset,y){
      const v=[],idx=[],segments=Math.ceil(curve.getLength()/18);
      for(let i=0;i<=segments;i++){const t=i/segments,p=curve.getPoint(t),d=curve.getTangent(t),nx=-d.z,nz=d.x;for(const sign of [-1,1]){const x=p.x+nx*(w*.5*sign+offset),z=p.z+nz*(w*.5*sign+offset);v.push(x,P.terrain(x,z)+y,z);}if(i){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k);}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();scene.add(new THREE.Mesh(g,mat));
    }
    strip(width+3,roadEdge,0,.24);strip(width,roadMaterial,0,.32);strip(.22,lineMat,0,.39);
    return curve;
  }
  const south=road([[410,1800],[420,400],[420,-2000],[460,-3750],[850,-5400],[1300,-7700]],9);
  road([[-430,1900],[-410,-1200],[-480,-3750],[-950,-5400],[-1350,-8600]],8);
  road([[480,-3500],[1100,-3550],[1700,-3900],[2200,-4700]],7);
  // Roadside delineators and airport fence posts provide near/middle-distance scale.
  const roadside=[];for(let i=0;i<=180;i++){const t=i/180,p=south.getPoint(t),d=south.getTangent(t);for(const side of [-1,1])roadside.push([p.x-d.z*side*7,p.z+d.x*side*7]);}
  for(let z=670;z>-2820;z-=18)for(const side of [-1,1])roadside.push([side*75,z]);
  const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.18,1.05,.18),new THREE.MeshStandardMaterial({color:0xe3dfce,roughness:.86}),roadside.length);
  const caps=new THREE.InstancedMesh(new THREE.BoxGeometry(.21,.20,.21),new THREE.MeshStandardMaterial({color:0x5d6868,roughness:.82}),roadside.length);
  roadside.forEach(([x,z],i)=>{dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.position.set(x,P.terrain(x,z)+.52,z);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);dummy.position.y+=.5;dummy.updateMatrix();caps.setMatrixAt(i,dummy.matrix);});scene.add(posts,caps);
  // Neighborhoods and rural villages with different roof heights and ground placement.
  const houses=[];
  for(const [cx,cz,rows,cols] of [[850,-3550,10,12],[1650,-4200,8,9],[-750,-2700,8,6],[900,1250,7,8],[3500,-9500,5,8]]){
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){if(rand()<.22)continue;let x=cx+(i-cols*.5)*36+(rand()-.5)*10,z=cz+(j-rows*.5)*40+(rand()-.5)*12;if(Math.abs(x)<330||P.terrain(x,z)<0)continue;houses.push([x,P.terrain(x,z),z,3.5+rand()*4,7+rand()*7,8+rand()*10,rand()]);}
  }
  const walls=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.90}),houses.length);
  const roofs=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,3,1,false,Math.PI/2),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85}),houses.length);
  for(let i=0;i<houses.length;i++){const [x,h,z,y,w,d,r]=houses[i];dummy.rotation.set(0,0,0);dummy.position.set(x,h+y*.5,z);dummy.scale.set(w,y,d);dummy.updateMatrix();walls.setMatrixAt(i,dummy.matrix);c.setRGB(.65+r*.19,.61+r*.18,.51+r*.22);walls.setColorAt(i,c);
    dummy.position.set(x,h+y+1.3,z);dummy.rotation.set(Math.PI/2,0,0);dummy.scale.set(w*.62,2.7,d);dummy.updateMatrix();roofs.setMatrixAt(i,dummy.matrix);roofs.setColorAt(i,new THREE.Color(r<.3?0x69757a:r<.7?0x925842:0x876a54));}
  scene.add(walls,roofs);
  // Terrain defines the reservoir shoreline; limit the plane to its basin.
  const waterMat=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},sunDir:{value:sunDir}},vertexShader:`varying vec3 worldP;void main(){vec4 p=modelMatrix*vec4(position,1.);worldP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,fragmentShader:`
    uniform float uTime;uniform vec3 sunDir;varying vec3 worldP;
    void main(){vec2 p=worldP.xz;vec3 v=normalize(cameraPosition-worldP);
    float fade=1.-smoothstep(1600.,6500.,length(cameraPosition-worldP));float sx=fade*(.035*cos(p.x*.12+p.y*.07+uTime*.85)+.018*cos(p.x*.29-p.y*.19-uTime*1.15));
    float sz=fade*(.040*cos(p.y*.14-p.x*.093+uTime*.64)+.017*cos(p.y*.25+p.x*.25-uTime*.9));
    vec3 n=normalize(vec3(sx,1.,sz));float fres=pow(1.-max(0.,dot(n,v)),4.5);float spec=pow(max(0.,dot(reflect(-sunDir,n),v)),85.);
    vec3 col=mix(vec3(.025,.11,.13),vec3(.18,.37,.45),.12+fres*.75)+vec3(.9,.79,.56)*spec*.85;
    float fog=1.-exp(-length(cameraPosition-worldP)*.000042);col=mix(col,vec3(.43,.59,.64),fog*.7);gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
    }`});
  const water=new THREE.Mesh(new THREE.PlaneGeometry(6600,9000),waterMat);water.rotation.x=-Math.PI/2;water.position.set(5500,.015,-6200);scene.add(water);
  function tick(s){update(s);waterMat.uniforms.uTime.value=s.elapsed;if(compatible&&simpleMat.map!==mat.uniforms.grass.value){simpleMat.map=mat.uniforms.grass.value;simpleMat.needsUpdate=true;}}
  // Make the airport tiles fine before flight begins.
  for(const t of tiles.filter(t=>Math.hypot(t.x,t.z-470)<4300)){const g=geometry(t,FINE);stitch(g,FINE);t.mesh.geometry=g;t.res=FINE;}
  update({x:0,z:470});
  return {update:tick,updateTrees,setQuality,setCloudShadow,setCompatibility,checkRenderer};
}
root.FlightWorld={create,sunDir};
})(window);
