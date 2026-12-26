/* Original, deliberately simplified game mechanics; no claims of physical biomechanics. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class Fight {
 constructor(seed=Math.random){this.random=seed;this.reset();}
 reset(mode='spar'){this.mode=mode;this.phase='ready';this.time=0;this.remaining=90;this.me=100;this.enemy=100;this.stamina=100;this.combo=0;this.attack=null;this.openUntil=0;this.nextAttack=1.7;this.lastPunch=-3;this.lastHit=-3;this.lastHand='';this.stats={thrown:0,landed:0,blocked:0,dodged:0,received:0,combo:0,peak:null,sensorHits:0,openings:0};this.events=[];this.winner=null;this.guard=false;this.dodge=0;this.note='';}
 start(mode='spar'){this.reset(mode);this.phase='fight';this.emit('bell');}
 emit(type,extra={}){this.events.push({type,...extra});}
 drain(){return this.events.splice(0);}
 finish(winner){if(this.phase!=='fight')return;this.phase='done';this.winner=winner;this.emit('end',{winner});}
 punch(hand,reading={}){
  if(this.phase!=='fight'||!['left','right'].includes(hand)||this.time-this.lastPunch<.21||this.stamina<8)return false;
  const t=this.time;this.lastPunch=t;this.stamina=Math.max(0,this.stamina-9);this.stats.thrown++;
  const acceleration=Number.isFinite(reading.peak)?clamp(reading.peak,0,150):null;
  if(acceleration!==null&&reading.source==='sensor'){this.stats.peak=Math.max(this.stats.peak??0,acceleration);this.stats.sensorHits++;}
  const opening=this.mode==='drill'||t<this.openUntil||(this.attack&&this.attack.stage==='windup'&&this.attack.hand!==hand&&this.attack.strikeAt-t>.12);
  let hit=opening||this.random()<.18;
  if(this.mode==='spar'&&this.attack?.stage==='strike'&&!opening)hit=false;
  this.emit('punch',{hand,hit,peak:acceleration});
  if(hit){
   const alternate=this.lastHand&&hand!==this.lastHand&&t-this.lastHit<.95;
   this.combo=alternate?this.combo+1:1;this.stats.combo=Math.max(this.stats.combo,this.combo);
   this.lastHand=hand;this.lastHit=t;this.stats.landed++;if(opening)this.stats.openings++;
   // Game damage, not calculated force.
   const damage=(hand==='left'?7:9)+(opening?4:0)+Math.min(4,(this.combo-1)*2);
   if(this.mode==='spar')this.enemy=Math.max(0,this.enemy-damage);
   this.openUntil=t+.47;this.emit('hit',{hand,damage,combo:this.combo});
   if(this.attack?.stage==='windup'){this.attack=null;this.nextAttack=t+1.2+this.random()*.7;this.emit('interrupt');}
   if(this.enemy<=0)this.finish('win');
  }else{this.combo=0;this.emit('enemyBlock',{hand});}
  return true;
 }
 step(dt,input={}){
  if(this.phase!=='fight')return;
  dt=clamp(dt,0,.12);this.time+=dt;this.remaining=Math.max(0,90-this.time);
  this.guard=!!input.guard&&this.time-this.lastPunch>.28&&this.stamina>4;
  this.dodge=clamp(input.dodge||0,-1,1);
  this.stamina=clamp(this.stamina+dt*(this.guard?8:17),0,100);
  if(this.time-this.lastHit>1.1)this.combo=0;
  if(this.mode==='spar'){
   if(!this.attack&&this.time>=this.nextAttack){
    const hand=this.random()<.5?'left':'right';this.attack={hand,stage:'windup',strikeAt:this.time+.62+this.random()*.20,endAt:0};this.emit('warn',{hand});
   }
   if(this.attack?.stage==='windup'&&this.time>=this.attack.strikeAt){
    const a=this.attack;a.stage='strike';a.endAt=this.time+.38;
    const dodgeCorrect=(a.hand==='left'&&this.dodge<-.5)||(a.hand==='right'&&this.dodge>.5);
    if(dodgeCorrect){this.stats.dodged++;this.openUntil=this.time+1.12;this.emit('dodge');}
    else if(this.guard){this.stats.blocked++;this.stamina=Math.max(0,this.stamina-12);this.openUntil=this.time+.84;this.emit('block');}
    else {this.stats.received++;this.me=Math.max(0,this.me-12);this.combo=0;this.emit('hurt');if(this.me<=0){this.finish('lose');return;}}
   }
   if(this.attack?.stage==='strike'&&this.time>=this.attack.endAt){this.attack=null;this.openUntil=Math.max(this.openUntil,this.time+.63);this.nextAttack=this.time+1.2+this.random()*1.2;}
  }
  if(this.remaining<=0)this.finish(this.mode==='drill'?'drill':this.enemy<this.me?'win':this.enemy>this.me?'lose':'draw');
 }
}
root.BoxFight=Fight;if(typeof module!=='undefined')module.exports=Fight;
})(typeof window!=='undefined'?window:globalThis);
