/* Original fictional single-engine sport jet, no replicated game or aircraft model. */
(function(root){
'use strict';const THREE=root.THREE;
function create(){
  const g=new THREE.Group(),bodyMat=new THREE.MeshStandardMaterial({color:0x9aa7a8,metalness:.48,roughness:.43}),panel=new THREE.MeshStandardMaterial({color:0x566369,metalness:.24,roughness:.56}),edge=new THREE.MeshStandardMaterial({color:0x29343a,roughness:.65}),glass=new THREE.MeshStandardMaterial({color:0x2d5667,metalness:.35,roughness:.17}),black=new THREE.MeshStandardMaterial({color:0x1d2428,roughness:.85}),metal=new THREE.MeshStandardMaterial({color:0x798080,metalness:.8,roughness:.33});
  function mesh(geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m;}
  function fuselage(rings,mat){
    const v=[],idx=[],n=32;for(const [z,rx,ry,cy] of rings)for(let j=0;j<n;j++){const a=j/n*Math.PI*2;v.push(Math.cos(a)*rx,cy+Math.sin(a)*ry,z);}
    for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n,c=i*n+j,d=i*n+(j+1)%n;idx.push(a,b,c,b,d,c);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();return mesh(geo,mat);
  }
  fuselage([[-6.7,.02,.02,0],[-5.5,.42,.39,0],[-4.2,.64,.61,.02],[-2,.79,.83,0],[.5,1.03,.85,-.12],[2.6,.95,.74,-.08],[5,.62,.54,0],[6.15,.52,.48,0]],bodyMat);
  fuselage([[-4.4,.04,.04,.56],[-3.8,.54,.32,.69],[-2.8,.64,.49,.74],[-1.7,.62,.40,.72],[-.8,.25,.12,.60]],glass);
  function surface(points,y,thickness,mat){const v=[],idx=[];for(const side of [-1,1]){const start=v.length/3;for(const [x,z] of points)v.push(x,y+side*thickness*.5,z);for(let i=1;i<points.length-1;i++)idx.push(start,start+i,start+i+1);}const n=points.length;for(let i=0;i<n;i++){let j=(i+1)%n;idx.push(i,j,n+i,j,n+j,n+i);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();const m=mesh(geo,mat);m.material.side=THREE.DoubleSide;return m;}
  for(const s of [-1,1]){
    surface([[s*.6,-2.1],[s*4.9,.6],[s*4.6,2.2],[s*1.0,2.9]],-.18,.15,bodyMat);
    surface([[s*.7,3.2],[s*3.05,4.0],[s*2.85,5.35],[s*.5,5.58]],.27,.13,panel);
    surface([[s*3.1,.7],[s*4.88,.83],[s*4.63,2.18],[s*3.1,2.53]],-.2,.045,panel);
    const navlight=mesh(new THREE.SphereGeometry(.095,10,8),new THREE.MeshBasicMaterial({color:s<0?0xf03d34:0x36eab1}),s*4.95,-.10,.8);
  }
  // Vertical stabilizer, exhaust nozzle and animated gear.
  const fin=surface([[0,2.1],[2.45,4.25],[1.98,5.5],[0,5.8]],0,.14,panel);fin.rotation.z=Math.PI/2;fin.position.y=.42;
  const cylinder=new THREE.CylinderGeometry(.56,.51,.60,32,1,true);cylinder.rotateX(Math.PI/2);mesh(cylinder,metal,0,0,6.03);
  const inner=new THREE.CircleGeometry(.46,32);mesh(inner,new THREE.MeshBasicMaterial({color:0x11161c,side:THREE.DoubleSide}),0,0,6.38);
  const exhaust=mesh(new THREE.ConeGeometry(.48,2.7,24,1,true),new THREE.MeshBasicMaterial({color:0xff9145,transparent:true,opacity:.67,depthWrite:false,side:THREE.DoubleSide}),0,0,7.55);exhaust.rotation.x=Math.PI/2;
  const gear=new THREE.Group();g.add(gear);
  function wheel(x,z,r){const leg=new THREE.Group();leg.position.set(x,-.64,z);gear.add(leg);const strut=new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,1.55,10),metal);strut.position.y=-.64;leg.add(strut);const tire=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.22,20),black);tire.rotation.z=Math.PI/2;tire.position.y=-1.4;leg.add(tire);return leg;}
  const legs=[wheel(0,-3.1,.28),wheel(-.88,1.3,.4),wheel(.88,1.3,.4)];
  function update(s,now){legs.forEach((l,i)=>{l.rotation.x=(1-s.gearPos)*(i===0?1.5:-1.5);l.visible=s.gearPos>.015;});exhaust.visible=s.throttle>.82;exhaust.scale.set(1,1+(s.throttle-.82)*4+Math.sin(now*.06)*.06,1);}
  return {group:g,update};
}
root.FlightAircraft={create};
})(window);
