/* Sample-based audio: original FlightGear GPL sounds, local, mixed with air/ground synthesis. */
(function(root){
'use strict';
function create(){
 let ctx,master,ready=false,loading=false,lastGear=1,muted=false,volume=.8,started=false;
 const sounds={},dir='../v08/assets/flightgear/Sounds/';
 const entries={idle:'GEED/interior_ground_stereo.wav',engine:'engine-int.wav',ab:'GEED/afterburner_interior.wav',breath:'breathing.wav',gear:'gear-lock-internal.wav'};
 async function prepare(){if(loading)return;loading=true;const status=document.getElementById('audio-status');
  await Promise.all(Object.entries(entries).map(async([k,p])=>{try{const r=await fetch(dir+p);if(!r.ok)throw Error(r.status);const buffer=await ctx.decodeAudioData(await r.arrayBuffer());const gain=ctx.createGain();gain.gain.value=0;gain.connect(master);sounds[k]={buffer,gain};if(k!=='gear'){const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(gain);source.start();sounds[k].source=source;}}catch(e){console.warn('Sample fallback:',k,e);}}));
  ready=!!(sounds.idle&&sounds.engine&&sounds.ab);if(status)status.textContent=ready?'Audio de cabina: muestras cargadas':'Audio: síntesis + muestras disponibles';}
 function start(){try{if(!ctx){ctx=new (root.AudioContext||root.webkitAudioContext)();master=ctx.createGain();master.gain.value=0;const comp=ctx.createDynamicsCompressor();master.connect(comp).connect(ctx.destination);prepare();}ctx.resume();started=true;}catch(e){console.warn(e);}}
 function play(k,gain=.35){if(!ctx||!sounds[k])return;const source=ctx.createBufferSource(),g=ctx.createGain();source.buffer=sounds[k].buffer;g.gain.value=gain;source.connect(g).connect(master);source.start();}
 function update(s,paused,exterior){if(!started||!ctx)return;const t=ctx.currentTime,set=(a,v,dt=.20)=>a.setTargetAtTime(v,t,dt);
  set(master.gain,paused||muted?0:volume*(exterior?.65:1),.12);
  const p=s.throttle,ab=Math.max(0,(p-.82)/.18),mil=Math.min(1,p/.82);
  const mix={idle:.38*(1-mil),engine:.12+.42*mil,ab:.52*ab,breath:exterior?0:.055+.06*Math.max(0,Math.min(1,(s.load-2)/5))};
  for(const [k,v] of Object.entries(mix)){const a=sounds[k];if(a){set(a.gain.gain,v);if(k!=='breath')set(a.source.playbackRate,k==='idle'?.85+mil*.26:k==='engine'?.75+mil*.43:.94+ab*.1);}}
  if(!paused&&((lastGear<.99&&s.gearPos>=.99)||(lastGear>.01&&s.gearPos<=.01)))play('gear',.32);lastGear=s.gearPos;
 }
 return {start,update,available:()=>ready,volume(v){volume=Math.max(0,Math.min(1,v));},mute(v){muted=!!v;}};
}
root.FlightSampleAudio={create};
})(window);
