(function(){
'use strict';
const $=id=>document.getElementById(id),T=window.THREE,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
if(!T){$('fatal').classList.remove('hidden');return}
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch{ $('fatal').classList.remove('hidden');return; }
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputEncoding=T.sRGBEncoding;renderer.physicallyCorrectLights=true;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;$('view').append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x111624);scene.fog=new T.FogExp2(0x171e2c,.025);
const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.05,80);
const group=new T.Group();scene.add(group);let seed=74023;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const texLoader=new T.TextureLoader(),qualityMats=[],lights=[],effects=[];
function textureCanvas(kind,size=512){
 const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d'),d=ctx.createImageData(size,size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){let i=(y*size+x)*4,n=(rand()-.5)*11,grain=(Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2))*3,coarse=Math.sin(x*0.073+Math.sin(y*.037))*Math.sin(y*.063)*3;let base=kind==='floor'?[52,66,80]:kind==='pad'?[25,34,46]:kind==='rope'?[175,179,178]:[40,43,46];d.data[i]=base[0]+n+grain+coarse;d.data[i+1]=base[1]+n+grain+coarse;d.data[i+2]=base[2]+n+grain+coarse;d.data[i+3]=255;}
 ctx.putImageData(d,0,0);if(kind==='floor'){for(let i=0;i<90;i++){const x=rand()*size,y=rand()*size,r=5+rand()*40,gr=ctx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(9,13,19,0.08)');gr.addColorStop(1,'rgba(9,13,19,0)');ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,r*2,r*2)}}
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
}
function normalCanvas(size=128){
 const c=document.createElement('canvas');c.width=c.height=size;let x=c.getContext('2d'),d=x.createImageData(size,size);for(let y=0;y<size;y++)for(let i=0;i<size;i++){let n=(y*size+i)*4;d.data[n]=128+Math.sin(i*Math.PI/2)*13+(rand()-.5)*9;d.data[n+1]=128+Math.sin(y*Math.PI/2)*13+(rand()-.5)*9;d.data[n+2]=251;d.data[n+3]=255;}x.putImageData(d,0,0);let t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;return t;
}
function mat(color,kind,roughness=.65,metalness=0,repeat=1){
 let map=textureCanvas(kind),normal=normalCanvas();map.repeat.set(repeat,repeat);normal.repeat.set(repeat,repeat);let m=new T.MeshStandardMaterial({color,roughness,metalness,map,normalMap:normal,normalScale:new T.Vector2(.28,.28)});qualityMats.push({m,map,normal,color,roughness,metalness});return m;
}
const floorM=mat(0xc7d0ce,'floor',.89,0,12),darkM=mat(0x7b8491,'metal',.43,.58,1),padM=mat(0xb7c3d4,'pad',.52,.05,1);
const whiteM=mat(0xe7e8df,'rope',.56,.02,8),redM=mat(0xd19480,'rope',.63,0,8),blueM=mat(0x8196ba,'rope',.61,0,8);
const groundM=new T.MeshStandardMaterial({color:0x0a0d12,roughness:.9});
function mesh(geo,mat,x,y,z,shadow=true){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;group.add(m);return m;}
const canvas=mesh(new T.BoxGeometry(7.2,.17,7.2),floorM,0,-.085,0);mesh(new T.BoxGeometry(7.5,.64,7.5),darkM,0,-.48,0);mesh(new T.PlaneGeometry(60,60),groundM,0,-.81,0,false).rotation.x=-Math.PI/2;
const edgeM=new T.MeshStandardMaterial({color:0x161c26,roughness:.57});for(let i=0;i<4;i++){let x=i<2?0:(i===2?3.49:-3.49),z=i<2?(i===0?3.49:-3.49):0;let s=mesh(new T.BoxGeometry(i<2?7.0:.018,.009,i<2?.018:7),edgeM,x,.005,z,false);}
const postGeo=new T.CylinderGeometry(.088,.098,1.9,20),padGeo=new T.BoxGeometry(.28,1.43,.25,2,8,2);const corners=[[-3.25,-3.25],[3.25,-3.25],[3.25,3.25],[-3.25,3.25]];
for(let n=0;n<4;n++){const [x,z]=corners[n];mesh(postGeo,darkM,x,.95,z);const ix=x*.962,iz=z*.962;let p=mesh(padGeo,padM,ix,.91,iz);p.rotation.y=(n%2?1:-1)*Math.PI/4;for(let i=0;i<4;i++){const s=mesh(new T.BoxGeometry(.31,.022,.28),darkM,ix,.4+i*.33,iz);s.rotation.y=p.rotation.y;}}
const ropeM=[blueM,whiteM,redM,whiteM];for(let h=0;h<4;h++){const y=.43+h*.28;for(let j=0;j<4;j++){let a=corners[j],b=corners[(j+1)%4];let points=[];for(let t=0;t<=1.001;t+=.125){points.push(new T.Vector3(a[0]*(1-t)+b[0]*t,y-.035*Math.sin(t*Math.PI),a[1]*(1-t)+b[1]*t));}let curve=new T.CatmullRomCurve3(points);mesh(new T.TubeGeometry(curve,32,.026,10,false),ropeM[h],0,0,0);let mid=curve.getPoint(.5);if(h===1||h===3)for(let q of [-1,1]){let band=mesh(new T.BoxGeometry(.055,.025,.035),darkM,mid.x,mid.y+.015,mid.z+q*.018);if(j%2===1)band.rotation.y=Math.PI/2;}}}
for(let j=0;j<4;j++){let a=corners[j],b=corners[(j+1)%4];for(let u of [.26,.74]){let x=a[0]*(1-u)+b[0]*u,z=a[1]*(1-u)+b[1]*u;let band=mesh(new T.BoxGeometry(.047,.89,.035),whiteM,x,.87,z);if(j%2===1)band.rotation.y=Math.PI/2;}}
const hemi=new T.HemisphereLight(0xb5d1ff,0x1c1712,1.05);scene.add(hemi);
const ambient=new T.AmbientLight(0xbcc4d1,.4);scene.add(ambient);
function spot(x,y,z,color,intensity,angle,shadow,target=[0,0,0]){const l=new T.SpotLight(color,intensity,30,angle,.7,1.4);l.position.set(x,y,z);l.target.position.set(...target);l.castShadow=shadow;if(shadow){l.shadow.mapSize.set(1024,1024);l.shadow.bias=-.0003;l.shadow.normalBias=.025;l.shadow.camera.near=.1;l.shadow.camera.far=22;}scene.add(l,l.target);lights.push({l,intensity});return l;}
spot(-3.6,5.8,1.5,0xffe6bd,69,.63,true,[0,.5,-.6]);spot(3.9,5.3,1.2,0xb4cfff,58,.64,true,[0,.5,-.1]);spot(0,5.8,-4.4,0xffdec1,79,.67,false,[0,1,0]);
const fixtureM=new T.MeshStandardMaterial({color:0x202730,roughness:.45,metalness:.6}),lampM=new T.MeshBasicMaterial({color:0xffedce});
for(let z of [-4,0,4])for(let x of [-4.5,-2.2,2.2,4.5]){mesh(new T.BoxGeometry(.32,.18,.22),fixtureM,x,5.34,z,false);mesh(new T.BoxGeometry(.24,.025,.17),lampM,x,5.23,z,false);}
for(let z of [-4,4]){mesh(new T.BoxGeometry(10,.10,.12),darkM,0,5.5,z,false);for(let x=-4.8;x<5;x+=.4){let b=mesh(new T.BoxGeometry(.038,.36,.038),darkM,x,5.4,z,false);b.rotation.z=(Math.round(x*10)%2?1:-1)*.5;}}
const backdropTex=texLoader.load('arena.webp');backdropTex.encoding=T.sRGBEncoding;const backdropMat=new T.MeshBasicMaterial({map:backdropTex,color:0xffffff,side:T.BackSide,fog:false});const back=new T.Mesh(new T.CylinderGeometry(19,19,13,64,1,true,0,Math.PI*2),backdropMat);back.position.y=5;scene.add(back);
const boxerTexture=texLoader.load('boxer.webp');boxerTexture.encoding=T.sRGBEncoding;boxerTexture.anisotropy=4;
const actorMat=new T.MeshBasicMaterial({map:boxerTexture,transparent:true,alphaTest:.035,side:T.DoubleSide,depthWrite:true,fog:false});const actor=new T.Mesh(new T.PlaneGeometry(.79,1.90),actorMat);actor.position.set(0,.95,-.25);scene.add(actor);
const sh= document.createElement('canvas');sh.width=sh.height=128;const shc=sh.getContext('2d'),gr=shc.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(0,0,0,.57)');gr.addColorStop(.4,'rgba(0,0,0,.36)');gr.addColorStop(1,'rgba(0,0,0,0)');shc.fillStyle=gr;shc.fillRect(0,0,128,128);const shadow=new T.Mesh(new T.PlaneGeometry(1.45,1.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(sh),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.008,-.3);scene.add(shadow);
const dustGeo=new T.BufferGeometry(),dustPos=new Float32Array(420*3);for(let i=0;i<420;i++){dustPos[3*i]=(rand()-.5)*14;dustPos[3*i+1]=.3+rand()*6;dustPos[3*i+2]=(rand()-.5)*16;}dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));const dust=new T.Points(dustGeo,new T.PointsMaterial({size:.017,transparent:true,opacity:.22,color:0xebdcae,depthWrite:false}));scene.add(dust);effects.push(dust);
let cinematic=true,camX=0,camGoal=0,yaw=0,yawGoal=0,pitch=0,drag=null,punches={left:-1e6,right:-1e6},last=performance.now(),count=0,fpsAt=last,clock=0;
function apply(){const m=$('materials').checked,s=$('shadows').checked,a=$('atmosphere').checked,c=$('color').checked;for(const q of qualityMats){q.m.map=m?q.map:null;q.m.normalMap=m?q.normal:null;q.m.roughness=m?q.roughness:1;q.m.metalness=m?q.metalness:0;q.m.needsUpdate=true;}renderer.shadowMap.enabled=s;for(const l of lights)l.l.castShadow=s&&l.l!==lights[2].l;shadow.visible=s;canvas.receiveShadow=s;scene.fog.density=a?.025:0;dust.visible=a;back.visible=a;scene.background.set(a?0x111624:0x344354);hemi.intensity=c?1.05:1.6;ambient.intensity=c?.4:1.2;for(const q of lights)q.l.intensity=c?q.intensity:q.intensity*.38;renderer.toneMapping=c?T.ACESFilmicToneMapping:T.NoToneMapping;renderer.toneMappingExposure=c?1.12:1;actorMat.color.set(c?0xffffff:0xc4c4c4);$('grade').classList.toggle('off',!c);$('basic').setAttribute('aria-pressed',String(!cinematic));$('cinema').setAttribute('aria-pressed',String(cinematic));}
function preset(on){cinematic=on;for(const id of ['materials','shadows','atmosphere','color'])$(id).checked=on;apply();}
$('basic').onclick=()=>preset(false);$('cinema').onclick=()=>preset(true);for(const id of ['materials','shadows','atmosphere','color'])$(id).onchange=()=>{cinematic=['materials','shadows','atmosphere','color'].every(x=>$(x).checked);apply();};
$('hide').onclick=()=>{document.querySelector('.panel').classList.add('hidden');$('show').classList.remove('hidden')};$('show').onclick=()=>{document.querySelector('.panel').classList.remove('hidden');$('show').classList.add('hidden')};
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();
const view=$('view');view.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};view.setPointerCapture(e.pointerId);});view.addEventListener('pointermove',e=>{if(!drag)return;yawGoal=clamp(yawGoal-(e.clientX-drag.x)*.0028,-.65,.65);pitch=clamp(pitch+(e.clientY-drag.y)*.0021,-.22,.25);drag={x:e.clientX,y:e.clientY}});view.addEventListener('pointerup',()=>drag=null);view.addEventListener('pointercancel',()=>drag=null);
function step(d){camGoal=clamp(camGoal+d*.34,-1.45,1.45)}
function punch(hand){punches[hand]=performance.now()}
$('left-step').onclick=()=>step(-1);$('right-step').onclick=()=>step(1);$('jab').onclick=()=>punch('left');$('cross').onclick=()=>punch('right');$('reset').onclick=()=>{camGoal=0;yawGoal=0;pitch=0};
window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','KeyA','KeyD','KeyR'].includes(e.code))e.preventDefault();if(e.code==='ArrowLeft')step(-1);if(e.code==='ArrowRight')step(1);if(e.code==='KeyA')punch('left');if(e.code==='KeyD')punch('right');if(e.code==='KeyR')$('reset').click()});
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}window.addEventListener('resize',resize);
let frame=-1;
function animate(t){requestAnimationFrame(animate);const dt=clamp((t-last)/1000,0,.05);last=t;clock+=dt;count++;if(t-fpsAt>990){$('fps').textContent=Math.round(count*1000/(t-fpsAt))+' FPS';count=0;fpsAt=t;}camX+=(camGoal-camX)*(1-Math.exp(-dt*7));yaw+=(yawGoal-yaw)*(1-Math.exp(-dt*9));let hitAge=t-Math.max(punches.left,punches.right),hit=clamp(1-hitAge/350,0,1);camera.position.set(camX,1.61+Math.sin(clock*2.8)*.012,2.05);camera.lookAt(camX+Math.sin(yaw)*5,1.51+pitch*5,-2.5);camera.rotateZ(-camX*.018+hit*.008);
 actor.rotation.y=Math.atan2(camera.position.x-actor.position.x,camera.position.z-actor.position.z);actor.position.y=.95+Math.sin(clock*3.8)*.007;actor.position.x=Math.sin(clock*2.1)*.045+hit*.035;actor.rotation.z=-hit*.035;actor.scale.setScalar(1+Math.sin(clock*2.8)*.007);

 for(const hand of ['left','right']){let age=t-punches[hand],u=age>=0&&age<300?Math.sin(age/300*Math.PI):0,sgn=hand==='left'?1:-1;$(hand).style.transform='translate('+(sgn*u*49+Math.sin(clock*3+sgn)*1.1)+'%, '+(-u*66+Math.cos(clock*3.5)*1.2)+'%) scale('+(1-u*.35)+') rotate('+(-sgn*u*9)+'deg)';} $('impact').style.opacity=hit*.28;dust.rotation.y=clock*.008;renderer.render(scene,camera);
}
apply();requestAnimationFrame(animate);window.__ringLab={scene,renderer,camera,preset};
})();
