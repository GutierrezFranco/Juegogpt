(function(root){'use strict';
const K='pulso-flight-records-v08';
function records(){try{return JSON.parse(localStorage.getItem(K)||'{}');}catch{return {};}}
function save(m){if(!m||m.status!=='complete')return;const r=records(),old=r[m.kind];if(!old||m.time<old.time){r[m.kind]={time:m.time,score:m.score};try{localStorage.setItem(K,JSON.stringify(r));}catch{}}}
function create(){let last='',enabled=true,wasPaused=true;function speak(str){if(!enabled||!root.speechSynthesis||!root.SpeechSynthesisUtterance)return;try{root.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(str);u.lang='es-AR';u.rate=.92;u.pitch=.83;u.volume=.7;root.speechSynthesis.speak(u);}catch{}}
 function update(m,s,paused){if(paused){if(!wasPaused)root.speechSynthesis?.cancel();wasPaused=true;return;}wasPaused=false;if(!m)return;const key=m.kind+':'+m.index+':'+m.status;if(key===last)return;last=key;const text=m.status==='complete'?'Base Pulso. Misión cumplida. Buen vuelo.':m.status==='failed'?'Vuelo terminado.':m.stages[m.index]?.name;if(text)speak(text);save(m);}
 function reset(){last='';root.speechSynthesis?.cancel();}
 return {update,reset,enabled(v){enabled=!!v;if(!enabled)root.speechSynthesis?.cancel();}};
}
root.FlightExperience={create,records};
})(window);