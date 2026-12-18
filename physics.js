/* Original fictional jet flight model — simplified aerodynamic simulation, not real-aircraft data. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}, approach=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt));
function terrain(x,z){
  const runway=smooth(480,3500,Math.abs(x));
  const ridge=1-Math.abs(Math.sin(x*.00062+Math.sin(z*.00037)*1.5));
  const distant=360+270*Math.sin(x*.00022+z*.00017)+140*Math.sin(x*.00051-z*.00029)+95*Math.cos(z*.00065)+280*ridge*ridge;
  const detail=26*Math.sin(x*.006+z*.004)+16*Math.sin(x*.012-z*.009)+10*Math.cos(x*.019+z*.013);
  const lake=(Math.pow((x-5500)/2400,2)+Math.pow((z+6200)/3900,2));
  const basin=1-smooth(.65,1.45,lake);
  return Math.max(-24,runway*Math.max(22,distant+detail)*(1-basin)-basin*23);
}
const groundHeight=(x,z)=>Math.max(terrain(x,z),0);
function initial(air=false){
  return {x:0,z:470,y:air?1050:2.45,v:air?155:0,pitch:air?.025:0,bank:0,heading:0,gamma:0,vs:0,ground:!air,gear:!air,brake:false,throttle:air?.62:0,crash:false,rollRate:0,pitchRate:0,load:1,alpha:0,fuel:1,stall:false};
}
function step(s,c,dt){
  if(s.crash)return;
  let power=clamp(c.power||0,0,1);
  if(s.fuel<=0)power=0;
  s.throttle=approach(s.throttle,power,2.1,dt);
  s.fuel=clamp(s.fuel-(.000006+.000035*s.throttle+(s.throttle>.82?.00008:0))*dt,0,1);
  const v=s.v, authority=clamp(v/65,.13,1), pitch=clamp(c.pitch||0,-1,1),roll=clamp(c.roll||0,-1,1);
  s.pitchRate=approach(s.pitchRate,pitch*.50*authority,6,dt);
  s.rollRate=approach(s.rollRate,roll*1.15*authority,5,dt);
  s.pitch=clamp(s.pitch+s.pitchRate*dt,-.68,.85);
  s.bank=clamp(s.bank+s.rollRate*dt,-1.38,1.38);
  if(s.ground){s.bank=0;s.rollRate=0;s.pitch=clamp(s.pitch,0,.24);}
  const alpha=s.pitch-s.gamma+.075;
  s.alpha=alpha; s.stall=Math.abs(alpha)>.31&&!s.ground;
  const cl=clamp(alpha*4.6,-1.05,1.48)*(s.stall?clamp(1-(Math.abs(alpha)-.31)*1.35,.38,1):1);
  const density=1.225*Math.exp(-Math.max(0,s.y)/8500), dyn=.5*density*v*v*28/10500;
  // Approximate lift, induced and parasitic drag, and engine spool; tune for gameplay.
  let lift=clamp(dyn*cl,-25,78);
  const drag=dyn*(.025+.073*cl*cl+(s.gear?.042:0)+(s.brake?.135:0)+(s.stall?.06:0));
  const thrust=s.throttle<.82?s.throttle*7:5.74+(s.throttle-.82)*29;
  s.v=clamp(v+(thrust-drag-9.81*Math.sin(s.gamma)-(s.ground?(c.wheel?8:.24):0))*dt,0,340);
  s.load=s.ground?1:lift/9.81;
  if(s.ground){
    s.gamma=0;s.vs=0;
    s.heading+=clamp(c.rudder||0,-1,1)*.33*clamp(v/12,0,1)*dt;
    if(lift>10.2&&v>54&&s.pitch>.07){s.ground=false;s.y+=.08;}
  }else{
    s.gamma=clamp(s.gamma+(lift*Math.cos(s.bank)-9.81*Math.cos(s.gamma))/Math.max(30,v)*dt,-1.22,1.22);
    s.heading+=(lift*Math.sin(s.bank)/Math.max(40,v)+clamp(c.rudder||0,-1,1)*.12)*dt;
    s.vs=s.v*Math.sin(s.gamma);s.y+=s.vs*dt;
  }
  s.x+=Math.sin(s.heading)*s.v*Math.cos(s.gamma)*dt;s.z-=Math.cos(s.heading)*s.v*Math.cos(s.gamma)*dt;
  s.heading=Math.atan2(Math.sin(s.heading),Math.cos(s.heading));
  const floor=groundHeight(s.x,s.z)+2.45;
  if(s.ground)s.y=floor;
  else if(s.y<=floor){
    const runway=Math.abs(s.x)<34&&s.z>-2700&&s.z<650;
    s.crash=!runway||!s.gear||s.vs< -7||Math.abs(s.bank)>.25||s.v>115;
    s.ground=true;s.y=floor;s.gamma=0;s.vs=0;s.pitch=0;s.bank=0;s.pitchRate=0;s.rollRate=0;
  }
  if(Math.abs(s.x)>30000||Math.abs(s.z)>30000||s.y>18000)s.crash=true;
}
const api={clamp,approach,terrain,groundHeight,initial,step};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FlightPhysics=api;
})(typeof window!=='undefined'?window:globalThis);
