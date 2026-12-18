(function(){
'use strict';
const $=id=>document.getElementById(id),P=window.FlightPhysics;
function fatal(error){const e=$('fatal');e.classList.remove('hide');e.textContent='No se pudo iniciar Pulso Flight: '+(error?.message||error)+'. Recargá la página.';}
window.addEventListener('error',e=>{if(e.error)fatal(e.error)});
function engineSound(){
  let ctx,master,turbine,low,noiseGain,rumbleGain,windFilter,engineFilter;
  function start(){try{if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=0;const compressor=ctx.createDynamicsCompressor();master.connect(compressor).connect(ctx.destination);
    turbine=ctx.createOscillator();turbine.type='triangle';engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=550;const whistle=ctx.createGain();whistle.gain.value=.025;turbine.connect(engineFilter).connect(whistle).connect(master);turbine.start();
    low=ctx.createOscillator();low.type='sawtooth';const lowF=ctx.createBiquadFilter();lowF.type='lowpass';lowF.frequency.value=130;rumbleGain=ctx.createGain();rumbleGain.gain.value=.015;low.connect(lowF).connect(rumbleGain).connect(master);low.start();
    const b=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),d=b.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){last=(last+.022*(Math.random()*2-1))/1.022;d[i]=last*5;}const src=ctx.createBufferSource();src.buffer=b;src.loop=true;windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';noiseGain=ctx.createGain();src.connect(windFilter).connect(noiseGain).connect(master);src.start();}
    ctx.resume();}catch{}}
  function update(s,paused){if(!ctx)return;const t=ctx.currentTime,ab=Math.max(0,(s.throttle-.82)/.18);master.gain.setTargetAtTime(paused?0:.9,t,.10);turbine.frequency.setTargetAtTime(72+s.throttle*210,t,.12);engineFilter.frequency.setTargetAtTime(180+s.throttle*1100,t,.15);low.frequency.setTargetAtTime(38+s.throttle*32,t,.12);rumbleGain.gain.setTargetAtTime(.012+s.throttle*.034+ab*.035,t,.13);noiseGain.gain.setTargetAtTime(.018+s.v*.00030+ab*.055,t,.20);windFilter.frequency.setTargetAtTime(350+s.v*5,t,.2);}
  return {start,update};
}
function host(){
  const sim=FlightScene.create($('world')),audio=engineSound();
  let s=P.initial(),paused=true,started=false,keys={},power=0,acc=0,last=performance.now(),frame=0,fpst=last,feedbackLast=0;
  const menu=$('menu');
  function setPaused(p,reason=''){paused=p;menu.classList.toggle('hide',!p);$('resume').classList.toggle('hide',!started);keys={};$('msg').textContent=reason;if(!p)audio.start();}
  function action(k){if(k==='gear')s.gear=!s.gear;if(k==='brake')s.brake=!s.brake;if(k==='pause')setPaused(!paused);}
  const link=FlightControls.hostLink(action);
  function reset(air=false){s=P.initial(air);power=air?.62:0;acc=0;started=true;setPaused(false);}
  $('toggle').onclick=()=>setPaused(!paused);$('start').onclick=()=>reset();$('air').onclick=()=>reset(true);$('resume').onclick=()=>setPaused(false);
  $('keyboard').onclick=()=>{link.release();$('network').textContent='Modo teclado · podés reconectar con los QR';};
  $('fullscreen').onclick=()=>{try{if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});else document.documentElement.webkitRequestFullscreen?.();}catch{}};
  $('quality').onchange=()=>sim.quality(+$('quality').value);
  window.addEventListener('keydown',e=>{if(e.target?.matches('select,input,button')&&e.key!=='Escape')return;const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();keys[k]=true;if(e.repeat)return;if(k==='escape')setPaused(!paused);if(k==='g')action('gear');if(k==='b')action('brake');if(k==='r')reset();});
  window.addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);window.addEventListener('blur',()=>keys={});
  // Remove focus on flight start so keyboard controls work immediately after clicking a button.
  for(const id of ['start','air','resume','toggle'])$(id).addEventListener('click',()=>$(id).blur());
  function loop(now){
    requestAnimationFrame(loop);
    const dt=Math.min(.10,Math.max(0,(now-last)/1000));last=now;
    if(!paused){
      if(link.lost()){setPaused(true,'Señal perdida · reconectá o elegí modo teclado.');}
      else {
        power=P.clamp(power+((keys.w?1:0)-(keys.s?1:0))*dt*.42,0,1);
        const stick=link.valid('stick',now)?link.slots.stick:null,gas=link.valid('throttle',now)?link.slots.throttle:null;if(gas)power=gas.power;
        const ctl={power,pitch:stick?stick.pitch:(keys.arrowdown?1:0)-(keys.arrowup?1:0),roll:stick?stick.roll:(keys.arrowright?1:0)-(keys.arrowleft?1:0),rudder:gas?gas.rudder:(keys.e?1:0)-(keys.q?1:0),wheel:gas?gas.wheel:!!keys[' ']};
        acc+=dt;while(acc>=1/120){P.step(s,ctl,1/120);acc-=1/120;}
        $('msg').textContent=s.crash?'Vuelo terminado · R para reiniciar':s.ground&&s.v>55?'Levantá suavemente la nariz':s.stall?'PÉRDIDA DE SUSTENTACIÓN':'';
      }
    }
    sim.render(s,now,$('shake').checked&&!paused);audio.update(s,paused||s.crash);
    if(now-feedbackLast>250){link.feedback(s,paused);feedbackLast=now;}
    frame++;if(now-fpst>=1000){$('fps').textContent=Math.round(frame*1000/(now-fpst))+' FPS';frame=0;fpst=now;}
  }
  window.__flight={getState:()=>({...s}),reset,setPaused,link,scene:sim};
  requestAnimationFrame(loop);
}
try{if(!window.THREE||!window.Peer||!window.qrcode)throw Error('No se cargaron las librerías');const params=new URLSearchParams(location.search),role=params.get('role'),code=params.get('c');if(['stick','throttle'].includes(role)&&code)FlightControls.phone(role,code);else host();}catch(e){fatal(e);}
})();
