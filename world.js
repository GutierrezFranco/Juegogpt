/* Original regional landscape; procedural, not actual Córdoba geographic data. */
(function(root){
'use strict';
const P=root.FlightPhysics,THREE=root.THREE,clamp=P.clamp;
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}}
function fract(n){return n-Math.floor(n);}
function hash(x,z){return fract(Math.sin(x*127.1+z*311.7)*43758.5453);}
function noise(x,z){let i=Math.floor(x),j=Math.floor(z),a=fract(x),b=fract(z);a=a*a*(3-2*a);b=b*b*(3-2*b);const m=(x,y,t)=>x+(y-x)*t;return m(m(hash(i,j),hash(i+1,j),a),m(hash(i,j+1),hash(i+1,j+1),a),b);}
function rough(x,z){return .57*noise(x,z)+.27*noise(x*2.13,z*2.13)+.11*noise(x*4.73,z*4.73)+.05*noise(x*9.4,z*9.4);}
function landColor(x,z,h,col){
  const s=Math.hypot(P.terrain(x+32,z)-P.terrain(x-32,z),P.terrain(x,z+32)-P.terrain(x,z-32))/64;
  const patch=rough(x*.00082+7,z*.00082-13),fine=noise(x*.009,z*.009);
  const flatness=clamp(1-s*4,0,1),field=hash(Math.floor((x+z*.11)/380),Math.floor((z-x*.08)/310));
  const forest=patch>.52&&h>25; 
  if(h<1&&Math.abs(x)>2500)col.setRGB(.32,.30,.21);
  else if(forest)col.setRGB(.118+patch*.07,.19+patch*.11,.095+patch*.065);
  else col.setRGB(.235+.10*patch,.255+.13*patch,.13+.075*patch);
  // Farmland mosaic and rock outcrops with terrain-dependent coloration.
  if(flatness>.65&&Math.abs(x)>350&&h<180){col.lerp(new THREE.Color().setRGB(.18+field*.24,.23+field*.13,.095+field*.14),.65*flatness);}
  col.lerp(new THREE.Color(0x968c76),clamp(s*1.25+Math.max(0,h-750)/870,0,.85));col.multiplyScalar(.9+.2*fine);
  return col;
}
function texture(){
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),im=g.createImageData(512,512),random=rng(73);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){let a=rough(x/34,y/34),b=noise(x/6,y/6),v=clamp(154+a*70+b*22+random()*25,0,255),i=(y*512+x)*4;im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=255;}g.putImageData(im,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;
}
function create(scene){
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,map:texture(),roughness:1,metalness:0});
  const tiles=[],size=4000,half=32000,count=16,col=new THREE.Color();
  function geometry(tile,res){
    const geo=new THREE.PlaneGeometry(size,size,res,res);geo.rotateX(-Math.PI/2);const a=geo.attributes.position,uv=geo.attributes.uv,colors=[];
    for(let i=0;i<a.count;i++){const x=a.getX(i)+tile.x,z=a.getZ(i)+tile.z,h=P.terrain(x,z);a.setY(i,h);uv.setXY(i,x/42,z/42);landColor(x,z,h,col);colors.push(col.r,col.g,col.b);}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();return geo;
  }
  // Prevent cracks at different LOD boundaries by only changing interior height sampling.
  // Fine outer edge is interpolated along the adjacent coarse grid.
  function stitch(tile,geo,res){if(res===16)return;const a=geo.attributes.position;const step=res/16;for(let row=0;row<=res;row++)for(let col=0;col<=res;col++){
    if(row!==0&&row!==res&&col!==0&&col!==res)continue;let r=row,c=col;if(row===0||row===res){const lo=Math.floor(col/step)*step,hi=Math.min(res,lo+step),t=(col-lo)/step;const h1=a.getY(row*(res+1)+lo),h2=a.getY(row*(res+1)+hi);a.setY(row*(res+1)+col,h1+(h2-h1)*t);}else{const lo=Math.floor(row/step)*step,hi=Math.min(res,lo+step),t=(row-lo)/step;const h1=a.getY(lo*(res+1)+col),h2=a.getY(hi*(res+1)+col);a.setY(row*(res+1)+col,h1+(h2-h1)*t);}
    }a.needsUpdate=true;geo.computeVertexNormals();}
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){const t={x:-half+(i+.5)*size,z:-half+(j+.5)*size,res:16};t.low=geometry(t,16);t.mesh=new THREE.Mesh(t.low,mat);t.mesh.position.set(t.x,0,t.z);scene.add(t.mesh);tiles.push(t);}
  let cx=Infinity,cz=Infinity,queue=[],quality=1;
  function update(s){
    const nx=Math.floor(s.x/size),nz=Math.floor(s.z/size);
    if(nx!==cx||nz!==cz){cx=nx;cz=nz;queue=tiles.map(t=>({t,wanted:Math.hypot(t.x-s.x,t.z-s.z)<(quality<.9?4700:6900)?64:16})).filter(e=>e.t.res!==e.wanted).sort((a,b)=>Math.hypot(a.t.x-s.x,a.t.z-s.z)-Math.hypot(b.t.x-s.x,b.t.z-s.z));}
    if(queue.length){const {t,wanted}=queue.shift();if(t.res!==wanted){if(t.res!==16)t.mesh.geometry.dispose();const g=wanted===16?t.low:geometry(t,wanted);if(wanted!==16)stitch(t,g,wanted);t.mesh.geometry=g;t.res=wanted;}}
  }
  function setQuality(n){quality=n;cx=Infinity;}
  const rand=rng(822),dummy=new THREE.Object3D();
  const treeGeo=new THREE.IcosahedronGeometry(1,1),trunkGeo=new THREE.CylinderGeometry(.15,.32,3,6),treeMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.99}),trunkMat=new THREE.MeshStandardMaterial({color:0x634c32,roughness:1});
  let placements=[];
  // Denser roadside windbreaks and close woodland provide motion parallax at takeoff.
  for(let i=0;i<1100;i++){const side=i%2?1:-1,x=side*(95+rand()*340),z=650-rand()*7200;if(x>0&&x<260&&z>-900&&z<520)continue;placements.push([x,z]);}
  for(let i=0;i<8300;i++){const x=(rand()-.5)*27000,z=(rand()-.5)*30000,h=P.terrain(x,z);if(Math.abs(x)<360||h<3||rough(x*.00085,z*.00085)<.47)continue;placements.push([x,z]);}
  const crowns=new THREE.InstancedMesh(treeGeo,treeMat,placements.length),trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,placements.length);
  for(let i=0;i<placements.length;i++){const [x,z]=placements[i],h=P.terrain(x,z),scale=.65+rand()*1.05;dummy.rotation.set(0,rand()*6.28,0);dummy.position.set(x,h+1.5*scale,z);dummy.scale.setScalar(scale);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);dummy.position.set(x,h+5.2*scale,z);dummy.scale.set(2.5*scale,3.4*scale,2.7*scale);dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);crowns.setColorAt(i,new THREE.Color().setRGB(.13+rand()*.11,.20+rand()*.12,.085+rand()*.075));}
  scene.add(crowns,trunks);
  // Curving roads and utility strips, painted onto matching terrain elevation.
  function road(points,width){
    const vertices=[],idx=[];const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
    for(let i=0;i<=200;i++){const t=i/200,p=curve.getPoint(t),d=curve.getTangent(t),nx=-d.z,nz=d.x;for(const sign of [-1,1]){const x=p.x+nx*width*.5*sign,z=p.z+nz*width*.5*sign;vertices.push(x,P.terrain(x,z)+.3,z);}if(i){const k=i*2;idx.push(k-2,k-1,k,k-1,k+1,k);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(idx);g.computeVertexNormals();scene.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x6c6960,roughness:1,side:THREE.DoubleSide})));
  }
  road([[410,1200],[420,-1300],[430,-3300],[1000,-5400],[1600,-8000],[2500,-10000]],9);
  road([[-460,800],[-380,-1500],[-420,-3700],[-1350,-6000],[-3200,-8600]],8);
  // Village roof and building blocks: recognizable scale while flying low.
  const houses=[],roofPositions=[];for(let i=0;i<160;i++){let x=800+(i%10)*29+(rand()-.5)*10,z=-3450-Math.floor(i/10)*35+(rand()-.5)*12;let h=P.terrain(x,z);houses.push([x,h,z,5+rand()*3,8+rand()*5]);}
  const wall=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xb7ac96,roughness:.9}),houses.length);
  const roofs=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,3,1,false,Math.PI/2),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9}),houses.length);
  for(let i=0;i<houses.length;i++){const [x,h,z,y,w]=houses[i];dummy.rotation.set(0,0,0);dummy.position.set(x,h+y*.5,z);dummy.scale.set(w,y,w*.83);dummy.updateMatrix();wall.setMatrixAt(i,dummy.matrix);dummy.position.set(x,h+y+1,z);dummy.rotation.set(Math.PI/2,0,0);dummy.scale.set(w*.59,w*.85,2);dummy.updateMatrix();roofs.setMatrixAt(i,dummy.matrix);roofs.setColorAt(i,new THREE.Color(i%4===0?0x747b78:0x8d5f42));}scene.add(wall,roofs);
  // Lake surface, colored ripples and specular highlights, shore defined by actual terrain.
  const water=new THREE.Mesh(new THREE.CircleGeometry(1,100),new THREE.MeshStandardMaterial({color:0x3e7785,roughness:.3,metalness:.18}));water.rotation.x=-Math.PI/2;water.scale.set(3500,5500,1);water.position.set(5500,.03,-6200);scene.add(water);
  update({x:0,z:470});
  return {update,setQuality};
}
root.FlightWorld={create};
})(window);
