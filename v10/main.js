(function(){
'use strict';
const $=id=>document.getElementById(id),P=window.FlightPhysics;
function fatal(error){const e=$('fatal');e.classList.remove('hide');e.textContent='No se pudo iniciar Pulso Flight: '+(error?.message||error)+'. Recargá la página.';}
window.addEventListener('error',e=>{if(e.error)fatal(e.error)});
function engineSound(){
  let ctx,master,output,turbine,fan,rumble,wind,compressor,afterburner,roll,warning,sideWind,sideWind2,oldGear=1,oldGround=true;
  function bus(source,type,f,q=0.7,pan=0){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    filter.type=type;filter.frequency.value=f;filter.Q.value=q;gain.gain.value=0;source.connect(filter).connect(gain);let stereo=null;if(ctx.createStereoPanner){stereo=ctx.createStereoPanner();stereo.pan.value=pan;gain.connect(stereo).connect(output);}else gain.connect(output);return {filter,gain,stereo};
  }
  function start(){try{if(!ctx){
      ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=0;
      output=ctx.createBiquadFilter();output.type='lowpass';output.frequency.value=3000;output.Q.value=.1;
      compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-17;compressor.ratio.value=3;output.connect(master).connect(compressor).connect(ctx.destination);
      // Continuous synthesized noise with broadband and brown components; layered fan, jet exhaust, wind and wheels.
      const length=ctx.sampleRate*5,b=ctx.createBuffer(1,length,ctx.sampleRate),d=b.getChannelData(0),lo=ctx.createBuffer(1,length,ctx.sampleRate),l=lo.getChannelData(0);
      let seed=663,integ=0;for(let i=0;i<length;i++){seed=(seed*1664525+1013904223)>>>0;const white=(seed/4294967296)*2-1;integ=(integ+.032*white)/1.032;d[i]=white*.6+integ*1.4;l[i]=integ*5;}
      function loop(buffer,offset=0){const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.start(0,offset);return source;}
      const noise=loop(b),lowNoise=loop(lo);
      rumble=bus(lowNoise,'lowpass',150);wind=bus(noise,'bandpass',1100,.48);afterburner=bus(noise,'lowpass',420,.55);roll=bus(lowNoise,'bandpass',76,.65);sideWind=bus(loop(b,1.7),'highpass',970,.45,-.75);sideWind2=bus(loop(b,3.2),'highpass',970,.45,.75);
      const os=ctx.createOscillator();os.type='triangle';os.frequency.value=90;os.start();turbine=bus(os,'lowpass',520,.75);turbine.os=os;
      const high=ctx.createOscillator();high.type='sine';high.frequency.value=280;high.start();fan=bus(high,'bandpass',730,1.15);fan.os=high;
      const tone=ctx.createOscillator();tone.type='sine';tone.frequency.value=710;tone.start();warning=bus(tone,'lowpass',900);
    }ctx.resume();}catch{}}
  function transient(freq,level,seconds){if(!ctx||!master)return;try{const t=ctx.currentTime,osc=ctx.createOscillator(),g=ctx.createGain();osc.type='triangle';osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(freq*.38,t+seconds);g.gain.setValueAtTime(level,t);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);osc.connect(g).connect(output);osc.start(t);osc.stop(t+seconds+.02);}catch{}}
  function update(s,paused,exterior,headYaw=0,hasSamples=false){
    if(!ctx||!warning)return;const t=ctx.currentTime,p=s.throttle,ab=Math.max(0,(p-.82)/.18),speed=Math.max(0,s.v),density=Math.exp(-Math.max(0,s.y)/10000);
    const at=(a,v,tau=.12)=>a.setTargetAtTime(v,t,tau);
    at(master.gain,paused?0:.9,.10);at(output.frequency,exterior?7200:2350+speed*3,.20);
    at(turbine.os.frequency,67+p*167,.16);at(turbine.filter.frequency,250+p*820,.15);at(turbine.gain.gain,(.012+p*.028)*(hasSamples?.15:1));
    at(fan.os.frequency,280+p*830,.15);at(fan.filter.frequency,500+p*730,.16);at(fan.gain.gain,(.003+p*.016)*(hasSamples?.18:1));
    at(rumble.filter.frequency,75+p*170,.18);at(rumble.gain.gain,(.021+p*.15+ab*.07)*(hasSamples?.24:1),.18);
    at(wind.filter.frequency,520+speed*5.5,.20);at(wind.gain.gain,Math.min(.18,speed*speed*.00000165)*density*(exterior?1.1:.75),.20);
    const airNoise=Math.min(1,Math.pow(speed/278,1.55))*density,headPan=Math.sin(headYaw)*.34;
    at(sideWind.gain.gain,airNoise*(exterior?.078:.047)*(1+headPan),.18);at(sideWind2.gain.gain,airNoise*(exterior?.078:.047)*(1-headPan),.18);
    at(sideWind.filter.frequency,650+speed*4,.18);at(sideWind2.filter.frequency,720+speed*3.8,.18);
    if(rumble.stereo)at(rumble.stereo.pan,-headPan,.15);
    at(afterburner.filter.frequency,230+ab*480,.10);at(afterburner.gain.gain,ab*.19*(hasSamples?.14:1),.17);
    at(roll.filter.frequency,44+Math.min(speed,110)*.80,.20);at(roll.gain.gain,s.ground?Math.min(.13,speed*.00165):0,.15);
    at(warning.gain.gain,!paused&&s.stall&&Math.sin(s.elapsed*12)>0?.025:0,.06);
    if(!paused&&Math.abs(s.gearPos-oldGear)>.006&&((oldGear>.999)||(oldGear<.001)))transient(170,.035,.25);
    if(!paused&&s.ground&&!oldGround)transient(92,.085,.40);oldGear=s.gearPos;oldGround=s.ground;
  }
  return {start,update};
}
async function host(){
  const sim=FlightScene.create($('world')),audio=engineSound(),sampled=FlightSampleAudio.create(),experience=FlightExperience.create();await sim.ready;document.getElementById('geo-loading').classList.add('hide');
  let s=P.initial(),paused=true,started=false,keys={},power=0,acc=0,last=performance.now(),frame=0,fpst=last,feedbackLast=0,lastMode='runway',navLast=0;
  const menu=$('menu'),pitchFilter=FlightControls.createAxisFilter(),rollFilter=FlightControls.createAxisFilter();
  let mission=null;let head=null,headPose={yaw:0,pitch:0,valid:false},stability=false,rawPitch=0,rawRoll=0,filteredPitch=0,filteredRoll=0,peakFrame=0,frameMs=0;
  const previous={q:s.q.clone(),x:s.x,y:s.y,z:s.z},renderQ=s.q.clone();
  function capture(){previous.q.copy(s.q);previous.x=s.x;previous.y=s.y;previous.z=s.z;}
  function setTest(on){stability=on;$('diagnostics').classList.toggle('hide',!on&&!$('diag').checked);}

  function setPaused(p,reason=''){paused=p;if(!p)$('head-panel').classList.add('hide');menu.classList.toggle('hide',!p);$('resume').classList.toggle('hide',!started);keys={};$('msg').textContent=reason;if(!p){audio.start();sampled.start();}}
  function action(k){
    if(k==='gear'&&!stability)P.requestGear(s);if(k==='brake'&&!stability)s.brake=!s.brake;if(k==='pause')setPaused(!paused);
    if(k==='reset')reset(stability?'stability':lastMode);if(k==='approach')reset('approach');if(k==='view')sim.toggleView();if(k==='lookcenter'){sim.centerView();head?.calibrate();}if(k==='lookleft')sim.lookBy(.68,0);if(k==='lookright')sim.lookBy(-.68,0);
  }
  const link=FlightControls.hostLink(action);
  function reset(mode='runway'){if(mode===false)mode='runway';if(mode===true)mode='air';lastMode=mode;experience.reset();setTest(mode==='stability');mission=FlightMission.create(mode,FlightGeo);s=P.initial(stability?'air':mission?FlightMission.catalog[mode].start:mode);FlightMission.setup(mission,s,P);capture();pitchFilter.reset();rollFilter.reset();s.assist=$('assist').checked;power=s.throttle;if(!stability)link.preset(power);acc=0;started=true;sim.centerView();setPaused(false);}
  $('toggle').onclick=()=>setPaused(!paused);$('start').onclick=()=>reset('runway');$('air').onclick=()=>reset('air');$('low').onclick=()=>reset('low');$('speedhigh').onclick=()=>reset('speedhigh');$('acro').onclick=()=>reset('acro');$('scenic').onclick=()=>reset('scenic');$('approach').onclick=()=>reset('approach');$('resume').onclick=()=>setPaused(false);$('stability').onclick=()=>reset('stability');$('diag').onchange=()=>setTest(stability);$('view').onclick=()=>action('view');
  for(const id of Object.keys(FlightMission.catalog))$('mission-'+id).onclick=()=>{reset(id);$('mission-'+id).blur();};
function showMission(){$('mission-panel').classList.toggle('hide',!mission||paused);if(!mission){$('challenge-board').classList.add('hide');return;}const g=FlightMission.guidance(mission,s);const special=!!mission.deadline;$('challenge-board').classList.toggle('hide',!special||paused);if(special){const left=Math.max(0,Math.ceil(mission.deadline-mission.time));$('challenge-timer').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');const r=FlightMission.rival(mission);$('challenge-extra').textContent=mission.kind==='race'?'RIVAL '+r.index+'/8 · VOS '+mission.index+'/8':mission.kind==='formation'?'FORMACIÓN '+Math.floor(mission.hold)+' / '+(g?.hold||0)+' s':g?.type==='roll'?'GIRO '+Math.round(Math.abs(mission.roll)*180/Math.PI)+'°':g?.type==='level'?'ESTABLE '+Math.floor(mission.hold)+' / 5 s':'ALTITUD '+Math.round(s.y)+' m';$('challenge-meter').style.width=(100*mission.index/mission.stages.length)+'%';$('challenge-result').textContent=mission.status==='complete'?(mission.kind==='race'&&mission.rivalTime===null?'¡GANASTE LA CARRERA!':'¡DESAFÍO SUPERADO!'):mission.status==='failed'?mission.reason:'';}$('mission-title').textContent=mission.name;$('mission-progress').textContent=mission.index+'/'+mission.stages.length+' · '+mission.score+' pts · '+Math.floor(mission.time)+' s'+(FlightExperience.records()[mission.kind]?' · récord '+Math.round(FlightExperience.records()[mission.kind].time)+' s':'');$('mission-objective').textContent=mission.status==='complete'?'¡MISIÓN COMPLETADA! R para repetir':mission.status==='failed'?'Vuelo terminado. R para reintentar':g.name;$('mission-direction').textContent=(g?.type==='gate'||g?.type==='formation')?Math.round(g.distance/100)/10+' km · rumbo '+Math.round(g.bearing)+'° · '+(g.turn>0?'derecha ':'izquierda ')+Math.round(Math.abs(g.turn))+'° · '+(g.dy>0?'subir ':'bajar ')+Math.round(Math.abs(g.dy))+' m':'';}
$('real-cockpit').onchange=()=>sim.setCockpit($('real-cockpit').checked);$('lighting').onchange=()=>sim.setLight($('lighting').value);$('radio').onchange=()=>experience.enabled($('radio').checked);$('sample-volume').oninput=()=>sampled.volume(+$('sample-volume').value/100);
$('shownav').onchange=()=>$('navpanel').classList.toggle('hide',!$('shownav').checked);
  let drag=null;const viewport=$('world');viewport.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];viewport.setPointerCapture(e.pointerId);});viewport.addEventListener('pointermove',e=>{if(!drag)return;sim.lookBy((e.clientX-drag[0])*.005,(e.clientY-drag[1])*.005);drag=[e.clientX,e.clientY];});for(const event of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(event,()=>drag=null);
  $('keyboard').onclick=()=>{link.release();$('network').textContent='Modo teclado · podés reconectar con los QR';};
  $('fullscreen').onclick=()=>{try{if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});else document.documentElement.webkitRequestFullscreen?.();}catch{}};
  $('quality').onchange=()=>sim.quality($('quality').value==='auto'?'auto':+$('quality').value);$('terrain-compat').onchange=()=>sim.compatibility($('terrain-compat').checked);$('weather').onchange=()=>sim.weather($('weather').value);function updateFov(){
    const tv=$('fov').value==='tv';$('fov-tv').classList.toggle('hide',!tv);
    if(!tv){sim.fov(+$('fov').value);return;}
    const width=P.clamp(+$('tv-width').value||122,30,250),dist=P.clamp(+$('tv-distance').value||160,35,500);
    const aspect=innerWidth/Math.max(1,innerHeight),angle=2*Math.atan(width/(2*dist*aspect))*180/Math.PI,used=P.clamp(angle,12,85);
    sim.fov(used);$('tv-fov').textContent='Campo vertical '+used.toFixed(0)+'° · horizontal '+(2*Math.atan(Math.tan(used*Math.PI/360)*aspect)*180/Math.PI).toFixed(0)+'°';
  }
  $('fov').onchange=updateFov;$('tv-width').onchange=updateFov;$('tv-distance').onchange=updateFov;
  window.addEventListener('resize',()=>{if($('fov').value==='tv')updateFov();});
  if(window.FlightHead){
    const panel=$('head-panel'),toggle=$('head-toggle'),status=$('head-state');
    head=window.FlightHead.create($('head-video'),({state,message,active})=>{
      status.textContent=message;status.dataset.state=state;toggle.setAttribute('aria-pressed',String(active));toggle.textContent=state==='tracking'?'Webcam ✓':state==='lost'?'Webcam · sin rostro':state==='loading'?'Webcam…':'Webcam';
      $('head-start').disabled=active;$('head-stop').disabled=!active;$('head-center').disabled=!active;
      if(state==='tracking'||state==='calibrate')head.devices().then(list=>{const select=$('head-device'),selected=select.value;select.replaceChildren(new Option('Predeterminada',''));list.forEach((d,i)=>select.add(new Option(d.label||'Cámara '+(i+1),d.deviceId)));select.value=selected;});
    });
    toggle.onclick=()=>{panel.classList.toggle('hide');toggle.blur();};$('head-close').onclick=()=>{panel.classList.add('hide');$('head-close').blur();};
    $('head-start').onclick=()=>head.start($('head-device').value);$('head-stop').onclick=()=>{head.stop();sim.centerView();};$('head-center').onclick=()=>{sim.centerView();head.calibrate();};
    $('head-device').onchange=()=>{if(head.active())head.start($('head-device').value);};
    $('head-gain').onchange=()=>head.setGain($('head-gain').value);$('head-invert').onchange=()=>head.setInverted($('head-invert').checked);
    window.addEventListener('pagehide',()=>head.stop());
  }
  window.addEventListener('keydown',e=>{if(e.target?.matches('select,input,button')&&e.key!=='Escape')return;const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();keys[k]=true;if(e.repeat)return;if(k==='escape')setPaused(!paused);if(k==='g')action('gear');if(k==='b')action('brake');if(k==='r')reset(lastMode);if(k==='c')action('view');if(k==='0')action('lookcenter');});
  window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);window.addEventListener('blur',()=>keys={});
  // Remove focus on flight start so keyboard controls work immediately after clicking a button.
  for(const id of ['start','air','low','speedhigh','acro','scenic','approach','stability','resume','toggle','view'])$(id).addEventListener('click',()=>$(id).blur());
  function loop(now){
    requestAnimationFrame(loop);
    frameMs=Math.max(0,now-last);peakFrame=Math.max(peakFrame,frameMs);const dt=Math.min(.25,frameMs/1000);last=now;
    if(!paused){
      if(!stability&&link.lost()){setPaused(true,'Señal perdida · reconectá o elegí modo teclado.');}
      else {
        power=P.clamp(power+((keys.w?1:0)-(keys.s?1:0))*dt*.42,0,1);
        const stick=link.valid('stick',now)?link.slots.stick:null,gas=link.valid('throttle',now)?link.slots.throttle:null;if(gas&&!stability)power=gas.power;
        rawPitch=stick?stick.pitch:(keys.arrowdown?1:0)-(keys.arrowup?1:0);rawRoll=stick?stick.roll:(keys.arrowright?1:0)-(keys.arrowleft?1:0);
        // Filter phones without introducing keyboard lag. Test mode ignores both remote inputs.
        filteredPitch=stability?0:stick?pitchFilter.update(rawPitch,dt):rawPitch;filteredRoll=stability?0:stick?rollFilter.update(rawRoll,dt):rawRoll;
        const ctl={power:stability?.76:power,pitch:filteredPitch,roll:filteredRoll,rudder:stability?0:gas?gas.rudder:(keys.e?1:0)-(keys.q?1:0),wheel:!stability&&(gas?gas.wheel:!!keys[' '])};
        s.assist=stability||$('assist').checked;acc+=dt;while(acc>=1/120){capture();P.step(s,ctl,1/120);FlightMission.update(mission,s,1/120);acc-=1/120;}
        $('msg').textContent=s.crash?('VUELO TERMINADO · '+s.crashReason+' · R o Reiniciar en el mando'):s.gearNoticeTime>0?s.gearNotice:s.ground&&s.v>55?'Levantá suavemente la nariz':s.stall?'PÉRDIDA DE SUSTENTACIÓN':s.overspeed?'VELOCIDAD ALTA':'';
      }
    }
    headPose=head?.get(now)||{yaw:0,pitch:0,valid:false};sim.headLook?.(headPose);sim.adapt?.(frameMs,now,!paused&&!stability);
    const tip=$('flight-tip'),compare=lastMode==='low'||lastMode==='speedhigh';tip.classList.toggle('hide',!compare||paused||s.elapsed>16);if(compare)tip.textContent=(lastMode==='low'?'RASANTE':'ALTURA')+' · '+Math.round(s.agl)+' m sobre el suelo · '+Math.round(s.v*3.6)+' km/h reales';
    sim.lookBy(((keys.j?1:0)-(keys.l?1:0))*dt*1.5,((keys.i?1:0)-(keys.k?1:0))*dt*1.2);
    if(now-navLast>120){showMission();const terrain=sim.getTerrainState?.();if(terrain){$('terrain-status').classList.toggle('hide',!terrain.compatible);$('terrain-compat').checked=terrain.compatible;$('terrain-compat').disabled=terrain.automatic;}
      if(stability||$('diag').checked){const deg=180/Math.PI,pct=x=>Math.round(x*100)+'%',num=(x,d=1)=>Number(x).toFixed(d);
        $('diag-mode').textContent=stability?'PRUEBA · MANDOS IGNORADOS':'DIAGNÓSTICO · MANDOS ACTIVOS';
        $('diag-input').textContent='Cabeceo '+pct(rawPitch)+' → '+pct(filteredPitch)+' · Alabeo '+pct(rawRoll)+' → '+pct(filteredRoll);
        $('diag-motion').textContent='Nariz '+num(s.pitch*deg)+'° · tasa '+num(s.omega.x*deg)+'°/s · V/S '+num(s.vs)+' m/s';
        $('diag-frame').textContent='Frame '+num(frameMs,0)+' ms · pico '+num(peakFrame,0)+' ms · vibración '+($('shake').checked&&!stability&&s.stall?'activa':'no');
      }
      const n=FlightNav.info(s);FlightNav.draw($('navmap').getContext('2d'),{...s,mission});$('navdist').textContent=n.distance.toFixed(1)+' km';$('navbearing').textContent=n.bearingText+' '+n.turnText;$('navagl').textContent='AGL '+Math.round(s.agl)+' m';$('navspeed').textContent='TAS '+Math.round(s.v*3.6)+' km/h';$('navmach').textContent='M '+s.mach.toFixed(2);navLast=now;}
    // Interpolate adjacent simulation poses, keeping 120 Hz physics independent of screen rate.
    const t=paused?1:P.clamp(acc*120,0,1);
    const visual={...s,mission,x:previous.x+(s.x-previous.x)*t,y:previous.y+(s.y-previous.y)*t,z:previous.z+(s.z-previous.z)*t,q:renderQ.copy(previous.q).slerp(s.q,t)};
    sim.render(visual,now,$('shake').checked&&!paused&&!stability);audio.update(s,paused||s.crash,sim.getView?.()==='chase',headPose.yaw,sampled.available());sampled.update(s,paused||s.crash,sim.getView?.()==='chase');experience.update(mission,s,paused);
    if(now-feedbackLast>250){link.feedback(s,paused);feedbackLast=now;}
    frame++;if(now-fpst>=1000){$('fps').textContent=Math.round(frame*1000/(now-fpst))+' FPS'+(sim.renderScale?' · '+Math.round(sim.renderScale()*100)+'%':'');frame=0;fpst=now;peakFrame=0;}
  }
  window.__flight={getState:()=>({...s,mission}),reset,setPaused,link,scene:sim,head};
  requestAnimationFrame(loop);
}
try{if(!window.THREE||!window.Peer||!window.qrcode)throw Error('No se cargaron las librerías');const params=new URLSearchParams(location.search),role=params.get('role'),code=params.get('c');if(['stick','throttle'].includes(role)&&code)FlightControls.phone(role,code);else {const progress=document.getElementById('geo-loading');FlightGeo.load((n,total)=>{progress.textContent='Descargando relieve real de Córdoba: '+n+' / '+total;}).then(()=>{return host();}).catch(e=>{progress.innerHTML='No se pudo descargar el terreno real. <button onclick="location.reload()">Reintentar</button> <a href="../">Volver a 0.5</a>';console.error(e);});}}catch(e){fatal(e);}
})();
