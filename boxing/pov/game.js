(async function(){
'use strict';if(document.body.classList.contains('phone'))return;
const T=THREE,$=id=>document.getElementById(id),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),now=()=>performance.now();
const CDN='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21',MODEL='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
let world,arms,bag,pendulum,guardFrames=[],guardPoses=[],guardCollect=false,guardTimeout=0,reachSide=null,reachFrames=[],reachTimeout=0,reachReadyAt=0,detector=null,stream=null,initializing=false,mode='idle',frames=[],collecting=false,cal=null,lastResult=null,lastStamp=0,lastVideo=-1,nextDetect=0,poseHz=0,poseCount=0,base=null,head=V(0,1.62,0),targetHead=head.clone(),lastFrame=now(),lastUI=0,count=0,bagDistance=.38,previous={},audio=null,modelPromise=null,calTimeout=0;
const slots={},phone={};
function qr(el,url){const q=qrcode(0,'M');q.addData(url);q.make();const n=q.getModuleCount(),u=5,m=4,c=document.createElement('canvas');c.width=c.height=(n+2*m)*u;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#101010';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+m)*u,(i+m)*u,u,u);el.replaceChildren(c);}
const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);const room=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
for(const s of ['L','R']){let url=new URL('./',location.href);url.searchParams.set('role',s);url.searchParams.set('room',room);$('link-'+s).href=url.href;try{qr($('qr-'+s),url.href)}catch{}}
function validQ(v){return Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&Math.hypot(...v)>.8&&Math.hypot(...v)<1.2;}
try{const peer=new Peer('ringside-pov-'+room);peer.on('open',()=>$('network').textContent='Sala lista. Escaneá los QR.');peer.on('error',e=>$('network').textContent='Red: '+e.type+'. La cámara funciona sin teléfonos.');peer.on('disconnected',()=>{setTimeout(()=>{if(peer.disconnected&&!peer.destroyed)try{peer.reconnect()}catch{}},3500)});peer.on('connection',c=>{let s=c.metadata?.role;if(!['L','R'].includes(s)){c.close();return;}c.on('open',()=>{const old=slots[s];if(old&&old.conn!==c)try{old.conn.close()}catch{}slots[s]={conn:c,last:0,seq:-1,ref:null,rate:0,hz:0};});c.on('data',d=>{const k=slots[s];if(!k||k.conn!==c||!d)return;if(d.t==='q'&&validQ(d.q)&&Number.isInteger(d.n)&&d.n>k.seq){k.seq=d.n;k.q=new T.Quaternion().fromArray(d.q).normalize();k.last=now();k.rate++;k.acc=Number.isFinite(d.a)?d.a:null;}else if(d.t==='zero'&&validQ(d.q)){k.ref=new T.Quaternion().fromArray(d.q).normalize();c.send({t:'cal',ok:true});}else if(d.t==='pong'&&d.id===k.ping?.id)k.rtt=Math.round(now()-k.ping.at);});c.on('close',()=>{if(slots[s]?.conn===c)delete slots[s]});});}catch(e){$('network').textContent='Sin conexión de mandos. La webcam sigue disponible.';}
setInterval(()=>{for(const s of ['L','R']){const k=slots[s],live=k&&now()-k.last<550,label=$('status-'+s);if(k){k.hz=k.rate;k.rate=0;if(k.conn.open){k.ping={id:Math.random(),at:now()};try{k.conn.send({t:'ping',id:k.ping.id})}catch{}}}label.textContent=live?(k.ref?'Calibrado':'Conectado')+' · '+k.hz+' Hz':'Sin mando';label.classList.toggle('good',!!(live&&k.ref));}},1000);
function leather(){
 const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');let d=ctx.createImageData(256,256),seed=29613;for(let i=0;i<d.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;let n=(seed/4294967296-.5)*19;d.data[i]=25+n;d.data[i+1]=28+n;d.data[i+2]=30+n;d.data[i+3]=255;}ctx.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2,4);
 return new T.MeshStandardMaterial({color:0xe6e2da,map:t,bumpMap:t,bumpScale:.002,metalness:.04,roughness:.48});
}
function makeBag(scene){
 let group=new T.Group(),mat=leather(),dark=new T.MeshStandardMaterial({color:0x1d2023,roughness:.4}),seam=new T.MeshStandardMaterial({color:0x5b5c58,roughness:.8}),metal=new T.MeshStandardMaterial({color:0x9e9f9c,metalness:.85,roughness:.32});
 function mesh(geo,m,x,y,z){const b=new T.Mesh(geo,m);b.position.set(x,y,z);b.castShadow=true;b.receiveShadow=true;group.add(b);return b;}
 const radius=.19,height=1.24;
 mesh(new T.CylinderGeometry(radius,radius*.94,height,48,12),mat,0,-height/2,0);for(const y of [0,-height]){let cap=mesh(new T.SphereGeometry(1,40,16),mat,0,y,0);cap.scale.set(radius,.07,radius);}for(const y of [-.025,-height+.036,-.42,-.83]){let ring=mesh(new T.TorusGeometry(radius*.99,.0035,8,48),seam,0,y,0);ring.rotation.x=Math.PI/2;}
 // Vertical seam on rear and four hanging straps.
 for(let i=0;i<4;i++){let a=i*Math.PI/2+Math.PI/4,x=Math.cos(a)*.14,z=Math.sin(a)*.14;const strap=mesh(new T.BoxGeometry(.036,.16,.012),dark,x,.018,z);strap.rotation.y=-a+Math.PI/2;let p=V(x,.055,z),q=V(0,.36,0),dir=q.clone().sub(p);const c=mesh(new T.CylinderGeometry(.005,.005,dir.length(),8),metal,...p.clone().lerp(q,.5).toArray());c.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());}
 
 // Restrained stitched target marker centered on the front.
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;const ct=canvas.getContext('2d');ct.strokeStyle='#d9b27b';ct.lineWidth=11;ct.beginPath();ct.arc(256,128,72,0,Math.PI*2);ct.stroke();ct.fillStyle='#d9b27b';ct.font='bold 34px Arial';ct.textAlign='center';ct.fillText('R',256,140);const tex=new T.CanvasTexture(canvas);tex.encoding=T.sRGBEncoding;const mark=mesh(new T.PlaneGeometry(.22,.11),new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.04,depthWrite:false}),0,-.27,-radius-.001);mark.rotation.y=Math.PI;scene.add(group);group.position.set(0,1.86,bagDistance+radius);return group;
}
function prepAudio(){try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}}
function impact(speed){if(!audio)return;try{const t=audio.currentTime,o=audio.createOscillator(),gain=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(105,t);o.frequency.exponentialRampToValueAtTime(42,t+.11);gain.gain.setValueAtTime(Math.min(.22,speed*.035),t);gain.gain.exponentialRampToValueAtTime(.001,t+.13);o.connect(gain).connect(audio.destination);o.start();o.stop(t+.14)}catch{}}
async function loadAsset(){let root='../real3d/assets/',m=await fetch(root+'fighter.json').then(r=>{if(!r.ok)throw Error('No se encontró la malla');return r.json()});let parts=await Promise.all(m.parts.map(p=>fetch(root+p).then(r=>{if(!r.ok)throw Error(p);return r.arrayBuffer()}))),bytes=new Uint8Array(parts.reduce((a,b)=>a+b.byteLength,0)),off=0;for(const p of parts){bytes.set(new Uint8Array(p),off);off+=p.byteLength;}return RealFighter.decode(m,bytes);}
try{world=buildRing();const asset=await loadAsset();arms=new POVPose.LiveArms(asset,0x962c26);
const grain=leather().map;grain.repeat.set(2,2);const red=new T.MeshStandardMaterial({color:0x551711,bumpMap:grain,bumpScale:.003,roughness:.6,metalness:.015}),black=new T.MeshStandardMaterial({color:0x261918,bumpMap:grain,bumpScale:.002,roughness:.68}),cuff=new T.MeshStandardMaterial({color:0x532018,bumpMap:grain,bumpScale:.002,roughness:.55});for(const m of [red,black,cuff])m.color.convertSRGBToLinear();
for(const s of ['L','R']){let glove=arms.arm[s].glove,i=0;for(const part of glove.children)if(part.isMesh){part.material=i<2?red:i===2?black:cuff;if(i>=3)part.visible=false;i++;}
 const seam=new T.Mesh(new T.TorusGeometry(.057,.0022,8,32),black);seam.position.z=.041;glove.add(seam);const wrist=new T.Mesh(new T.CylinderGeometry(.061,.054,.071,32),cuff);wrist.position.z=-.005;wrist.rotation.x=Math.PI/2;glove.add(wrist);}
world.scene.add(arms.group);bag=makeBag(world.scene);pendulum=new POVMotion.Pendulum(world.scene,bag,bagDistance);world.camera.fov=84;world.camera.near=.035;world.camera.updateProjectionMatrix();world.camera.position.copy(head);world.camera.lookAt(head.clone().add(V(0,-.08,1)));$('start-camera').disabled=false;$('demo').disabled=false;$('camera-status').textContent='Lista para activar.';}catch(e){$('camera-status').textContent='No se puede iniciar el 3D: '+e.message;console.error(e);return;}
const v=$('video'),cv=$('skeleton'),ctx=cv.getContext('2d');
const timeout=(p,ms,label)=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(Error(label)),ms))]);
async function model(){
 if(detector)return detector;if(modelPromise)return modelPromise;
 modelPromise=(async()=>{const {FilesetResolver,PoseLandmarker}=await timeout(import(CDN+'/vision_bundle.mjs'),22000,'No se pudo cargar MediaPipe');const files=await FilesetResolver.forVisionTasks(CDN+'/wasm');const config={baseOptions:{modelAssetPath:MODEL,delegate:'GPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55};try{return await PoseLandmarker.createFromOptions(files,config);}catch(e){config.baseOptions.delegate='CPU';return await PoseLandmarker.createFromOptions(files,config);}})();
 try{detector=await timeout(modelPromise,70000,'El modelo tardó demasiado. Reintentá.');return detector;}catch(e){modelPromise=null;throw e;}
}
function stop(){
 if(stream)for(const t of stream.getTracks())t.stop();stream=null;v.srcObject=null;lastResult=null;lastStamp=0;lastVideo=-1;collecting=false;guardCollect=false;reachSide=null;cal=null;base=null;mode='idle';arms.group.visible=false;$('preview').hidden=true;$('calibrate').disabled=true;$('enter').disabled=true;$('guard-cal').hidden=true;$('guard-status').hidden=true;$('reach-cal').hidden=true;$('reach-skip').hidden=true;$('start-camera').disabled=false;$('stop-camera').hidden=true;$('camera-status').textContent='Cámara apagada.';$('cal-status').textContent='Pendiente de cámara.';$('hint').textContent='Activá la cámara para empezar';$('panel').hidden=false;$('bottom').hidden=true;
}
$('stop-camera').onclick=stop;
$('start-camera').onclick=async()=>{if(initializing||stream)return;initializing=true;mode='idle';$('start-camera').disabled=true;prepAudio();$('camera-status').textContent='Solicitando acceso a la webcam…';try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Abrí esta página por HTTPS en Chrome o Edge.');
  stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30},facingMode:'user'},audio:false});v.srcObject=stream;await v.play();$('preview').hidden=false;$('camera-status').textContent='Webcam conectada. Cargando modelo corporal (puede demorar)…';await model();$('camera-status').textContent='Cámara y modelo activos. Colocate frente a la cámara.';$('stop-camera').hidden=false;$('calibrate').disabled=false;mode='ready';nextDetect=now();lastVideo=-1;
 }catch(e){stop();$('camera-status').textContent='Error: '+(e.name==='NotAllowedError'?'Permiso de cámara denegado. Habilitalo en el navegador.':e.message);}finally{initializing=false;}};
function drawSkeleton(l){
 if(!v.videoWidth)return;cv.width=v.videoWidth;cv.height=v.videoHeight;ctx.clearRect(0,0,cv.width,cv.height);if(!l)return;
 ctx.lineWidth=3;ctx.strokeStyle='#e9bf84';ctx.fillStyle='#f7deb2';for(const [a,b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24]]){if(!POVPose.readable(l,a)||!POVPose.readable(l,b))continue;ctx.beginPath();ctx.moveTo(l[a].x*cv.width,l[a].y*cv.height);ctx.lineTo(l[b].x*cv.width,l[b].y*cv.height);ctx.stroke();}
 for(const a of [0,11,12,13,14,15,16]){if(!POVPose.readable(l,a))continue;ctx.beginPath();ctx.arc(l[a].x*cv.width,l[a].y*cv.height,5,0,Math.PI*2);ctx.fill();}
}
function isT(w){if(!w||![11,12,13,14,15,16].every(i=>POVPose.readable(w,i)))return false;for(const [a,b,c] of [[11,13,15],[12,14,16]]){const sh=w[a],el=w[b],wr=w[c];if(Math.abs(sh.y-wr.y)>.20||Math.abs(sh.x-wr.x)<.26)return false;const u=V(el.x-sh.x,el.y-sh.y,el.z-sh.z),f=V(wr.x-el.x,wr.y-el.y,wr.z-el.z);if(u.normalize().dot(f.normalize())<.74)return false;}return true;}
$('calibrate').onclick=()=>{if(!detector||!stream)return;frames=[];cal=null;base=null;mode='ready';guardCollect=false;reachSide=null;$('reach-cal').hidden=true;$('reach-skip').hidden=true;$('guard-cal').hidden=true;$('guard-status').hidden=true;collecting=true;calTimeout=now()+25000;$('cal-status').textContent='Extendé los brazos a los lados y mantenelos…';$('enter').disabled=true;};
function reference(l){return POVMotion.facialReference(l,cal?.width||.38);}
function center(){
 const ref=reference(lastResult?.landmarks?.[0]);if(ref)base=ref;
 targetHead.set(0,1.62,0);head.copy(targetHead);previous={};pendulum.latch={L:false,R:false};
 for(const s of ['L','R']){const k=slots[s];if(k?.q&&now()-k.last<550)k.ref=k.q.clone();}
}
function beginGuard(){if(!cal||!stream)return;guardFrames=[];guardPoses=[];reachSide=null;delete cal.guard;delete cal.reach;$('reach-cal').hidden=true;$('reach-skip').hidden=true;guardCollect=true;guardTimeout=now()+20000;$('guard-status').hidden=false;$('guard-status').textContent='Ponete en tu guardia habitual, mirá al frente y mantené ambos puños visibles…';$('guard-cal').disabled=true;$('enter').disabled=true;}
$('guard-cal').onclick=beginGuard;
function setDistance(distance){bagDistance=distance;$('distance').value=distance;$('dist-num').textContent=distance.toFixed(2).replace('.',',')+' m';pendulum.reset(distance);previous={};}
function finishReach(ok){
 reachSide=null;reachFrames=[];$('reach-cal').disabled=false;$('reach-skip').hidden=true;$('enter').disabled=false;
 setDistance(ok?POVPose.bagReach(cal):.38);
 $('guard-status').textContent=ok?'Alcance medido con ambos puños · bolsa a '+bagDistance.toFixed(2).replace('.',',')+' m.':'Guardia lista · distancia inicial 0,38 m. Podés ajustarla jugando.';
}
$('reach-cal').onclick=()=>{
 if(!cal?.guard)return;cal.reach={};reachSide='L';reachFrames=[];reachTimeout=now()+25000;reachReadyAt=now()+1100;
 $('reach-cal').disabled=true;$('reach-skip').hidden=false;$('enter').disabled=true;
 $('guard-status').textContent='Extendé el puño IZQUIERDO hacia la cámara, sin golpear nada. Mantenelo un segundo.';
};
$('reach-skip').onclick=()=>finishReach(false);

$('recenter').onclick=()=>{center();$('hint').textContent='Guardia centrada.';};
$('enter').onclick=()=>{if(!cal||!stream||!base)return;mode='live';reachSide=null;count=0;$('count').textContent='0';pendulum.reset(bagDistance);previous={};$('panel').hidden=true;$('bottom').hidden=false;$('hint').textContent='Movimientos suaves: la bolsa es virtual.';prepAudio();};
$('settings').onclick=()=>{$('panel').hidden=!$('panel').hidden;if(!$('panel').hidden&&mode==='demo')mode=stream?'ready':'idle';};
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();
$('distance').oninput=()=>setDistance(+$('distance').value);
const demoPointer={x:0,y:0,down:false,side:'R'};world.renderer.domElement.addEventListener('pointerdown',e=>{if(mode!=='demo')return;demoPointer.down=true;demoPointer.side=e.clientX<innerWidth/2?'L':'R';world.renderer.domElement.setPointerCapture(e.pointerId);});world.renderer.domElement.addEventListener('pointermove',e=>{if(mode!=='demo')return;demoPointer.x=1-e.clientX/innerWidth*2;demoPointer.y=1-e.clientY/innerHeight*2;});world.renderer.domElement.addEventListener('pointerup',()=>demoPointer.down=false);
$('demo').onclick=()=>{if(stream)stop();mode='demo';cal={scale:1,width:.39,L:{upper:.28,lower:.25},R:{upper:.28,lower:.25}};head.set(0,1.62,0);count=0;previous={};pendulum.reset(bagDistance);$('count').textContent='0';$('panel').hidden=true;$('bottom').hidden=false;$('hint').textContent='DEMO SIMULADA · mantené clic y mové el mouse para mover un brazo.';};
function demoPose(){
 let out={arms:{}};for(const s of ['L','R']){let sign=s==='L'?1:-1,sh=V(sign*.19,-.24,-.08),el=V(sign*.24,-.40,.09),wr=V(sign*.14,-.135,.24);if(demoPointer.down&&demoPointer.side===s){wr.set(clamp(demoPointer.x*.35,-.34,.34),clamp(demoPointer.y*.32,-.36,.19),.48);el.set(sign*.20,-.12,.14);}out.arms[s]={sh,el,wr,hand:wr.clone().sub(el).normalize(),upper:.28,lower:.25,confidence:1};}return out;
}
function infer(t){
 if(!stream||!detector||v.readyState<2||v.currentTime===lastVideo||t<nextDetect)return;
 lastVideo=v.currentTime;nextDetect=t+30;
 try{
  const result=detector.detectForVideo(v,t);lastResult=result;lastStamp=t;poseCount++;const w=result.worldLandmarks?.[0],l=result.landmarks?.[0];drawSkeleton(l);
  if(collecting){if(t>calTimeout){collecting=false;$('cal-status').textContent='No se pudo medir. Mejorá el encuadre y reintentá.';}else if(isT(w)){frames.push(w);$('cal-status').textContent='Midiendo… '+frames.length+'/18';if(frames.length>=18){collecting=false;cal=POVPose.calibrate(frames,(+$('span').value||0)/100);if(cal){$('cal-status').textContent='Brazo izq. '+Math.round(cal.L.upper*100)+' + '+Math.round(cal.L.lower*100)+' cm · der. '+Math.round(cal.R.upper*100)+' + '+Math.round(cal.R.lower*100)+' cm (estimados)';$('guard-cal').hidden=false;$('guard-cal').disabled=false;$('guard-status').hidden=false;$('guard-status').textContent='Ahora ponete en guardia y tocá Calibrar en guardia.';}else $('cal-status').textContent='Medición insuficiente. Reintentá.';}}else{$('cal-status').textContent='Mantené ambos brazos extendidos a los lados ('+frames.length+'/18).';}}
  if(guardCollect){
   const ref=reference(l),p=POVPose.readPose(w,cal);
   if(t>guardTimeout){guardCollect=false;$('guard-cal').disabled=false;$('guard-status').textContent='No pude medir la guardia. Mostrá ambos brazos y reintentá.';}
   else if(ref&&p?.arms.L&&p?.arms.R){
    const bent=['L','R'].every(s=>{const a=p.arms[s];return a.el.clone().sub(a.sh).normalize().dot(a.wr.clone().sub(a.el).normalize())<.82;});
    if(bent){
     guardFrames.push(ref);guardPoses.push(p);$('guard-status').textContent='Midiendo guardia… '+guardFrames.length+'/12';
     if(guardFrames.length>=12){
      guardCollect=false;base=POVMotion.medianRef(guardFrames);POVPose.setGuard(cal,guardPoses);
      targetHead.set(0,1.62,0);head.copy(targetHead);
      for(const s of ['L','R']){let k=slots[s];if(k?.q&&now()-k.last<550)k.ref=k.q.clone();}
      $('guard-cal').disabled=false;$('enter').disabled=false;$('reach-cal').hidden=false;$('reach-cal').disabled=false;
      setDistance(.38);$('guard-status').textContent='Guardia medida. Medí tu alcance real o entrá con la bolsa cerca (0,38 m).';
     }
    }else $('guard-status').textContent='Flexioná ambos codos y levantá los puños a tu guardia.';
   }else $('guard-status').textContent='Mostrá ambos codos y muñecas a la cámara.';
  }
  if(reachSide&&cal?.guard){
   const s=reachSide,g=cal.guard[s],p=POVPose.readPose(w,cal),a=p?.arms[s],label=s==='L'?'IZQUIERDO':'DERECHO';
   if(t>reachTimeout){finishReach(false);}
   else if(t>reachReadyAt&&a&&a.wr.z>g.wr.z+.035&&a.wr.z>a.sh.z+.17){
    // Eight successive samples of the user's actual reach, not a theoretical maximum.
    reachFrames.push(p);$('guard-status').textContent='Mantené el puño '+label+' extendido… '+reachFrames.length+'/10';
    if(reachFrames.length>=10){
     if(POVPose.learnReach(cal,s,reachFrames)){
      if(s==='R')finishReach(true);
      else{reachSide='R';reachFrames=[];reachReadyAt=t+1100;reachTimeout=t+25000;$('guard-status').textContent='Volvé a guardia y extendé el puño DERECHO hacia la cámara.';}
     }else reachFrames=[];
    }
   }else if(t>reachReadyAt){reachFrames=[];$('guard-status').textContent='Extendé el puño '+label+' hacia la cámara y sostenelo.';}
  }
  if(mode==='live'&&cal&&!guardCollect){const ref=reference(l),pos=POVMotion.headTarget(ref,base,v.videoWidth/v.videoHeight||1.333);if(pos)targetHead.copy(pos);}
 }catch(e){$('camera-status').textContent='Error de seguimiento: '+e.message;lastResult=null;nextDetect=t+800;}
}
function contact(dt){
 for(const s of ['L','R']){const a=arms.arm[s];if(!arms.live[s]||!a.rawPoint){previous[s]=null;pendulum.latch[s]=false;continue;}
 const p=a.rawPoint,old=previous[s];previous[s]=p.clone();const hit=pendulum.contact(s,old,p,dt);
 if(hit){count++;impact(hit.speed);$('count').textContent=count;}
 }
}
function tick(t){let dt=clamp((t-lastFrame)/1000,.001,.08);lastFrame=t;infer(t);
 let fresh=(mode==='live'||mode==='ready'&&!!cal)&&lastResult&&t-lastStamp<240;head.lerp(targetHead,1-Math.exp(-dt*13));if(mode==='demo')head.set(0,1.62,0);
 for(const s of ['L','R']){const k=slots[s];phone[s]=k?.ref&&k.q&&t-k.last<250?POVPose.phoneTwist(k.q,k.ref):null;}
 const pose=mode==='demo'?demoPose():fresh?POVPose.retarget(POVPose.readPose(lastResult.worldLandmarks?.[0],cal),cal):null;
 const playing=mode==='live'||mode==='demo';arms.apply(pose,head,t,mode==='demo'?{}:phone,mode==='demo'?t:lastStamp,playing?(s,p)=>pendulum.outside(s,p,previous[s]):null);
 if(playing)contact(dt);else{previous={};pendulum.latch={L:false,R:false};}
 pendulum.step(dt);
 world.camera.position.copy(head);world.camera.lookAt(head.clone().add(V(0,-.07,1)));world.renderer.render(world.scene,world.camera);
 if(t-lastUI>250){lastUI=t;$('tracking').textContent=mode==='demo'?'SIMULADO':fresh&&pose?'En vivo':stream?'Buscando pose':'Sin cámara';$('tracking').classList.toggle('good',!!(fresh&&pose));$('hz').textContent=poseHz+' Hz cámara';for(const s of ['L','R']){let label=s==='L'?'left':'right',k=slots[s];$(label+'-speed').textContent=pose&&arms.live[s]?arms.arm[s].velocity.toFixed(1)+' m/s':'—';$(label+'-sensor').textContent=phone[s]!==null?'iPhone · '+(k.hz||0)+' Hz':k&&t-k.last<550?'Calibrá el iPhone':'Sin teléfono';}
 if(mode==='live')$('hint').textContent=!fresh||!pose?'No veo tu postura. Volvé al encuadre.':!arms.live.L||!arms.live.R?'Seguimiento parcial · mantené los puños en el encuadre':'Seguimiento en vivo · bolsa virtual.';}
 requestAnimationFrame(tick);
}
setInterval(()=>{poseHz=poseCount;poseCount=0},1000);addEventListener('resize',()=>{world.camera.aspect=innerWidth/innerHeight;world.camera.updateProjectionMatrix();world.renderer.setSize(innerWidth,innerHeight)});addEventListener('pagehide',()=>{if(stream)for(const t of stream.getTracks())t.stop()});requestAnimationFrame(tick);window.__pov={arms,world,pendulum,demoPose,calibrate:POVPose.calibrate};
})();
