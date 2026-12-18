/* Real geographic world, imagery hierarchy; no fictional vegetation, lake or villages. */
(function(root){
'use strict';
const G=root.FlightGeo,P=root.FlightPhysics,T=root.THREE;
const sunDir=new T.Vector3(-.58,.53,-.62).normalize();
function create(scene){
 const b=G.bounds(), nodes=[], queue=[], detailQueue=[];
 let active=0,failed=0,loaded=0,visible=0,quality=1,last=0,compatible=false;
 const mat=new T.MeshStandardMaterial({color:0x777b68,roughness:1,metalness:0,vertexColors:true});
 const loader=new T.TextureLoader();loader.setCrossOrigin('anonymous');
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
 function split(n){if(n.children||n.level>=14)return;n.children=[];for(let j=0;j<2;j++)for(let i=0;i<2;i++){const c=createNode(n.level+1,n.x*2+i,n.z*2+j,n);n.children.push(c);detailQueue.push(c);}}
 function distance(n,s){return Math.hypot(Math.max(0,n.x0-s.x,s.x-n.x0-n.size),Math.max(0,n.z0-s.z,s.z-n.z0-n.size));}
 function update(s){
  const now=performance.now();if(now-last<350)return;last=now;
  function visit(n,on){n.dist=distance(n,s);const wants=on&&n.level<14&&n.dist<(n.level===12?(quality<.9?3500:6500):2200);
   if(wants&&n.state===2)split(n);
   const childrenReady=wants&&n.children&&n.children.every(c=>c.state===2);
   n.mesh.visible=on&&!childrenReady;
   if(n.children)for(const c of n.children)visit(c,!!childrenReady);
  }
  for(const n of roots)visit(n,true);
  // Keep base imagery ahead of refinement. Limit traffic to three concurrent requests.
  queue.sort((a,b)=>a.dist-b.dist);detailQueue.sort((a,b)=>a.dist-b.dist);
  while(active<3&&(queue.length||detailQueue.length)){
   const useDetail=detailQueue.length&&(!queue.length||(detailQueue[0].dist<6500&&queue[0].dist>8500));const n=useDetail?detailQueue.shift():queue.shift();if(n.state!==0)continue;
   n.state=1;active++;
   tex(n.level,n.x,n.z).then(t=>{n.mesh.material=new T.MeshStandardMaterial({map:t,color:0xffffff,roughness:1,metalness:0});n.state=2;loaded++;}).catch(()=>{n.state=3;failed++;}).finally(()=>active--);
  }
  visible=nodes.filter(n=>n.mesh.visible&&n.state===2).length;
  if(status)status.textContent='Córdoba real · imágenes '+loaded+(failed?' · '+failed+' sin imagen':'')+' · '+visible+' visibles';
 }
 return {update,updateTrees(){},setQuality(q){quality=q;},setCloudShadow(){},setCompatibility(on){compatible=!!on;},checkRenderer(){return {compatible,automatic:false};}};
}
root.FlightWorld={create,sunDir};
})(window);
