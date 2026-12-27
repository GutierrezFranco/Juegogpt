(function(g){
'use strict';
const T=g.THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=x=>x*x*(3-2*x);
function decode(meta,bytes){
 const n=meta.vertices,d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),p=new Float32Array(n*3),si=new Uint16Array(n*4),sw=new Float32Array(n*4),c=new Float32Array(n*3),ix=new Uint16Array(meta.indexes);
 for(let i=0;i<p.length;i++)p[i]=d.getInt16(i*2,true)/1000;
 for(let i=0;i<n;i++){let sum=0;for(let j=0;j<4;j++){const k=i*4+j;si[k]=d.getUint8(n*6+k);sum+=(sw[k]=d.getUint8(n*10+k));}for(let j=0;j<4;j++)sw[i*4+j]/=(sum||1);}
 for(let i=0;i<c.length;i++)c[i]=d.getUint8(n*14+i)/255;
 for(let i=0;i<ix.length;i++)ix[i]=d.getUint16(meta.indexOffset+i*2,true);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('skinIndex',new T.BufferAttribute(si,4));geo.setAttribute('skinWeight',new T.BufferAttribute(sw,4));geo.setAttribute('color',new T.BufferAttribute(c,3));geo.setIndex(new T.BufferAttribute(ix,1));geo.computeVertexNormals();return {meta,geo};
}
async function load(){const meta=await fetch('assets/fighter.json').then(r=>{if(!r.ok)throw Error('Modelo no disponible');return r.json()});const chunks=await Promise.all(meta.parts.map(p=>fetch('assets/'+p).then(r=>{if(!r.ok)throw Error(p);return r.arrayBuffer()})));const bytes=new Uint8Array(chunks.reduce((n,b)=>n+b.byteLength,0));let o=0;for(const b of chunks){bytes.set(new Uint8Array(b),o);o+=b.byteLength;}return decode(meta,bytes);}
function material(color,rough=.52){return new T.MeshStandardMaterial({color,roughness:rough,metalness:.02});}
function shape(parent,geo,mat,pos,scale){let m=new T.Mesh(geo,mat);m.position.copy(pos);if(scale)m.scale.copy(scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
const oval=new T.SphereGeometry(1,24,16);
class Fighter{
 constructor(asset,color,name){
  this.name=name;this.group=new T.Group();this.mesh=new T.SkinnedMesh(asset.geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:0,skinning:true}));this.mesh.castShadow=true;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;this.group.add(this.mesh);
  this.b={};let bones=[],meta=asset.meta;
  meta.bones.forEach((d,i)=>{let b=new T.Bone();b.name=d.name;b.position.fromArray(d.pos);if(d.parent>=0){b.position.sub(V().fromArray(meta.bones[d.parent].pos));bones[d.parent].add(b);}else this.mesh.add(b);bones.push(b);this.b[d.name]=b;});this.mesh.updateMatrixWorld(true);this.mesh.bind(new T.Skeleton(bones));this.bones=bones;this.hipRest=this.b.hips.position.clone();
  const leather=material(color,.43),palm=material(0x15191b,.77),trim=material(0xd7d8ce,.65),white=material(0xd9cfc1,.34),iris=material(0x37261c,.38);
  this.gloves={};this.last={};this.recoil=0;this.attack=null;this.hp=100;this.stamina=100;this.block=false;this.time=0;this.motion=0;
  for(const s of ['L','R']){
   const hand=this.b['hand'+s],base=V().fromArray(meta.bones.find(b=>b.name==='hand'+s).pos),dir=V().fromArray(meta.handTip[s]).sub(base).normalize(),glove=new T.Group();hand.add(glove);glove.quaternion.setFromUnitVectors(V(0,0,1),dir);
   shape(glove,oval,leather,V(0,0,.105),V(.078,.079,.119));shape(glove,oval,leather,V((s==='L'?-1:1)*.061,-.021,.077),V(.034,.044,.067));shape(glove,oval,palm,V(0,-.044,.07),V(.067,.043,.096));
   let wrap=shape(glove,new T.CylinderGeometry(.063,.058,.078,20),palm,V(0,0,.018));wrap.rotation.x=Math.PI/2;let band=shape(glove,new T.CylinderGeometry(.064,.064,.018,20),trim,V(0,0,.003));band.rotation.x=Math.PI/2;
   const hit=new T.Object3D();hit.position.set(0,0,.115);glove.add(hit);this.gloves[s]=hit;
   const eye=V().fromArray(meta.eyes[s]).sub(V().fromArray(meta.bones.find(b=>b.name==='head').pos));eye.z-=.008;shape(this.b.head,oval,white,eye,V(.0125,.011,.013));shape(this.b.head,oval,iris,eye.clone().add(V(0,0,.011)),V(.0058,.006,.0023));
  }
 }
 local(v){return this.group.localToWorld(v);}
 look(other){let dx=other.group.position.x-this.group.position.x,dz=other.group.position.z-this.group.position.z;this.group.rotation.y=Math.atan2(dx,dz);}
 solve(a,b,c,target,pole){
  const A=this.b[a],B=this.b[b],C=this.b[c];this.group.updateMatrixWorld(true);
  let root=A.getWorldPosition(V()),axis=target.clone().sub(root),dist=axis.length(),l1=B.position.length(),l2=C.position.length();if(!dist)return;axis.divideScalar(dist);let d=clamp(dist,Math.abs(l1-l2)+.0001,l1+l2-.001);let v=pole.clone().sub(root);v.addScaledVector(axis,-v.dot(axis));if(v.lengthSq()<1e-8)v.set(0,1,0);v.normalize();
  let len=(l1*l1-l2*l2+d*d)/(2*d),mid=root.clone().addScaledVector(axis,len).addScaledVector(v,Math.sqrt(Math.max(0,l1*l1-len*len))),end=root.clone().addScaledVector(axis,d);
  const aim=(bone,child,dest)=>{let from=bone.getWorldPosition(V()),rot=bone.parent.getWorldQuaternion(new T.Quaternion()).invert(),want=dest.clone().sub(from).normalize().applyQuaternion(rot);bone.quaternion.setFromUnitVectors(child.position.clone().normalize(),want);bone.updateMatrixWorld(true);};
  aim(A,B,mid);aim(B,C,end);
 }
 strike(s,kind='straight',power=1){if(this.attack||this.stamina<7||this.hp<=0)return false;this.stamina-=7;this.last[s]=this.glove(s);this.attack={s,kind,power,age:0,duration:kind==='hook'?.5:.43,hit:false};return true;}
 pose(dt){
  this.time+=dt;this.stamina=Math.min(100,this.stamina+dt*9);this.recoil=Math.max(0,this.recoil-dt*3.6);let a=this.attack;if(a){a.age+=dt;if(a.age>=a.duration){this.attack=null;a=null;}}
  let u=a?a.age/a.duration:0,ext=a?(u<.47?smooth(u/.47):smooth(1-(u-.47)/.53)):0,side=a?.s==='L'?1:-1;
  this.b.hips.position.copy(this.hipRest).add(V(0,-.038+Math.sin(this.time*4)*.009,0));this.b.hips.rotation.set(0,.08+side*ext*.18,0);
  this.b.spine.rotation.set(.035,0,0);this.b.chest.rotation.set(.04-this.recoil*.23,side*ext*.19,Math.sin(this.time*2.7)*.035+this.recoil*.09);this.b.neck.rotation.set(.04,0,0);this.b.head.rotation.set(.015,0,0);
  this.group.updateMatrixWorld(true);
  for(const s of ['L','R']){
   let sign=s==='L'?1:-1,step=Math.sin(this.time*8+(s==='L'?0:Math.PI))*this.motion*.045;
   const foot=V(sign*.156,.075,sign*.12+step);this.solve('thigh'+s,'shin'+s,'foot'+s,this.local(foot),this.local(V(sign*.28,.46,.7)));this.b['foot'+s].quaternion.copy(this.b['foot'+s].parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(this.group.getWorldQuaternion(new T.Quaternion())));
   let guard=V(sign*(this.block?.101:.144),this.block?1.59:1.49,this.block?.27:.266),goal=guard.clone();
   if(a?.s===s){let end=V(sign*.025,1.56,.49);if(a.kind==='hook'){end.x=-sign*.22;end.z=.36;}goal.lerp(end,ext);if(a.kind==='hook')goal.x+=sign*.24*Math.sin(u*Math.PI)*Math.sin(u*Math.PI);}
   this.solve('upper'+s,'fore'+s,'hand'+s,this.local(goal),this.local(V(sign*.70,1.02,.05)));
   this.b['hand'+s].quaternion.identity();
  }
  this.group.updateMatrixWorld(true);this.mesh.skeleton.update();
 }
 glove(s){return this.gloves[s].getWorldPosition(V());}
 head(){return this.b.head.localToWorld(V(0,.035,.047));}
 chest(){return this.b.chest.localToWorld(V(0,.12,.07));}
}
function segmentDist(a,b,p){const ab=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(ab)/(ab.lengthSq()||1),0,1);return a.clone().addScaledVector(ab,t).distanceTo(p);}
function contact(attacker,target){let a=attacker.attack;if(!a||a.hit)return null;const p=attacker.glove(a.s),prev=attacker.last[a.s]||p,u=a.age/a.duration;attacker.last[a.s]=p;if(u<.17||u>.70)return null;let head=segmentDist(prev,p,target.head()),body=segmentDist(prev,p,target.chest());let part=head<.205?'head':body<.255?'body':null;if(!part)return null;a.hit=true;const blocked=target.block;let damage=(part==='head'?12:8)*a.power*(blocked?.18:1);target.hp=Math.max(0,target.hp-damage);target.recoil=blocked?.13:.8;return{part,blocked,damage};}
g.RealFighter={decode,load,Fighter,contact};
})(globalThis);
