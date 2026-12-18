/* Pulso Flight 0.3 — fictional jet; rigid-body attitude, 3D force integration and simplified fly-by-wire.
 * Coordinate system: world +Y up, body +X right, +Y up, -Z forward. SI units.
 * Coefficients are gameplay approximations, not a measured aircraft flight model. */
(function(root){
'use strict';
const THREE=typeof module!=='undefined'&&module.exports?require('./lib/three.min.js'):root.THREE;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),Q=()=>new THREE.Quaternion();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},approach=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt));
const G=9.80665,DOWN=V(0,-G,0),UP=V(0,1,0),F=V(0,0,-1),R=V(1,0,0);
const AIRCRAFT={mass:10500,wingArea:31,thrustMilitary:76000,thrustAB:132000,gearHeight:2.45,gearTime:1.8};
// Shared terrain geometry/collision heightfield. Original fictional mountain basin.
function terrain(x,z){
  const valleyCenter=700*Math.sin(z/5400)+330*Math.sin(z/2300);
  const d=x-valleyCenter;
  const west=smooth(850,4300,-d),east=smooth(1400,5400,d);
  const curvingRidge=1-Math.abs(Math.sin(d*.00047+Math.sin(z*.00026)*1.45+.42*Math.sin(z*.00059)));
  const ridgeWest=520+480*(.5+.5*Math.sin(z*.00029+Math.sin(x*.00038)))+920*Math.pow(curvingRidge,1.9);
  const ridgeEast=190+250*(.5+.5*Math.sin(x*.00030-z*.00049))+570*Math.pow(curvingRidge,2.2);
  const foothills=55+44*Math.sin(x*.0011+z*.00049)+35*Math.sin(z*.0016-x*.0014);
  const roughness=24*Math.sin(x*.0041+z*.0033)+17*Math.sin(x*.0097-z*.0059)+10*Math.cos(x*.017+z*.019)+32*(1-Math.abs(Math.sin(x*.0025+z*.0014+Math.sin(z*.0031))));
  let h=Math.max(3,foothills+west*ridgeWest+east*ridgeEast+roughness*(.3+.7*Math.max(west,east)));
  // Flatten only the airport and its immediate safety/approach corridor, not the entire landscape.
  const airport=(1-smooth(260,1050,Math.abs(x)))*(1-smooth(2650,4750,Math.abs(z+1050)));
  h*=1-airport;
  // Winding reservoir and irregular natural shoreline, cut into the same heightfield used by collisions.
  const lx=(x-5500-360*Math.sin((z+6200)/1250))/2350,lz=(z+6200)/3650;
  const basin=1-smooth(.68,1.22,lx*lx+lz*lz);
  h=h*(1-basin)-basin*35;
  return Math.max(-35,h);
}
const groundHeight=(x,z)=>Math.max(terrain(x,z),0);
function getAttitude(s){
  const f=F.clone().applyQuaternion(s.q),r=R.clone().applyQuaternion(s.q),u=UP.clone().applyQuaternion(s.q);
  // Euler values for HUD only. Rendering and physics always use the quaternion.
  s.pitch=Math.asin(clamp(f.y,-1,1));s.heading=Math.atan2(f.x,-f.z);s.bank=Math.atan2(-r.y,u.y);
  s.v=s.vel.length();s.vs=s.vel.y;s.gamma=Math.atan2(s.vel.y,Math.hypot(s.vel.x,s.vel.z));
  const density=1.225*Math.exp(-Math.max(0,s.y)/8500);s.ias=s.v*Math.sqrt(density/1.225);
  s.mach=s.v/Math.max(295,340.3-Math.max(0,s.y)*.004);
  s.agl=s.y-groundHeight(s.x,s.z);return s;
}
function initial(mode=false){
  const air=mode!==false&&mode!=='runway',low=mode==='low',acro=mode==='acro';
  const approach=mode==='approach',scenic=mode==='scenic',speedhigh=mode==='speedhigh';
  const y=scenic?980:approach?170:low?75:speedhigh?4200:acro?4200:air?1600:AIRCRAFT.gearHeight,v=scenic?180:approach?85:low||speedhigh?1000/3.6:acro?275:air?210:0,z=scenic?650:approach?3400:low||speedhigh?800:470;
  const q=Q(),vel=V(0,0,-v);if(air)q.setFromAxisAngle(R,approach?.04:.025);if(approach)vel.y=-4.3;
  if(scenic){const heading=.68;q.setFromEuler(new THREE.Euler(.015,-heading,0,'YXZ'));vel.set(Math.sin(heading)*v,0,-Math.cos(heading)*v);}
  const s={x:scenic?-700:0,z,y,v,vel,q,omega:V(),accel:V(),pitch:0,bank:0,heading:0,gamma:0,vs:0,ground:!air,
    gear:!air||approach,gearTarget:!air||approach,gearPos:!air||approach?1:0,gearNotice:'',gearNoticeTime:0,brake:false,throttle:scenic?.58:approach?.35:air?.76:0,crash:false,crashReason:'',
    load:1,alpha:0,beta:0,fuel:1,stall:false,overspeed:false,assist:true,ias:0,mach:0,agl:y,elapsed:0};
  return getAttitude(s);
}
function requestGear(s){
  if(s.crash)return false;
  if(s.ground&&s.gearTarget){s.gearNotice='TREN BLOQUEADO EN TIERRA';s.gearNoticeTime=2.5;return false;}
  s.gearTarget=!s.gearTarget;s.gearNotice=s.gearTarget?'EXTENDIENDO TREN':'RETRAYENDO TREN';s.gearNoticeTime=1.8;return true;
}
function crash(s,why){s.crash=true;s.crashReason=why;s.omega.set(0,0,0);return s;}
function integrateAttitude(s,target,dt){
  // Controlled moments, inertia/damping and rate response. No Euler clamps or world-axis roll.
  const inertia=V(145000,195000,37000),gain=V(5.4,4.0,5.8);
  const torque=V((target.x-s.omega.x)*inertia.x*gain.x,(target.y-s.omega.y)*inertia.y*gain.y,(target.z-s.omega.z)*inertia.z*gain.z);
  s.omega.x+=torque.x/inertia.x*dt;s.omega.y+=torque.y/inertia.y*dt;s.omega.z+=torque.z/inertia.z*dt;
  const rate=s.omega.length();if(rate>1e-8)s.q.multiply(Q().setFromAxisAngle(s.omega.clone().divideScalar(rate),rate*dt)).normalize();
}
function coeff(alpha){
  // Continuous stall curve: linear before stall, declining lift at high angle of attack.
  const abs=Math.abs(alpha),sign=Math.sign(alpha),a=alpha;
  if(abs<.29)return .10+4.65*a;
  const t=smooth(.29,1.0,abs);return sign*mix(1.45,.65,t)*Math.max(.12,Math.cos(Math.min(abs,Math.PI/2)))+.10;
}
function step(s,c,dt){
  if(s.crash)return;
  dt=clamp(dt,0,.03);s.elapsed+=dt;
  if(s.gearNoticeTime>0)s.gearNoticeTime-=dt;
  const power=clamp(c.power||0,0,1),pitch=clamp(c.pitch||0,-1,1),roll=clamp(c.roll||0,-1,1),rudder=clamp(c.rudder||0,-1,1);
  s.throttle=approach(s.throttle,s.fuel>0?power:0,2.0,dt);
  s.fuel=clamp(s.fuel-(.000006+.000048*s.throttle+(s.throttle>.82?.000095:0))*dt,0,1);
  if(s.ground&&!s.gearTarget){return crash(s,'TREN RETRAÍDO EN TIERRA');}
  const targetGear=s.gearTarget?1:0;s.gearPos=clamp(s.gearPos+Math.sign(targetGear-s.gearPos)*Math.min(Math.abs(targetGear-s.gearPos),dt/AIRCRAFT.gearTime),0,1);s.gear=s.gearPos>.999;
  const speed=s.vel.length(),forward=F.clone().applyQuaternion(s.q),right=R.clone().applyQuaternion(s.q),up=UP.clone().applyQuaternion(s.q);
  const rho=1.225*Math.exp(-Math.max(0,s.y)/8500),qbar=.5*rho*speed*speed*AIRCRAFT.wingArea/AIRCRAFT.mass;
  const vb=s.vel.clone().applyQuaternion(s.q.clone().invert()),vf=Math.max(.1,-vb.z);
  const alpha=speed>1?Math.atan2(-vb.y,vf):0,beta=speed>1?Math.atan2(vb.x,vf):0;
  s.alpha=alpha;s.beta=beta;s.stall=!s.ground&&(Math.abs(alpha)>.32||(speed<55&&Math.abs(up.y)>.4));
  s.overspeed=s.mach>1.32;
  const authority=smooth(12,105,speed),fullRoll=(1.1+1.3*authority)*Math.max(.22,authority);
  if(s.ground){
    const yaw=s.heading+rudder*.48*clamp(speed/15,0,1)*dt;
    // Ground pitch authority builds with airflow. Wheel support keeps roll locked.
    const rotation=smooth(47,79,speed);
    const nose=clamp(s.pitch+pitch*.43*rotation*dt,0,.23);
    s.q.setFromEuler(new THREE.Euler(nose,-yaw,0,'YXZ'));s.omega.set(0,0,0);
    const drag=qbar*(.027+.032*s.gearPos+.12*(s.brake?1:0)+.066*coeff(nose)**2);
    const thrust=(s.throttle<=.82?AIRCRAFT.thrustMilitary*s.throttle/.82:mix(AIRCRAFT.thrustMilitary,AIRCRAFT.thrustAB,(s.throttle-.82)/.18))/AIRCRAFT.mass;
    const rolling=c.wheel?Math.min(9.2,speed/dt):.22;
    const next=Math.max(0,speed+(thrust-drag-rolling)*dt);
    s.vel.set(Math.sin(yaw)*next,0,-Math.cos(yaw)*next);
    s.x+=s.vel.x*dt;s.z+=s.vel.z*dt;s.y=groundHeight(s.x,s.z)+AIRCRAFT.gearHeight;
    const lift=qbar*coeff(nose);
    if(s.gear&&lift>G*1.02&&speed>54&&nose>.07){
      s.ground=false;s.y+=.05;s.vel.y=.25;s.load=1; 
    }else {s.load=1;if(next>45&&(Math.abs(s.x)>34||s.z< -2690||s.z>630))return crash(s,'SALIDA DE PISTA');}
    return getAttitude(s);
  }
  // Aerodynamic forces: lift lies in the plane normal to airflow, drag opposes velocity.
  const dir=speed>.1?s.vel.clone().divideScalar(speed):forward.clone();
  const liftDir=right.clone().cross(dir).normalize();
  const sideDir=dir.clone().cross(liftDir).normalize();
  const cl=coeff(alpha);
  const mach=speed/Math.max(295,340.3-Math.max(0,s.y)*.004);
  const wave=.040*Math.exp(-Math.pow((mach-1.06)/.17,2))+.012*Math.max(0,mach-1);
  const cd=.021+.062*cl*cl+.035*s.gearPos+(s.brake?.16:0)+wave+.11*smooth(.28,.8,Math.abs(alpha));
  const liftAccel=clamp(qbar*cl,-G*4.5,G*10.5); // conservative gameplay structural-force envelope; not attitude limits.
  const dragAccel=qbar*cd;
  const sideAccel=clamp(-qbar*.65*beta,-G*2,G*2);
  const thrust=(s.throttle<=.82?AIRCRAFT.thrustMilitary*s.throttle/.82:mix(AIRCRAFT.thrustMilitary,AIRCRAFT.thrustAB,(s.throttle-.82)/.18))
    *Math.pow(rho/1.225,.38)/AIRCRAFT.mass;
  const nonGravity=forward.clone().multiplyScalar(thrust).addScaledVector(dir,-dragAccel).addScaledVector(liftDir,liftAccel).addScaledVector(sideDir,sideAccel);
  s.accel.copy(nonGravity).add(DOWN);s.load=nonGravity.dot(up)/G;
  // Flight-path rate feedforward plus commanded AoA, not world-space pitch.
  // This allows continuous loops, inverted flight and rolls when energy permits.
  const pathRate=speed>25?dir.clone().cross(s.accel).divideScalar(speed):V();
  const trim=clamp((clamp(G*up.y/Math.max(qbar,1),-.58,.85)-.10)/4.65,-.16,.17);
  const maxPositive=clamp((G*8/Math.max(qbar,1)-.10)/4.65,.045,.28);
  const maxNegative=clamp((G*3.8/Math.max(qbar,1)+.10)/4.65,.04,.23);
  const desiredAlpha=clamp(trim+(pitch>=0?pitch*maxPositive:pitch*maxNegative),-.28,.29);
  let pitchRate=s.assist?clamp(pathRate.dot(right)+4.0*(desiredAlpha-alpha),-.90,.90):pitch*.95*Math.max(.15,authority)-alpha*.5;
  pitchRate*=Math.max(.12,authority);
  const yawRate=clamp(-rudder*.57*authority-beta*2.0,-.75,.75);
  integrateAttitude(s,V(pitchRate,yawRate,-roll*fullRoll),dt);
  s.vel.addScaledVector(s.accel,dt);
  s.x+=s.vel.x*dt;s.y+=s.vel.y*dt;s.z+=s.vel.z*dt;
  getAttitude(s);
  const upright=UP.clone().applyQuaternion(s.q).y;
  const clearance=s.gear&&upright>.5?AIRCRAFT.gearHeight:1.25;
  if(s.agl<=clearance){
    const runway=Math.abs(s.x)<34&&s.z>-2690&&s.z<630;
    const headingError=Math.abs(Math.sin(s.heading));
    const safe=runway&&s.gear&&upright>.96&&Math.abs(s.bank)<.19&&s.pitch>-.10&&s.pitch<.24&&s.vs>=-7&&s.vs<=1&&s.ias<121&&headingError<.30;
    if(!safe){s.y=groundHeight(s.x,s.z)+clearance;return crash(s,!s.gear?'CONTACTO SIN TREN':!runway?'IMPACTO CON TERRENO':'ATERRIZAJE BRUSCO');}
    const vy=s.vel.y;s.vel.y=0;s.y=groundHeight(s.x,s.z)+AIRCRAFT.gearHeight;s.ground=true;s.gearTarget=true;s.gearPos=1;s.gear=true;s.q.setFromEuler(new THREE.Euler(clamp(s.pitch,0,.16),-s.heading,0,'YXZ'));s.omega.set(0,0,0);s.load=1+Math.abs(vy)*.4;return getAttitude(s);
  }
  if(Math.abs(s.x)>30000||Math.abs(s.z)>30000||s.y>19000)return crash(s,'LÍMITE DEL ESCENARIO');
  if(!Number.isFinite(s.v)||!Number.isFinite(s.q.w))return crash(s,'ERROR DE SIMULACIÓN');
  return s;
}
const api={AIRCRAFT,clamp,approach,terrain,groundHeight,initial,step,requestGear,getAttitude};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FlightPhysics=api;
})(typeof window!=='undefined'?window:globalThis);
