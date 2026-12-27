(function(){
'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),role=params.get('hand'),roomParam=params.get('room'),O=window.Optical,now=()=>performance.now(),fmt=(x,n=2)=>Number.isFinite(x)?x.toFixed(n).replace('.',','):'—',names=['Izquierda','Derecha'],colors=['#63d2e5','#f4a87b'],validRoom=r=>/^[a-z0-9]{12}$/.test(r||'');
if(role==='L'||role==='R'){phone(role==='L'?0:1);return;}
$('host').hidden=false;
const video=$('video'),overlay=$('overlay'),ctx=overlay.getContext('2d'),plot=$('plot'),pc=plot.getContext('2d'),tracks=[O.createTrack(),O.createTrack()],sensors=[{},{}],sizes=[O.SIZE,O.SIZE];
const room=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('');
function qr(id,url){let q=qrcode(0,'M');q.addData(url);q.make();let n=q.getModuleCount(),c=document.createElement('canvas'),u=4;c.width=c.height=(n+8)*u;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+4)*u,(i+4)*u,u,u);$(id).replaceChildren(c);}
for(let i=0;i<2;i++){let url=new URL('./',location.href);url.searchParams.set('hand',i===0?'L':'R');url.searchParams.set('room',room);$('link'+i).href=url.href;$('link'+i).target='_blank';$('link'+i).rel='noopener';try{qr('qr'+i,url.href)}catch{}}
let peer;
try{peer=new Peer('ringside-optical-'+room);peer.on('connection',c=>{let i=c.metadata?.hand==='L'?0:c.metadata?.hand==='R'?1:-1;if(i<0){c.close();return;}c.on('data',d=>{if(!d||d.t!=='sensor')return;const a=sensors[i];a.at=now();a.hz=Number.isFinite(d.hz)?d.hz:0;a.acc=Number.isFinite(d.acc)?d.acc:null;a.gyro=Array.isArray(d.gyro)?d.gyro:null;a.orientation=Array.isArray(d.ori)?d.ori:null;if(Number.isFinite(d.size)&&d.size>.038&&d.size<.074)sizes[i]=d.size;});});peer.on('error',()=>{ /* Optical identification is independent of PeerJS. */ });peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});}catch{}
let stream=null,worker=null,busy=false,session=0,w=0,h=0,focalRatio=1/(2*Math.tan(65*Math.PI/360)),calibrated=false,calibration=null,guard=null,guardCapture=null,processed=0,lastRateAt=now(),hz=0,detectHz=[0,0],detections=[0,0],lastMarkers=[],lastDelay=0,resolution='',lastVideoTime=-1,test=null,reportData=null,deviceKey='',lastResultAt=0,lastUI=0;
function setStatus(s,live=false){$('global-status').innerHTML='<i></i>'+s;$('global-status').classList.toggle('live',live);}
function resetTracking(){for(let i=0;i<2;i++)tracks[i]=O.createTrack();lastMarkers=[];guard=null;guardCapture=null;calibration=null;detectHz=[0,0];detections=[0,0];processed=0;hz=0;lastRateAt=now();lastVideoTime=-1;lastResultAt=0;ctx.clearRect(0,0,overlay.width,overlay.height);$('guard-status').textContent='';}
async function devices(){try{const a=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'),sel=$('camera'),old=sel.value;sel.replaceChildren(new Option('Cámara predeterminada',''));a.forEach((d,i)=>sel.add(new Option(d.label||'Cámara '+(i+1),d.deviceId)));if([...sel.options].some(o=>o.value===old))sel.value=old;}catch{}}
devices();
function calibrationText(){ $('cal-status').textContent=calibrated?'Lente calibrada · distancia estimada en metros.':'Sin calibrar: distancias aproximadas (lente supuesta de 65°).'; }
function stop(){session++;if(worker){worker.terminate();worker=null;}busy=false;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.pause();if(test){test=null;$('testbar').hidden=true;}$('placeholder').hidden=false;$('start').disabled=false;$('stop').disabled=true;$('guard').disabled=true;$('test').disabled=true;$('calibrate').disabled=true;$('camera-info').textContent='Sin video';setStatus('Cámara apagada');resetTracking();}
async function start(){
 if(stream)stop();let token=++session;$('start').disabled=true;setStatus('Solicitando cámara…');
 try{
  if(!navigator.mediaDevices?.getUserMedia||!window.createImageBitmap||!window.OffscreenCanvas)throw Error('Abrí esta página en Chrome o Edge actualizado, por HTTPS.');
  const width=+$('quality').value,selected=$('camera').value,videoConfig={width:{ideal:width},height:{ideal:Math.round(width*9/16)},frameRate:{ideal:30,max:60}};
  if(selected)videoConfig.deviceId={exact:selected};
  const s=await navigator.mediaDevices.getUserMedia({video:videoConfig,audio:false});if(token!==session){s.getTracks().forEach(t=>t.stop());return;}stream=s;video.srcObject=s;await video.play();
  let scale=Math.min(1,width/video.videoWidth);w=Math.round(video.videoWidth*scale);h=Math.round(video.videoHeight*scale);if(!w||!h)throw Error('La cámara no devolvió una imagen.');
  overlay.width=w;overlay.height=h;$('camera-view').style.aspectRatio=w+'/'+h;resolution=video.videoWidth+'×'+video.videoHeight;deviceKey='ringside-optics-'+(s.getVideoTracks()[0].getSettings().deviceId||selected||'default');focalRatio=1/(2*Math.tan(65*Math.PI/360));calibrated=false;
  try{let stored=JSON.parse(localStorage.getItem(deviceKey));if(stored?.ratio>.35&&stored.ratio<2.6&&stored.aspect===Math.round(w/h*100)){focalRatio=stored.ratio;calibrated=true;}}catch{}
  calibrationText();resetTracking();worker=new Worker('worker.js?v=1');worker.onmessage=e=>{if(token!==session)return;busy=false;result(e.data);};worker.onerror=e=>{if(token!==session)return;setStatus('Error de lector');$('camera-info').textContent=e.message||'Error al procesar imagen';stop();};
  $('placeholder').hidden=true;$('stop').disabled=false;$('calibrate').disabled=false;setStatus('Webcam activa',true);await devices();$('start').disabled=false;$('start').textContent='Reiniciar cámara';capture(token);
 }catch(e){if(token!==session)return;stop();$('camera-info').textContent=e.name==='NotAllowedError'?'Permiso de cámara denegado.':e.message;setStatus('No se pudo iniciar');}
}
$('start').onclick=start;$('stop').onclick=()=>{stop();$('start').textContent='Activar webcam';};$('camera').onchange=()=>{if(stream)start();};$('quality').onchange=()=>{if(stream)start();};
function capture(token){
 if(token!==session||!stream||!worker)return;
 if(!busy&&video.readyState>=2&&video.currentTime!==lastVideoTime){
  lastVideoTime=video.currentTime;busy=true;const stamp=now();createImageBitmap(video).then(bitmap=>{if(token!==session||!worker){bitmap.close();return;}worker.postMessage({bitmap,w,h,stamp,f:focalRatio*w,sizes},[bitmap]);}).catch(()=>{busy=false;});
 }
 if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(()=>capture(token));else requestAnimationFrame(()=>capture(token));
}
function fresh(i,t=now()){return tracks[i].visible&&tracks[i].last>0&&t-tracks[i].last<250;}
function result(data){
 if(data.error){$('camera-info').textContent=data.error;return;}let t=now();processed++;lastResultAt=t;lastDelay=t-data.stamp;lastMarkers=data.markers;const present=[false,false];
 for(const m of data.markers){const i=m.id;present[i]=true;detections[i]++;O.track(tracks[i],m,data.stamp);}
 for(let i=0;i<2;i++)tracks[i].visible=present[i];
 if(calibration){
  if(t>calibration.until){calibration=null;calibrationText();$('cal-status').textContent+=' No se obtuvo una muestra estable.';$('calibrate').disabled=false;}
  else{
   const m=data.markers.slice().sort((a,b)=>b.edge-a.edge)[0],v=m&&O.focalSample(m.corners,sizes[m.id],calibration.z,w,h);
   if(v){calibration.values.push(v);if(calibration.values.length>15)calibration.values.shift();let a=calibration.values,med=O.median(a);$('cal-status').textContent='No muevas el teléfono · '+a.length+'/15';
    if(a.length>=15&&Math.max(...a)-Math.min(...a)<med*.06){focalRatio=med/w;calibrated=true;try{localStorage.setItem(deviceKey,JSON.stringify({ratio:focalRatio,aspect:Math.round(w/h*100)}));}catch{}calibration=null;calibrationText();$('calibrate').disabled=false;guard=null;for(let i=0;i<2;i++)tracks[i]=O.createTrack();$('guard-status').textContent='Lente medida. Marcá de nuevo la guardia.';}
   }else{calibration.values=[];$('cal-status').textContent='Centrala en la webcam, de frente, sin inclinar.';}
  }
 }
 if(guardCapture){
  if(t>guardCapture.until){guardCapture=null;$('guard-status').textContent='No pude ver ambos marcadores de forma estable. Reintentá.';}
  else if(present.every(Boolean)){
   guardCapture.frames.push(tracks.map(a=>a.raw.slice()));if(guardCapture.frames.length>=12){guard=[0,1].map(i=>[0,1,2].map(j=>O.median(guardCapture.frames.map(a=>a[i][j]))));guardCapture=null;$('guard-status').textContent='Guardia medida. Ahora acercá y alejá cada puño.';}
  }else guardCapture.frames=[];
 }
 if(test){
  test.frames++;test.delays.push(lastDelay);
  for(let i=0;i<2;i++){let a=test.hands[i];if(present[i]){if(a.lastSeen!==null&&t-a.lastSeen>200)a.longest=Math.max(a.longest,t-a.lastSeen);a.lastSeen=t;if(a.lostAt!==null){a.longest=Math.max(a.longest,t-a.lostAt);a.lostAt=null;}a.seen++;let m=data.markers.find(m=>m.id===i);a.zmin=Math.min(a.zmin,m.position[2]);a.zmax=Math.max(a.zmax,m.position[2]);}
    else{if(a.lostAt===null)a.lostAt=t;}}
 }
 drawMarkers();
}
function drawMarkers(){ctx.clearRect(0,0,w,h);ctx.font='600 '+Math.max(16,Math.round(w/90))+'px system-ui';ctx.lineWidth=Math.max(2,w/500);
 for(const m of lastMarkers){let i=m.id;ctx.strokeStyle=colors[i];ctx.fillStyle=colors[i];ctx.beginPath();m.corners.forEach((p,j)=>j?ctx.lineTo(w-p.x,p.y):ctx.moveTo(w-p.x,p.y));ctx.closePath();ctx.stroke();let c=m.corners[0];ctx.beginPath();ctx.arc(w-c.x,c.y,Math.max(3,w/300),0,Math.PI*2);ctx.fill();let label=names[i]+' · '+fmt(m.position[2])+' m',x=w-m.cx,y=m.cy-Math.max(15,m.edge/2+10);x=Math.max(12,Math.min(w-180,x-ctx.measureText(label).width/2));y=Math.max(22,y);ctx.fillStyle='#09131de5';ctx.fillRect(x-5,y-18,ctx.measureText(label).width+10,25);ctx.fillStyle=colors[i];ctx.fillText(label,x,y);}
}
$('calibrate').onclick=()=>{const z=+$('cal-distance').value/100;if(z<.35||z>1.8){$('cal-status').textContent='Ingresá una distancia de 35 a 180 cm.';return;}calibration={z,until:now()+25000,values:[]};$('calibrate').disabled=true;$('cal-status').textContent='Sujetá una pantalla al centro, de frente, a '+Math.round(z*100)+' cm.';};
$('guard').onclick=()=>{guardCapture={frames:[],until:now()+12000};$('guard-status').textContent='Mantené ambas pantallas visibles en guardia durante un segundo.';};
$('test').onclick=()=>{if(test)return;test={start:now(),frames:0,delays:[],hands:[0,1].map(()=>({seen:0,lostAt:now(),lastSeen:null,longest:0,zmin:Infinity,zmax:-Infinity}))};$('testbar').hidden=false;$('report').hidden=true;$('test').disabled=true;$('guard').disabled=true;};
function completeTest(t){const a=test;test=null;$('testbar').hidden=true;let seconds=(t-a.start)/1000;reportData={duration:seconds,frames:a.frames,hz:a.frames/seconds,delay:a.delays.length?O.median(a.delays):null,calibrated,resolution,hands:a.hands.map(x=>({seen:a.frames?x.seen/a.frames:0,hz:x.seen/seconds,longest:Math.max(x.longest,x.lostAt===null?(x.lastSeen&&t-x.lastSeen>200?t-x.lastSeen:0):t-x.lostAt),range:Number.isFinite(x.zmin)?x.zmax-x.zmin:null}))};const r=reportData;
 $('report-text').textContent='Procesamiento: '+fmt(r.hz,1)+' Hz · demora de lectura '+fmt(r.delay,0)+' ms · '+(r.calibrated?'lente calibrada':'distancia aproximada')+'. No es una prueba de precisión absoluta.';
 $('report-rows').replaceChildren(...r.hands.map((v,i)=>{let el=document.createElement('div');el.className='result-row';const strong=document.createElement('b');strong.textContent=names[i]+': '+fmt(v.seen*100,0)+'% de cuadros detectados';el.append(strong,document.createTextNode(' · '+fmt(v.hz,1)+' Hz · mayor pérdida '+fmt(v.longest/1000,2)+' s · cambio de profundidad '+(v.range===null?'—':fmt(v.range*100,0)+' cm')));return el;}));$('report').hidden=false;
}
$('copy').onclick=async()=>{if(!reportData)return;let r=reportData,txt='Ringside Optical Lab 1\n'+r.resolution+' | '+fmt(r.hz,1)+' cuadros/s | demora '+fmt(r.delay,0)+' ms | lente '+(r.calibrated?'calibrada':'aproximada')+'\n'+r.hands.map((v,i)=>names[i]+': '+fmt(v.seen*100,0)+'% detectados, '+fmt(v.hz,1)+' Hz, pérdida máx. '+fmt(v.longest/1000,2)+' s, recorrido de profundidad '+(v.range===null?'—':fmt(v.range*100,0)+' cm')).join('\n');try{await navigator.clipboard.writeText(txt);$('copy').textContent='Diagnóstico copiado';setTimeout(()=>$('copy').textContent='Copiar diagnóstico',1600);}catch{window.prompt('Copiá este diagnóstico',txt);}};
function drawPlot(t){
 const W=plot.width,H=plot.height,top=28,bot=H-22,mid=W/2,maxZ=Math.max(2.5,...tracks.map((a,i)=>fresh(i,t)?a.position[2]*1.15:0)),scale=(bot-top)/maxZ,px=x=>mid-x*scale,pz=z=>top+z*scale;
 pc.fillStyle='#111821';pc.fillRect(0,0,W,H);pc.strokeStyle='#2d3948';pc.lineWidth=1;pc.font='12px system-ui';pc.fillStyle='#8e9dad';
 for(let z=.5;z<=maxZ;z+=.5){let y=pz(z);pc.beginPath();pc.moveTo(24,y);pc.lineTo(W-24,y);pc.stroke();pc.fillText(fmt(z,1)+' m',10,y-5);}
 pc.beginPath();pc.moveTo(mid,top);pc.lineTo(mid,bot);pc.stroke();pc.fillStyle='#a8b3c1';pc.fillRect(mid-19,8,38,13);pc.fillStyle='#10141b';pc.fillText('CAM',mid-14,19);
 for(let i=0;i<2;i++){if(guard){let g=guard[i];pc.strokeStyle=colors[i]+'88';pc.setLineDash([4,4]);pc.beginPath();pc.arc(px(g[0]),pz(g[2]),9,0,Math.PI*2);pc.stroke();pc.setLineDash([]);}
 if(fresh(i,t)){const p=tracks[i].position;pc.fillStyle=colors[i];pc.beginPath();pc.arc(px(p[0]),pz(p[2]),9,0,Math.PI*2);pc.fill();pc.fillText(names[i]+' · '+fmt(p[2])+' m',px(p[0])+14,pz(p[2])-5);}}
}
function update(t){
 if(t-lastUI<65){requestAnimationFrame(update);return;}lastUI=t;
 if(t-lastRateAt>=1000){let dt=(t-lastRateAt)/1000;hz=processed/dt;detectHz=detections.map(a=>a/dt);processed=0;detections=[0,0];lastRateAt=t;}
 if(stream){
  const both=fresh(0,t)&&fresh(1,t);$('guard').disabled=!both||!!guardCapture||!!test;$('test').disabled=!both||!!test||!!calibration||!!guardCapture;$('camera-info').textContent=resolution+' · '+fmt(hz,0)+' análisis/s · '+fmt(lastDelay,0)+' ms';
  if(lastResultAt&&t-lastResultAt>450)ctx.clearRect(0,0,w,h);
  if(test){const passed=(t-test.start)/1000;$('progress').value=Math.min(20,passed);$('seconds').textContent=Math.max(0,Math.ceil(20-passed))+' s';$('phase').textContent=passed<4?'1/4 · Mantené la guardia':passed<10?'2/4 · Acercá y alejá el izquierdo':passed<16?'3/4 · Acercá y alejá el derecho':'4/4 · Girá suavemente ambos puños';if(passed>=20)completeTest(t);}
 }
 for(let i=0;i<2;i++){const a=tracks[i],on=fresh(i,t),label=$('status'+i);label.textContent=on?'Detectado':'Sin detectar';label.classList.toggle('good',on);$('distance'+i).innerHTML=on?fmt(a.position[2])+' <small>m</small>':'— <small>m</small>';$('xy'+i).textContent=on?fmt(-a.position[0]*100,0)+' / '+fmt(-a.position[1]*100,0)+' cm':'—';$('delta'+i).textContent=on&&guard?fmt((guard[i][2]-a.position[2])*100,0)+' cm':'—';$('speed'+i).textContent=on?fmt(a.velocity,1)+' m/s':'—';$('hz'+i).textContent=stream?fmt(detectHz[i],0)+' Hz':'—';$('quality'+i).textContent=on?fmt(a.sample.edge,0)+' px / '+fmt(a.sample.tilt,0)+'°':'—';let s=sensors[i];$('sensor'+i).textContent=s.at&&t-s.at<1800?fmt(s.hz,0)+' Hz · '+(s.acc===null?'sin acel.':fmt(s.acc,1)+' m/s²'):'Opcional / sin señal';}
 drawPlot(t);requestAnimationFrame(update);
}
requestAnimationFrame(update);addEventListener('pagehide',stop);window.__optical={tracks,report:()=>reportData};

function phone(id){
 $('phone').hidden=false;document.documentElement.style.colorScheme='light';document.body.style.background='#fff';$('hand-label').textContent='MANO '+names[id].toUpperCase();const c=$('marker'),x=c.getContext('2d');let physical=O.SIZE,wake=null;
 function paint(){let css=Math.min(innerWidth,innerHeight);c.width=c.height=Math.round(css*devicePixelRatio);O.paint(x,id,0,0,c.width);physical=O.SIZE*(c.getBoundingClientRect().width/Math.min(screen.width,screen.height));}
 paint();addEventListener('resize',paint);
 async function awake(){try{wake=await navigator.wakeLock.request('screen');$('keep-awake').textContent='Pantalla activa';wake.addEventListener('release',()=>{$('keep-awake').textContent='Mantener pantalla encendida';});}catch{$('keep-awake').textContent='Configurá bloqueo automático manualmente';}}
 $('keep-awake').onclick=awake;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&wake)awake();});
 let conn=null,peer=null,started=false,acc=null,ori=null,gyro=null,motionCount=0,hz=0,lastSent=0;
 function send(force=false){let t=now();if(!conn?.open||(!force&&t-lastSent<25))return;lastSent=t;try{conn.send({t:'sensor',acc,ori,gyro,hz,size:physical});}catch{}}
 function dial(){if(!peer?.open||conn?.open)return;const c=peer.connect('ringside-optical-'+roomParam,{serialization:'json',reliable:false,metadata:{hand:id===0?'L':'R'}});conn=c;c.on('open',()=>{$('phone-status').textContent='Sensores conectados · marcador activo';send(true);});c.on('error',()=>{setTimeout(dial,1500);});c.on('close',()=>{$('phone-status').textContent='Marcador activo · reconectando sensores';setTimeout(dial,1500);});setTimeout(()=>{if(conn===c&&!c.open){c.close();dial();}},7000);}
 $('sensor-on').onclick=async()=>{if(started)return;started=true;$('sensor-on').disabled=true;try{
  if(!validRoom(roomParam))throw Error('Escaneá el QR de la PC para conectar sensores.');
  const permissions=[];if(typeof DeviceMotionEvent!=='undefined'&&typeof DeviceMotionEvent.requestPermission==='function')permissions.push(DeviceMotionEvent.requestPermission());if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function')permissions.push(DeviceOrientationEvent.requestPermission());const grants=await Promise.allSettled(permissions);if(grants.length&&grants.every(v=>v.status!=='fulfilled'||v.value!=='granted'))throw Error('Permisos de movimiento rechazados; el marcador sigue activo.');
  addEventListener('devicemotion',e=>{let v=e.acceleration;acc=v&&[v.x,v.y,v.z].every(Number.isFinite)?Math.hypot(v.x,v.y,v.z):null;let r=e.rotationRate;gyro=r&&[r.alpha,r.beta,r.gamma].every(Number.isFinite)?[r.alpha,r.beta,r.gamma]:null;motionCount++;send();});addEventListener('deviceorientation',e=>{if([e.alpha,e.beta,e.gamma].every(Number.isFinite)){ori=[e.alpha,e.beta,e.gamma];send();}});awake();
  peer=new Peer();peer.on('open',dial);peer.on('error',()=>{$('phone-status').textContent='Sin conexión de sensores. Marcador activo.';setTimeout(dial,1500);});peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});$('phone-status').textContent='Conectando sensores…';setInterval(()=>{hz=motionCount;motionCount=0;send(true);},1000);
 }catch(e){$('phone-status').textContent=e.message;started=false;$('sensor-on').disabled=false;}};
 // Marker stays available after reload, even if sensors were not permitted.
}
})();
