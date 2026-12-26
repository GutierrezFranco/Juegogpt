(function(){
'use strict';
const $=id=>document.getElementById(id),now=()=>performance.now(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),finite=v=>Number.isFinite(v);
const qs=new URLSearchParams(location.search),room=qs.get('room'),hand=qs.get('hand');
const prefix='ringside-v01-';
const prevent=e=>e.preventDefault();document.addEventListener('contextmenu',prevent);document.addEventListener('selectstart',prevent);
function qr(el,url){const q=qrcode(0,'M');q.addData(url);q.make();let n=q.getModuleCount(),u=5,m=4;const c=document.createElement('canvas');c.width=c.height=(n+2*m)*u;let x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect((j+m)*u,(i+m)*u,u,u);el.replaceChildren(c);}
function randomRoom(){let a=new Uint8Array(6);crypto.getRandomValues(a);return Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');}
function hold(el,on,off){el.onpointerdown=e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch{}el.classList.add('held');on();};el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>{el.classList.remove('held');off();};}
function audioPlayer(){
 let ctx=null,muted=false,noise=null;
 function enable(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();if(!noise){noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);let data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}}catch{}}
 function tone(freq,end,len,amp,type='sine'){if(!ctx||muted||ctx.state!=='running')return;let o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+len);g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g);g.connect(ctx.destination);o.start();o.stop(t+len);}
 function thump(freq,dur,amp){if(!ctx||muted||!noise||ctx.state!=='running')return;let n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),t=ctx.currentTime;n.buffer=noise;f.type='lowpass';f.frequency.value=freq;g.gain.setValueAtTime(amp,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);n.connect(f);f.connect(g);g.connect(ctx.destination);n.start(t,Math.random()*.5);n.stop(t+dur);}
 return {enable,toggle(){muted=!muted;return muted;},play(k){if(k==='bell'||k==='end'){tone(1080,1040,.8,.12);tone(1350,1330,.65,.05);tone(690,675,.9,.045);}else if(k==='punch')thump(1600,.12,.08);else if(k==='hit'){tone(130,45,.12,.16);thump(450,.16,.38);}else if(k==='hurt'){tone(95,37,.19,.23);thump(240,.18,.42);}else if(k==='block'||k==='enemyBlock'){tone(230,80,.08,.09);thump(850,.1,.21);}else if(k==='dodge')thump(1800,.18,.1);}};
}
if(room&&['left','right'].includes(hand)){initPhone();return;}initHost();

function initPhone(){
 $('host').classList.add('hidden');$('phone').classList.remove('hidden');
 $('phone-room').textContent='SALA '+room.slice(-6).toUpperCase();
 $('hand-title').textContent='Mano '+(hand==='left'?'izquierda':'derecha');
 let peer=null,conn=null,retry=0,listening=false,lastEvent=0,lastStatus=0,count=0,rateAt=now(),sequence=0,wake=null,manualGuard=false,dodge=0,configured=false,recentPeak=null,flashTimer=null,permission=false,calRequested=false,connecting=false,rate=0;
 const detector=new BoxMotion(),sound=audioPlayer();
 function state(s){$('phone-state').textContent=s;}
 function send(d){if(conn?.open)try{conn.send(d);}catch{}}
 function alive(){send({type:'state',calibrated:detector.ready,neutral:detector.neutral(now()),sensor: detector.signal,guard:manualGuard,dodge,peak:recentPeak,hz:rate});}
 function flash(){const e=$('sensor-burst');e.classList.add('flash');clearTimeout(flashTimer);flashTimer=setTimeout(()=>e.classList.remove('flash'),150);}
 function keep(){if(document.visibilityState==='visible')try{navigator.wakeLock?.request('screen')?.then(x=>wake=x).catch(()=>{});}catch{}}
 function vec(x){if(!x||![x.x,x.y,x.z].every(finite))return null;return [x.x,x.y,x.z];}
 function motion(e){
  const t=now();lastEvent=t;count++;
  const rr=e.rotationRate,gyro=rr?Math.hypot(...[rr.alpha,rr.beta,rr.gamma].map(v=>finite(v)?v:0)):0;
  if(calRequested){detector.calibrate(t);calRequested=false;configured=false;}
  const r=detector.update({ts:t,a:vec(e.acceleration),g:vec(e.accelerationIncludingGravity),gyro});
  if(r?.type==='calibrated'){detector.threshold=+$('sensitivity').value;configured=true;$('motion-status').textContent='Calibrado · listo para golpear';$('calibrate').textContent='Recalibrar guardia';flash();}
  if(r?.type==='unstable')$('motion-status').textContent='Quedate quieto un momento…';
  if(r?.type==='punch'&&!manualGuard&&!dodge){recentPeak=r.peak;$('phone-peak').textContent=r.peak.toFixed(1);flash();send({type:'punch',seq:++sequence,peak:r.peak,rotation:r.rotation,source:'sensor'});}
  if(detector.calibrating)$('motion-status').textContent='Calibrando: mantené la mano quieta…';
  if(t-lastStatus>75){lastStatus=t;$('meter').style.width=clamp(detector.lastMagnitude/40*100,0,100)+'%';if(detector.ready&&!r)$('motion-status').textContent=detector.neutral(t)?'Orientación de guardia':'En movimiento';}
  if(t-rateAt>=1000){rate=Math.round(count*1000/(t-rateAt));$('phone-hz').textContent=rate;rateAt=t;count=0;}
 }
 async function activate(){
  if(typeof DeviceMotionEvent==='undefined'){state('Este navegador no ofrece sensores. Usá los botones.');return false;}
  try{if(typeof DeviceMotionEvent.requestPermission==='function'&&await DeviceMotionEvent.requestPermission()!=='granted'){state('Permiso de movimiento denegado. Control táctil disponible.');return false;}
   if(!listening){window.addEventListener('devicemotion',motion);listening=true;}permission=true;calRequested=true;$('motion-status').textContent='Preparando calibración…';return true;
  }catch(e){state('No se pudo acceder al sensor. Control táctil disponible.');return false;}
 }
 function dial(){
  if(!peer||peer.destroyed||!peer.open||conn?.open)return;clearTimeout(retry);state('Buscando ring…');const c=peer.connect(prefix+room,{serialization:'json',metadata:{hand,version:1}});conn=c;let opened=false;
  const again=()=>{if(conn!==c)return;state('Reconectando…');clearTimeout(retry);retry=setTimeout(()=>{if(conn===c&&!c.open){try{c.close()}catch{}dial();}},1700);};
  c.on('open',()=>{if(conn!==c)return;opened=true;state('Conectado · '+(permission?'sensor activo':'modo táctil'));send({type:'hello'});alive();});
  c.on('data',d=>{if(d?.type==='ping')send({type:'pong',id:d.id});if(d?.type==='feedback'){flash();try{navigator.vibrate?.(15);}catch{}}});
  c.on('close',again);c.on('error',again);retry=setTimeout(()=>{if(!opened&&conn===c){try{c.close()}catch{}again();}},6500);
 }
 $('connect').onclick=async()=>{if(connecting)return;connecting=true;sound.enable();await activate();keep();clearTimeout(retry);try{peer?.destroy()}catch{}conn=null;state('Conectando sala…');try{peer=new Peer();peer.on('open',()=>{connecting=false;dial()});peer.on('error',e=>{connecting=false;state('Red: '+e.type+' · reintentando');clearTimeout(retry);retry=setTimeout(()=>{if(peer?.open)dial();else try{peer?.reconnect()}catch{}},1800)});peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});}catch{connecting=false;state('No se pudo conectar. Volvé a intentar.');}};
 $('calibrate').onclick=async()=>{if(!permission)await activate();else{calRequested=true;detector.ready=false;} $('motion-status').textContent='Mantené la mano quieta…';};
 $('sensitivity').oninput=()=>{detector.threshold=+$('sensitivity').value;$('threshold').textContent=detector.threshold+' m/s²';};
 $('touch-punch').onclick=()=>{sound.enable();sound.play('punch');flash();send({type:'punch',seq:++sequence,source:'touch'});};
 hold($('touch-guard'),()=>{manualGuard=true;alive();},()=>{manualGuard=false;alive();});
 hold($('touch-dodge-left'),()=>{dodge=-1;alive();},()=>{dodge=0;alive();});
 hold($('touch-dodge-right'),()=>{dodge=1;alive();},()=>{dodge=0;alive();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){manualGuard=false;dodge=0;alive();}else keep();});
 setInterval(()=>{alive();if(permission&&lastEvent&&now()-lastEvent>1500)$('motion-status').textContent='Sin muestras · reabrí o calibrá';},75);
 window.__ringsidePhone={detector};
}
function initHost(){
 const fight=new BoxFight(),sound=audioPlayer(),slots={},pings={},rtts={},code=randomRoom(),keys=new Set();
 let peer=null,paused=false,touchGuard=false,lastFrame=now(),lastRender=0,prevNote='',noteUntil=0,punchAnim={left:-1e6,right:-1e6},recoil=-1e6,red=-1e6,hitFlash=-1e6,frameSrc=0,movePhase=0,renderDodge=0;
 const frames=[0,1,2,3].map(i=>{const img=new Image();img.src='assets/fighter-'+i+'.webp';return img;});
 for(const role of ['left','right']){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('room',code);u.searchParams.set('hand',role);$('link-'+role).href=u.href;try{qr($('qr-'+role),u.href);}catch{}}
 function live(role,t=now()){const s=slots[role];return !!(s?.conn?.open&&s.last&&t-s.last<650);}
 try{
  peer=new Peer(prefix+code);peer.on('open',()=>$('network').textContent='Sala '+code.slice(-6).toUpperCase()+' lista');peer.on('error',e=>$('network').textContent='Red: '+e.type+' · teclado disponible');peer.on('disconnected',()=>{try{peer.reconnect()}catch{}});
  peer.on('connection',c=>{const role=c.metadata?.hand;if(!['left','right'].includes(role)){c.close();return;}
   c.on('open',()=>{if(slots[role]?.conn!==c)try{slots[role]?.conn.close()}catch{}slots[role]={conn:c,last:now(),seq:-1,neutral:false,guard:false,dodge:0,ready:false};});
   c.on('data',d=>{const s=slots[role];if(!s||s.conn!==c||!d||typeof d!=='object')return;
    if(d.type==='hello'){s.last=now();}
    if(d.type==='state'){s.last=now();s.ready=!!d.calibrated;s.neutral=!!d.neutral&&s.ready;s.guard=!!d.guard;s.dodge=clamp(Number(d.dodge)||0,-1,1);s.sensor=d.sensor;s.hz=finite(d.hz)?d.hz:0;}
    if(d.type==='punch'&&Number.isInteger(d.seq)&&d.seq>s.seq){s.seq=d.seq;s.last=now();if(!paused&&['sensor','touch'].includes(d.source)){const accepted=doPunch(role,{source:d.source,peak:d.source==='sensor'&&finite(d.peak)?d.peak:null});if(accepted)try{c.send({type:'feedback'})}catch{}}}
    if(d.type==='pong'&&pings[role]?.id===d.id)rtts[role]=Math.round(now()-pings[role].at);
   });c.on('close',()=>{if(slots[role]?.conn===c)delete slots[role];});
  });
 }catch{$('network').textContent='Mandos no disponibles · teclado disponible';}
 setInterval(()=>{for(const role of ['left','right']){const s=slots[role],el=$('status-'+role),ok=live(role);el.classList.toggle('ok',ok);el.textContent=ok?(s.ready?'Calibrado':'Conectado')+' · '+(rtts[role]??'—')+' ms':s?.conn?.open?'Sin señal':'Sin mando';if(s?.conn?.open){pings[role]={id:Math.random(),at:now()};try{s.conn.send({type:'ping',id:pings[role].id})}catch{}}}},750);
 function input(){const t=now(),l=live('left',t)?slots.left:null,r=live('right',t)?slots.right:null;const auto=$('auto-guard').checked&&l?.neutral&&r?.neutral;const guard=keys.has('Space')||touchGuard||l?.guard||r?.guard||auto;const dodge=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'))||(r?.dodge||l?.dodge||0);return {guard,dodge,auto:!!auto};}
 function say(t,kind='',ms=450){prevNote=t;noteUntil=now()+ms;$('prompt').textContent=t;$('prompt').className='prompt '+kind;}
 function events(){for(const e of fight.drain()){
  sound.play(e.type);
  if(e.type==='bell')say('¡BOX!','good',850);
  if(e.type==='punch')punchAnim[e.hand]=now();
  if(e.type==='hit'){recoil=now();hitFlash=now();say(e.combo>1?e.combo+' GOLPES':'¡CONECTADO!','good',420);}
  if(e.type==='enemyBlock')say('BLOQUEÓ','',380);
  if(e.type==='warn')say(e.hand==='left'?'¡ESQUIVÁ ← O DEFENDÉ!':'¡ESQUIVÁ → O DEFENDÉ!','danger',700);
  if(e.type==='block')say('¡BLOQUEO! · CONTRAATACÁ','good',650);
  if(e.type==='dodge')say('¡ESQUIVA! · CONTRAATACÁ','good',680);
  if(e.type==='hurt'){red=now();say('TE CONECTÓ','danger',550);}
  if(e.type==='end')setTimeout(result,400);
 }}
 function doPunch(role,reading={source:'keyboard'}){if(paused)return false;sound.enable();const ok=fight.punch(role,reading);events();return ok;}
 function start(mode){sound.enable();paused=false;fight.start(mode);$('lobby').classList.add('hidden');$('results').classList.add('hidden');$('resume').classList.add('hidden');punchAnim={left:-1e6,right:-1e6};recoil=red=-1e6;events();}
 function menu(){if(fight.phase==='fight'){paused=!paused;$('resume').classList.toggle('hidden',!paused);$('lobby').classList.toggle('hidden',!paused);if(paused){keys.clear();touchGuard=false;}}else{$('lobby').classList.toggle('hidden');}}
 $('spar').onclick=()=>start('spar');$('drill').onclick=()=>start('drill');$('menu').onclick=menu;$('resume').onclick=menu;$('again').onclick=()=>start(fight.mode);$('back').onclick=()=>{$('results').classList.add('hidden');$('lobby').classList.remove('hidden');};$('full').onclick=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen?.();else document.exitFullscreen?.();};$('sound').onclick=()=>{sound.enable();$('sound').textContent=sound.toggle()?'×':'◖))';};
 window.addEventListener('keydown',e=>{if(['Space','ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;if(e.code==='KeyA')doPunch('left');if(e.code==='KeyD')doPunch('right');if(e.code==='Escape')menu();});window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();touchGuard=false;});
 document.querySelector('[data-action=left]').onclick=()=>doPunch('left',{source:'touch'});document.querySelector('[data-action=right]').onclick=()=>doPunch('right',{source:'touch'});hold(document.querySelector('[data-action=guard]'),()=>touchGuard=true,()=>touchGuard=false);
 function result(){if(fight.phase!=='done')return;const s=fight.stats,st=fight.mode==='drill'?'Entrenamiento completo':fight.winner==='win'?'¡Victoria!':fight.winner==='lose'?'Derrota':'Empate';$('result-title').textContent=st;const pairs=[['Conectados',s.landed+' / '+s.thrown],['Defensas',s.blocked+s.dodged],['Mejor combinación',s.combo],['Pico sensor',s.peak===null?'—':s.peak.toFixed(1)+' m/s²']];$('result-stats').replaceChildren();const grid=document.createElement('div');grid.className='stat-grid';for(const [label,value] of pairs){let el=document.createElement('div'),b=document.createElement('b'),sp=document.createElement('span');b.textContent=value;sp.textContent=label;el.append(b,sp);grid.append(el);}const p=document.createElement('p');p.className='disclosure';p.textContent='Aceleración del dispositivo, no velocidad del puño ni fuerza de impacto. Defensa y daño son reglas del juego.';$('result-stats').append(grid,p);$('results').classList.remove('hidden');}
 function hud(t){
  const s=fight.stats,rem=Math.ceil(fight.remaining),inp=input();$('clock').textContent=Math.floor(rem/60)+':'+String(rem%60).padStart(2,'0');$('me-num').textContent=Math.round(fight.me);$('enemy-num').textContent=fight.mode==='drill'?'—':Math.round(fight.enemy);$('me-bar').style.width=fight.me+'%';$('enemy-bar').style.width=fight.enemy+'%';$('stamina-bar').style.width=fight.stamina+'%';$('landed').textContent=s.landed+' / '+s.thrown;$('defended').textContent=s.blocked+s.dodged;$('peak').textContent=s.peak===null?'—':s.peak.toFixed(1)+' m/s²';$('guard-state').textContent=fight.guard?(inp.auto?'Asistida':'Activa'):'Baja';$('combo').textContent=fight.combo>1?'×'+fight.combo:'';$('mode-label').textContent=fight.mode==='drill'?'PRÁCTICA':'SPARRING';$('enemy-state').textContent=fight.attack?.stage==='windup'?'ATAQUE':fight.time<fight.openUntil?'ABIERTO':'GUARDIA';if(t>noteUntil&&prevNote!==''){prevNote='';$('prompt').textContent='';}
 }
 function draw(t,dt){
  if(!paused)movePhase+=dt;
  const p=movePhase,inp=input(),active=fight.phase==='fight'&&!paused;let attack=fight.attack;
  renderDodge+=( (active?inp.dodge:0)-renderDodge)*(1-Math.exp(-dt*12));
  const ringX=renderDodge*-3, ringY=Math.sin(p*3.3)*.25;
  $('ring').style.transform='translate('+ringX+'%, '+ringY+'%) scale(1.035)';
  let rec=clamp(1-(t-recoil)/310,0,1),wind=attack?.stage==='windup'?clamp(1-(attack.strikeAt-fight.time)/.82,0,1):0;
  let frame=rec>.35?3:attack?.stage==='strike'?(attack.hand==='left'?1:2):0;
  if(frame!==frameSrc&&frames[frame].complete&&frames[frame].naturalWidth){frameSrc=frame;$('fighter').src=frames[frame].src;}
  const sway=Math.sin(p*2.6)*1.2+renderDodge*-10;
  const scale=1+Math.sin(p*2)*.013+wind*.038+(attack?.stage==='strike'?.15:0)-rec*.045;
  $('fighter-wrap').style.transform='translate('+sway+'%, '+(Math.cos(p*4)*.45+rec*-1.5)+'%) scale('+scale+') rotate('+(rec*4+wind*(attack?.hand==='left'?-2:2))+'deg)';
  for(const role of ['left','right']){const age=t-punchAnim[role],phase=clamp(age/290,0,1),ext=age<0||age>=290?0:Math.sin(phase*Math.PI),sign=role==='left'?1:-1,guard=fight.guard?1:0;
   const x=sign*(ext*63+guard*12)+Math.sin(p*3+(sign>0?0:1))*1.4+renderDodge*5,y=-ext*56-guard*17+Math.cos(p*4)*1.2;
   $('glove-'+role).style.transform='translate('+x+'%, '+y+'%) scale('+(1-ext*.36+guard*.05)+') rotate('+(sign*(ext*-9+guard*5))+'deg)';
  }
  const hit=clamp(1-(t-red)/380,0,1);$('impact').style.opacity=hit*.65;
 }
 function loop(t){const dt=clamp((t-lastFrame)/1000,0,.12);lastFrame=t;if(!paused){fight.step(dt,input());events();}draw(t,dt);if(t-lastRender>60){hud(t);lastRender=t;}requestAnimationFrame(loop);}
 requestAnimationFrame(loop);window.__ringside={fight,state:()=>({phase:fight.phase,stats:{...fight.stats},slots:Object.keys(slots),paused}),start,punch:doPunch};
}
})();
