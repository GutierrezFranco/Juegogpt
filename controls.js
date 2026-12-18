(function(root){
'use strict';
const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),D=Math.PI/180;
const wrap=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
function angles(e){
  if(e.beta==null||e.gamma==null)return null;
  // Same orientation conversion used in the field-tested v0.1. Gravity-relative angles ignore yaw drift.
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(e.beta*D,(e.alpha||0)*D,-e.gamma*D,'YXZ')).multiply(new THREE.Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2));
  const a=new THREE.Vector3(0,1,0).applyQuaternion(q),b=new THREE.Vector3(1,0,0).applyQuaternion(q),z=new THREE.Vector3(0,0,1).applyQuaternion(q);
  return [Math.atan2(z.y,a.y),Math.atan2(b.y,a.y)];
}
function axes(a,ref,range=35,dead=2,invertRoll=false,invertPitch=false){
  const curve=x=>{const n=clamp((Math.abs(x)-dead*D)/((range-dead)*D),0,1);return Math.sign(x)*(.68*n+.32*n*n*n)};
  // Actual user test: pitch correct, roll reversed. Correct only roll.
  return {pitch:-curve(wrap(a[0]-ref[0]))*(invertPitch?-1:1),roll:-curve(wrap(a[1]-ref[1]))*(invertRoll?-1:1)};
}
// Host-side time-based conditioning: subject to measured sensor noise, not aircraft inertia.
function createAxisFilter(){
  let value=0,centered=true;
  return {update(raw,dt){
    raw=clamp(Number.isFinite(raw)?raw:0,-1,1);
    if(centered){if(Math.abs(raw)>.035)centered=false;}else if(Math.abs(raw)<.018)centered=true;
    const target=centered?0:Math.sign(raw)*Math.max(0,(Math.abs(raw)-.018)/.982);
    const tau=centered?.035:.065;
    value+=(target-value)*(1-Math.exp(-clamp(dt,0,.1)/tau));
    if(centered&&Math.abs(value)<.001)value=0;
    return value;
  },reset(){value=0;centered=true;}};
}
function qr(el,url){
  const q=qrcode(0,'M');q.addData(url);q.make();const count=q.getModuleCount(),unit=4,margin=4;
  const cv=document.createElement('canvas');cv.width=cv.height=(count+margin*2)*unit;const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);c.fillStyle='#000';
  for(let r=0;r<count;r++)for(let col=0;col<count;col++)if(q.isDark(r,col))c.fillRect((col+margin)*unit,(r+margin)*unit,unit,unit);
  el.replaceChildren(cv);
}
function roomId(){const a=new Uint8Array(6);crypto.getRandomValues(a);return Array.from(a,n=>n.toString(16).padStart(2,'0')).join('');}
function hostLink(onAction){
  const room=roomId(),slots={},pings={},rtt={},base=new URL(location.href);base.search='';base.hash='';
  let peer,active=true,desiredPower=0;
  for(const role of ['stick','throttle']){const u=new URL(base);u.searchParams.set('c',room);u.searchParams.set('role',role);u.searchParams.set('v','041');$('url-'+role).href=u.href;qr($('qr-'+role),u.href);}
  function init(){
    try{peer=new Peer('pulso-flight-'+room);peer.on('open',()=>{$('network').textContent='Sala lista · escaneá los QR';});peer.on('disconnected',()=>{$('network').textContent='Reconectando señalización…';setTimeout(()=>{try{if(peer.disconnected&&!peer.destroyed)peer.reconnect()}catch{}},800);});
      peer.on('error',e=>{$('network').textContent='Red: '+e.type+' · teclado disponible';});
      peer.on('connection',conn=>{
        const role=conn.metadata?.role;if(!['stick','throttle'].includes(role)){conn.close();return;}
        conn.on('open',()=>{const old=slots[role];if(old&&old.conn!==conn)old.conn.close();slots[role]={conn,last:0,armed:false};active=true;if(role==='throttle')try{conn.send({t:'preset',power:desiredPower})}catch{};});
        conn.on('data',d=>{const s=slots[role];if(!s||s.conn!==conn||!d||typeof d!=='object')return;
          if(role==='stick'&&d.t==='axis'&&Number.isFinite(d.pitch)&&Number.isFinite(d.roll)){Object.assign(s,{last:performance.now(),armed:true,pitch:clamp(d.pitch,-1,1),roll:clamp(d.roll,-1,1)});}
          if(role==='throttle'&&d.t==='power'&&Number.isFinite(d.power)){desiredPower=clamp(d.power,0,1);Object.assign(s,{last:performance.now(),armed:true,power:clamp(d.power,0,1),rudder:clamp(Number(d.rudder)||0,-1,1),wheel:!!d.wheel});}
          if(d.t==='key'&&((role==='throttle'&&['gear','brake','pause','reset','approach'].includes(d.key))||(role==='stick'&&['view','lookcenter','lookleft','lookright'].includes(d.key))))onAction(d.key);
          if(d.t==='pong'&&pings[role]?.id===d.id)rtt[role]=Math.round(performance.now()-pings[role].time);
        });conn.on('close',()=>{if(slots[role]?.conn===conn)slots[role].last=0;});});
    }catch(e){$('network').textContent='Sin red de mandos · teclado disponible';}
  }
  init();
  function valid(role,now=performance.now()){const s=slots[role];return !!(active&&s?.armed&&s.conn.open&&s.last&&now-s.last<650);}
  setInterval(()=>{for(const role of ['stick','throttle']){const s=slots[role],el=$('status-'+role),ok=valid(role);el.textContent=ok?'OK · '+(rtt[role]??'—')+' ms RTT':s?.conn.open?'Esperando sensor':'Sin mando';el.classList.toggle('ok',ok);if(s?.conn.open){pings[role]={id:Math.random(),time:performance.now()};try{s.conn.send({t:'ping',id:pings[role].id})}catch{}}}},650);
  return {slots,valid,lost:()=>active&&['stick','throttle'].some(k=>slots[k]?.armed&&!valid(k)),release(){active=false;for(const k of Object.keys(slots)){slots[k].conn.close();delete slots[k]}},preset(power){desiredPower=power;const s=slots.throttle;if(s?.conn.open){s.power=power;try{s.conn.send({t:'preset',power})}catch{}}},feedback(s,paused){const conn=slots.throttle?.conn;if(conn?.open)try{conn.send({t:'state',gear:s.gear,gearTarget:s.gearTarget,gearPos:s.gearPos,gearNotice:s.gearNoticeTime>0?s.gearNotice:'',brake:s.brake,power:s.throttle,paused})}catch{}}};
}
function phone(role,code){
  $('host').classList.add('hide');$('phone').classList.remove('hide');$('role-title').textContent=role==='stick'?'Joystick':'Acelerador';$('role-caption').textContent=role==='stick'?'MANO DERECHA':'MANO IZQUIERDA';$(role+'-panel').classList.remove('hide');
  document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('selectstart',e=>e.preventDefault());
  let peer,conn,connected=false,listening=false,lastEvent=0,lastSend=0,ref=null,latest=null,seq=0,wake,rateCount=0,rateStart=performance.now(),retryTimer;
  let power=0,mode='touch',clutch=false,clutchRef=null,clutchPower=0,held={left:false,right:false,wheel:false},audio,lastZone='IDLE';
  const status=(t,ok=false)=>{$('pstate').textContent=t;$('pstate').classList.toggle('ok',ok);};
  const send=d=>{if(conn?.open)try{conn.send(d)}catch{}};
  function localFeedback(){try{if(navigator.vibrate)navigator.vibrate(14);if(audio&&audio.state==='running'){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.setValueAtTime(850,t);o.frequency.exponentialRampToValueAtTime(350,t+.035);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+.045);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.05);}}catch{}}
  function setPower(v,feedback=true){power=clamp(v,0,1);const pct=Math.round(power*100),zone=pct>=98?'MAX AB':pct>=82?'AB':pct>=78?'MIL':pct<=2?'IDLE':'POWER';$('powerlabel').innerHTML=pct+'<span>%</span>';$('powerzone').textContent=zone;$('lever-handle').style.bottom=pct+'%';$('track-fill').style.height=pct+'%';$('lever').setAttribute('aria-valuenow',pct);if(feedback&&zone!==lastZone)localFeedback();lastZone=zone;}
  function orient(e){const a=angles(e);if(!a)return;latest=a;lastEvent=performance.now();rateCount++;
    if(lastEvent-rateStart>=1000){$('hz').textContent=Math.round(rateCount*1000/(lastEvent-rateStart))+' Hz';rateCount=0;rateStart=lastEvent;}
    if(role==='stick'){
      if(!ref)ref=a.slice(); const out=axes(a,ref,+$('sensitivity').value,+$('deadzone').value,$('invert-roll').checked,$('invert-pitch').checked);
      const radius=$('stick').clientWidth*.40;$('dot').style.transform='translate(-50%,-50%) translate('+out.roll*radius+'px,'+out.pitch*radius+'px)';$('pitchread').textContent=Math.round(out.pitch*100)+'%';$('rollread').textContent=Math.round(out.roll*100)+'%';
      if(lastEvent-lastSend>=14){lastSend=lastEvent;send({t:'axis',...out,seq:++seq});}
    }else if(mode==='motion'&&clutch){if(!clutchRef){clutchRef=a.slice();clutchPower=power;}setPower(clutchPower+wrap(a[0]-clutchRef[0])/(42*D));}
  }
  async function sensors(){try{if(typeof DeviceOrientationEvent==='undefined'){status('Sin sensores');return false;}if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted'){status('Permiso denegado');return false;}if(!listening){window.addEventListener('deviceorientation',orient);listening=true;}return true;}catch(e){status('Sensor: '+e.message);return false;}}
  async function keepAwake(){try{if(navigator.wakeLock&&document.visibilityState==='visible')wake=await navigator.wakeLock.request('screen')}catch{}}
  function dial(){if(!peer||peer.destroyed)return;clearTimeout(retryTimer);if(conn?.open)return;status('Buscando cabina…');const me=peer.connect('pulso-flight-'+code,{serialization:'json',metadata:{role}});conn=me;let opened=false;
    const retry=()=>{if(conn!==me)return;connected=false;status('Reconectando…');clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(conn===me&&!me.open){try{me.close()}catch{}dial()}},1400);};
    me.on('open',()=>{if(conn!==me)return;opened=true;connected=true;status('Conectado',true);send({t:'hello'});});me.on('data',d=>{if(d.t==='ping')send({t:'pong',id:d.id});if(d.t==='preset'&&role==='throttle'){clutch=false;setPower(d.power,false);}if(d.t==='state'&&role==='throttle'){$('gear-state').textContent=d.gearNotice?.includes('BLOQUEADO')?'BLOQUEADO':d.gear?'ABAJO':d.gearPos>0&&d.gearPos<1?(d.gearTarget?'EXTENDIENDO':'RETRAYENDO'):'ARRIBA';$('brake-state').textContent=d.brake?'EXTENDIDO':'GUARDADO';$('gear-control').classList.toggle('on',d.gear);$('brake-control').classList.toggle('on',d.brake);}});
    me.on('close',retry);me.on('error',retry);retryTimer=setTimeout(()=>{if(!opened&&conn===me){try{me.close()}catch{}retry()}},6500);
  }
  $('connect').onclick=async()=>{try{audio=audio||new AudioContext();audio.resume()}catch{}if(role==='stick'&&!await sensors())return;keepAwake();clearTimeout(retryTimer);if(peer){try{peer.destroy()}catch{}}conn=null;status('Conectando…');peer=new Peer();peer.on('open',dial);peer.on('error',e=>{status('Red: '+e.type);if(e.type==='peer-unavailable') {clearTimeout(retryTimer);retryTimer=setTimeout(dial,1600)}});peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});};
  $('center').onclick=()=>{if(latest){ref=latest.slice();localFeedback();}else status('Esperando sensor…');};
  function updateMode(m){mode=m;$('touchmode').classList.toggle('active',m==='touch');$('motionmode').classList.toggle('active',m==='motion');$('clutch').classList.toggle('hide',m!=='motion');$('throttle-help').textContent=m==='touch'?'Deslizá la palanca. Conserva la potencia cuando soltás el dedo.':'Mantené el botón, incliná hacia adelante para acelerar y hacia vos para reducir. Soltá para mantener la potencia.';clutch=false;}
  $('touchmode').onclick=()=>updateMode('touch');$('motionmode').onclick=async()=>{if(await sensors())updateMode('motion');};
  const lever=$('lever');let pointer=null;function drag(e){const r=lever.getBoundingClientRect();let p=(r.bottom-e.clientY)/r.height;if(Math.abs(p-.82)<.017)p=.82;setPower(p);}
  lever.onpointerdown=e=>{if(mode!=='touch')return;e.preventDefault();pointer=e.pointerId;lever.setPointerCapture(e.pointerId);drag(e);};lever.onpointermove=e=>{if(e.pointerId===pointer)drag(e);};lever.onpointerup=lever.onpointercancel=lever.onlostpointercapture=()=>pointer=null;lever.onkeydown=e=>{if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();setPower(e.key==='Home'?0:e.key==='End'?1:power+(['ArrowUp','ArrowRight'].includes(e.key)?.025:-.025));}};
  function hold(b,on,off){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('pressed');on();};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{b.classList.remove('pressed');off();};}
  hold($('clutch'),()=>{clutch=true;clutchRef=latest?.slice()||null;clutchPower=power;},()=>clutch=false);
  document.querySelectorAll('[data-hold]').forEach(b=>hold(b,()=>held[b.dataset.hold]=true,()=>held[b.dataset.hold]=false));
  document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{localFeedback();send({t:'key',key:b.dataset.key});});
  setInterval(()=>{if(role==='throttle')send({t:'power',power,rudder:Number(held.right)-Number(held.left),wheel:held.wheel});else if(connected&&performance.now()-lastEvent>1300)status('Conectado · sin sensor');else if(connected)status('Conectado',true);},33);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')keepAwake();else{clutch=false;held={left:false,right:false,wheel:false};}});
  setPower(0,false);
}
root.FlightControls={qr,hostLink,phone,angles,axes,createAxisFilter};
})(window);
