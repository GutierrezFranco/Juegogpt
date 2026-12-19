/* A local, opt-in webcam tracker with an isolated worker, calibration, lost-face handling and manual fallback. */
(function(root){
'use strict';
const RAD=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function poseFromMatrix(m){
  if(!m||m.length!==16||!Array.from(m).every(Number.isFinite))return null;
  // Normalize row/column-major packing via the location of affine translation.
  if(Math.abs(m[12])+Math.abs(m[13])+Math.abs(m[14])>Math.abs(m[3])+Math.abs(m[7])+Math.abs(m[11]))m=Array.from({length:16},(_,i)=>m[(i%4)*4+Math.floor(i/4)]);
  const x=Math.hypot(m[0],m[4],m[8]),y=Math.hypot(m[1],m[5],m[9]),z=Math.hypot(m[2],m[6],m[10]);
  if(Math.min(x,y,z)<.001)return null;
  return {yaw:Math.atan2(m[2]/z,m[10]/z),pitch:Math.asin(clamp(m[6]/z,-1,1))};
}
function delta(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b));}
function response(x,gain=3,limit=2.38){const sign=Math.sign(x),v=Math.max(0,Math.abs(x)-1.5*RAD);return sign*Math.min(limit,v*gain);}
function filterPose(p,neutral,gain=3,inverted=false){
  if(!p||!neutral)return {yaw:0,pitch:0};
  // Camera image is unmirrored. Looking towards the pilot's left means positive camera yaw.
  return {yaw:response(delta(p.yaw,neutral.yaw),gain)*(inverted?-1:1),pitch:response(delta(p.pitch,neutral.pitch),gain*.75,.85)};
}
function create(video,notify){
  let worker=null,stream=null,timer=0,version=0,on=false,ready=false,busy=false,neutral=null,latest=null,lastSeen=0,started=0,lastVideo=-1,gain=3,inverted=false,status='off',detail='',frameStarted=0;
  const emit=(state,msg='')=>{status=state;detail=msg;notify({state,message:msg,active:on});};
  function cleanup(){
    version++;on=false;ready=false;busy=false;clearInterval(timer);timer=0;
    if(worker){worker.terminate();worker=null;}if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    video.srcObject=null;neutral=null;latest=null;lastSeen=0;
  }
  function fail(msg){cleanup();emit('error',msg);}
  function stop(){cleanup();emit('off','Webcam apagada');}
  function calibrate(){if(on){neutral=null;latest=null;lastSeen=0;emit(ready?'calibrate':'loading',ready?'Mirá al centro de la pantalla':'Cargando el modelo');}}
  function receive(e){
    if(!on)return;
    const d=e.data;
    if(d.type==='error'){fail('No se pudo cargar o usar el detector. '+d.message);return;}
    if(d.type==='ready'){ready=true;emit('calibrate','Mirá al centro de la pantalla');return;}
    if(d.type==='pose'){
      busy=false;const p=poseFromMatrix(d.matrix);
      if(!p)return;
      const now=performance.now();lastSeen=now;latest=p;
      if(!neutral){neutral={...p};emit('tracking','Vista centrada');}
      else if(status!=='tracking')emit('tracking','Rostro detectado');
    }
  }
  async function tick(){
    if(!on)return;
    const now=performance.now(),id=version;
    if(!ready){if(now-started>75000)fail('El detector tardó demasiado en cargar. Revisá internet y reintentá.');return;}
    if(lastSeen&&now-lastSeen>450&&status==='tracking')emit('lost','No veo tu rostro. Volvé a mirar hacia la cámara.');
    if(busy){if(now-frameStarted>4000)fail('El detector dejó de responder. Reintentá.');return;}
    if(video.readyState<2||video.currentTime===lastVideo)return;
    busy=true;frameStarted=now;lastVideo=video.currentTime;
    try{
      const bitmap=await createImageBitmap(video,{resizeWidth:320,resizeHeight:Math.round(320*video.videoHeight/video.videoWidth),resizeQuality:'low'});
      if(!on||version!==id){bitmap.close();return;}
      try{worker.postMessage({type:'frame',bitmap,stamp:now},[bitmap]);}catch(error){bitmap.close();throw error;}
    }catch(error){if(version===id)fail('No se pudo leer la cámara: '+error.message);}
  }
  async function start(deviceId=''){
    cleanup();on=true;started=performance.now();lastVideo=-1;const id=version;emit('loading','Solicitando acceso a la cámara…');
    try{
      if(!navigator.mediaDevices?.getUserMedia||typeof Worker==='undefined'||typeof createImageBitmap==='undefined')throw Error('Necesitás Chrome/Edge actualizado y una página HTTPS.');
      const constraints={width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}};
      if(deviceId)constraints.deviceId={exact:deviceId};
      const media=await navigator.mediaDevices.getUserMedia({video:constraints,audio:false});
      if(version!==id){media.getTracks().forEach(t=>t.stop());return;}
      stream=media;for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(on&&version===id)fail('Se desconectó la cámara.');});
      video.srcObject=stream;await video.play();if(version!==id)return;
      started=performance.now();emit('loading','Descargando detector facial (primera vez)…');
      worker=new Worker('../headtrack-worker.js?v=05');worker.onmessage=e=>{if(version===id)receive(e);};worker.onerror=()=>{if(version===id)fail('No se pudo iniciar el detector. Revisá internet y permisos.');};
      worker.postMessage({type:'init'});timer=setInterval(tick,48);
    }catch(error){if(version===id)fail(error.name==='NotAllowedError'?'Permiso rechazado. Habilitá Cámara en los permisos del sitio y reintentá.':error.name==='NotReadableError'?'La cámara está ocupada. Cerrá otras aplicaciones que la estén usando.':String(error.message||error));}
  }
  async function devices(){try{return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');}catch{return [];}}
  function get(now=performance.now()){
    if(!on||!latest||!neutral||now-lastSeen>450)return {yaw:0,pitch:0,valid:false};
    return {...filterPose(latest,neutral,gain,inverted),valid:true};
  }
  return {start,stop,calibrate,get,devices,setGain(v){gain=clamp(Number(v)||3,1,5)},setInverted(v){inverted=!!v},active:()=>on,status:()=>({state:status,message:detail,active:on})};
}
const api={create,poseFromMatrix,filterPose,response};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FlightHead=api;
})(typeof window!=='undefined'?window:globalThis);
