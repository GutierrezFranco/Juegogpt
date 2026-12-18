(function(root){
'use strict';
const P=root.FlightPhysics, clamp=P.clamp, T=()=>root.THREE;
function seedRandom(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function canvasTexture(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t;}
function noiseTexture(kind){const rand=seedRandom(kind==='asphalt'?91:18);const t=canvasTexture(256,256,(c,w,h)=>{const im=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let v=kind==='asphalt'?115+rand()*55:155+rand()*60+14*Math.sin(x*.35)*Math.cos(y*.47);im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=255;}c.putImageData(im,0,0);});t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}
function sky(scene,camera){
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{sunDir:{value:new THREE.Vector3(-.53,.24,-.81).normalize()}},vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
  varying vec3 vDir;uniform vec3 sunDir;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return .52*n(p)+.25*n(p*2.03)+.13*n(p*4.17)+.07*n(p*8.3)+.03*n(p*16.2);}
  void main(){vec3 d=normalize(vDir);float y=max(0.,d.y);vec3 horizon=vec3(.72,.78,.79), zenith=vec3(.16,.39,.65);vec3 col=mix(horizon,zenith,pow(y,.43));float sun=max(0.,dot(d,sunDir));col+=vec3(1.,.54,.18)*pow(sun,13.)*.34;col+=vec3(1.0,.83,.54)*pow(sun,350.)*.75;col+=vec3(1.,.95,.78)*smoothstep(.99955,.9998,sun)*1.4;
  if(d.y>.018){vec2 p=d.xz/(d.y+.18)*3.3+vec2(5.8,12.);float a=fbm(p);float c=smoothstep(.49,.69,a)*smoothstep(.02,.15,d.y);vec3 cloud=mix(vec3(.55,.62,.68),vec3(.99,.96,.89),smoothstep(.52,.75,a));col=mix(col,cloud,c*.87);}
  gl_FragColor=vec4(col,1.);}`});
  const dome=new THREE.Mesh(new THREE.SphereGeometry(54000,32,20),mat);dome.frustumCulled=false;scene.add(dome);return dome;
}
function shapeMesh(points,depth,material){const sh=new THREE.Shape();points.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();return new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:.013,bevelThickness:.012,bevelSegments:2,steps:1}),material);}
function meshBox(w,h,d,mat,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);return m;}
function createCockpit(airframe){
  const g=new THREE.Group();airframe.add(g);
  const dark=new THREE.MeshStandardMaterial({color:0x242c30,roughness:.75,metalness:.2}), edge=new THREE.MeshStandardMaterial({color:0x40484b,roughness:.62,metalness:.35}), rubber=new THREE.MeshStandardMaterial({color:0x11191c,roughness:.9}),metal=new THREE.MeshStandardMaterial({color:0x84938f,roughness:.45,metalness:.55}),switchMat=new THREE.MeshStandardMaterial({color:0x737c79,roughness:.5}),black=new THREE.MeshStandardMaterial({color:0x12181b,roughness:.75});
  function add(m){g.add(m);return m;}
  // Instrument coaming and recessed cockpit panels, modeled in real view space.
  const dash=shapeMesh([[-1.30,-.92],[-1.23,-.49],[-.78,-.41],[-.54,-.39],[-.40,-.32],[.40,-.32],[.54,-.39],[.78,-.41],[1.23,-.49],[1.30,-.92]],.10,dark);dash.position.z=-1.16;add(dash);
  const visor=shapeMesh([[-.64,-.46],[-.56,-.33],[-.41,-.265],[.41,-.265],[.56,-.33],[.64,-.46]],.12,rubber);visor.position.z=-1.31;add(visor);
  // Bottom and side consoles taper back toward the seat.
  const consoleL=meshBox(.43,.12,1.2,dark,-.93,-.63,-.42);consoleL.rotation.z=-.09;add(consoleL);const consoleR=consoleL.clone();consoleR.position.x=.93;consoleR.rotation.z=.09;add(consoleR);
  function tube(points,r,mat){const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));return add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,r,8,false),mat));}
  tube([[-1.15,-.58,-.80],[-.99,-.20,-.98],[-.67,.55,-1.13],[0,.82,-1.18],[.67,.55,-1.13],[.99,-.20,-.98],[1.15,-.58,-.80]],.038,edge);
  tube([[-1.25,-.54,.25],[-1.05,-.49,-.4],[-.89,-.45,-.98]],.038,edge);tube([[1.25,-.54,.25],[1.05,-.49,-.4],[.89,-.45,-.98]],.038,edge);
  // Windshield HUD glass, transparent tint and fine edge.
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(.52,.39),new THREE.MeshBasicMaterial({color:0x9fdfbd,transparent:true,opacity:.045,depthWrite:false,side:THREE.DoubleSide}));glass.position.set(0,-.066,-1.43);add(glass);
  const points=[[-.26,-.26,-1.425],[-.26,.13,-1.425],[.26,.13,-1.425],[.26,-.26,-1.425]].map(v=>new THREE.Vector3(...v));add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x6a9a88,transparent:true,opacity:.58})));
  // Display screens are live textures, not a flat overlay.
  const screens=[];
  function screen(x,y,w,h,kind){
    const panel=meshBox(w+.06,h+.06,.07,edge,x,y,-1.00);add(panel);
    const ctxCanvas=document.createElement('canvas');ctxCanvas.width=512;ctxCanvas.height=384;const c=ctxCanvas.getContext('2d'),tex=new THREE.CanvasTexture(ctxCanvas);tex.encoding=THREE.sRGBEncoding;
    const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));face.position.set(x,y,-.959);add(face);
    const buttons=10;for(let i=0;i<buttons;i++){const dx=(i%5-2)*(w/5),dy=i<5?(h/2+.02):-(h/2+.02);add(meshBox(.027,.013,.01,black,x+dx,y+dy,-.957));}
    screens.push({kind,c,tex});
  }
  screen(-.36,-.56,.32,.238,'flight');screen(.36,-.56,.32,.238,'engine');
  // Center pedestal with small illuminated buttons and standby instrument.
  add(meshBox(.24,.24,.08,black,0,-.56,-1.00));
  const dialTex=canvasTexture(256,256,(c,w,h)=>{c.fillStyle='#121e21';c.fillRect(0,0,w,h);c.strokeStyle='#d5e1d2';c.lineWidth=4;c.beginPath();c.arc(128,128,99,0,Math.PI*2);c.stroke();for(let i=0;i<36;i++){const a=i*Math.PI/18;c.beginPath();c.moveTo(128+83*Math.sin(a),128-83*Math.cos(a));c.lineTo(128+96*Math.sin(a),128-96*Math.cos(a));c.stroke();}c.fillStyle='#b2c5b8';c.font='bold 22px monospace';c.textAlign='center';c.fillText('STBY',128,80);c.fillText('ALT',128,175);});
  const dial=new THREE.Mesh(new THREE.CircleGeometry(.082,48),new THREE.MeshBasicMaterial({map:dialTex}));dial.position.set(0,-.535,-.95);add(dial);
  const needle=meshBox(.009,.065,.005,new THREE.MeshBasicMaterial({color:0xbdecc7}),0,-.51,-.945);add(needle);
  const rand=seedRandom(82);for(const side of [-1,1])for(let i=0;i<14;i++){const x=side*(.67+(i%3)*.075),z=-.9+Math.floor(i/3)*.14;const base=meshBox(.035,.016,.036,black,x,-.556,z);add(base);const sw=meshBox(.012,.035,.010,i%5===0?metal:switchMat,x,-.535,z);sw.rotation.x=(rand()-.5)*.65;add(sw);}
  for(let i=0;i<14;i++){const x=(i%7-3)*.027,y=-.665-Math.floor(i/7)*.025;add(meshBox(.019,.017,.008,i%5===0?switchMat:black,x,y,-.95));}
  for(let i=0;i<14;i++){const x=(i-6.5)*.135;const screw=new THREE.Mesh(new THREE.CircleGeometry(.008,12),metal);screw.position.set(x,-.44-Math.abs(x)*.022,-1.055);add(screw);}
  // HUD texture directly placed in cockpit 3D space; display black is transparent.
  const cv=document.createElement('canvas');cv.width=768;cv.height=576;const hctx=cv.getContext('2d'),htex=new THREE.CanvasTexture(cv);htex.encoding=THREE.sRGBEncoding;
  const hudMesh=new THREE.Mesh(new THREE.PlaneGeometry(.69,.518),new THREE.MeshBasicMaterial({map:htex,transparent:true,depthWrite:false,opacity:.97}));hudMesh.position.set(0,-.04,-1.44);hudMesh.renderOrder=10;add(hudMesh);
  // Slight cockpit-specific lighting for materials without lighting the entire world.
  const fill=new THREE.PointLight(0xc7e2f0,.7,3);fill.position.set(0,.30,-.25);g.add(fill);
  function update(s){
    needle.rotation.z=-s.y*.0006;
    const knots=Math.round(s.v*1.94384),alt=Math.round(s.y*3.28084),heading=(Math.round(s.heading*180/Math.PI)+360)%360;
    const h=hctx;h.clearRect(0,0,768,576);h.strokeStyle='#a4ffad';h.fillStyle='#a4ffad';h.lineWidth=2.6;h.font='26px monospace';h.textAlign='center';
    const line=(x1,y1,x2,y2)=>{h.beginPath();h.moveTo(x1,y1);h.lineTo(x2,y2);h.stroke();};
    h.save();h.translate(384,266);h.rotate(s.bank);const pitchDeg=s.pitch*57.2958;for(let p=-40;p<=40;p+=5){const y=(pitchDeg-p)*10;if(Math.abs(y)>160)continue;let w=p===0?100:48;line(-w-17,y,-17,y);line(17,y,w+17,y);if(p%10===0){h.font='19px monospace';h.fillText(String(p),-w-34,y+6);h.fillText(String(p),w+34,y+6);}}h.restore();
    h.lineWidth=3;line(338,266,371,266);line(397,266,430,266);line(371,266,384,276);line(384,276,397,266);
    h.strokeRect(78,244,106,48);h.strokeRect(584,244,106,48);h.font='31px monospace';h.fillText(knots,131,277);h.fillText(alt,637,277);
    h.font='22px monospace';h.fillText('SPD',131,232);h.fillText('ALT',637,232);h.strokeRect(337,42,94,38);h.font='28px monospace';h.fillText(String(heading).padStart(3,'0'),384,70);
    h.font='19px monospace';for(let i=-3;i<=3;i++){const x=384+i*57;line(x,89,x,100);if(i!==0)h.fillText(String(((heading+i*10+360)%360)).padStart(3,'0'),x,123);}
    h.font='22px monospace';h.fillText(s.gear?'GEAR DOWN':'GEAR UP',384,429);if(s.brake)h.fillText('AIR BRAKE',384,459);h.fillText(s.load.toFixed(1)+' G',136,394);if(s.stall){h.fillStyle='#ffc27b';h.fillText('STALL',384,393);}htex.needsUpdate=true;
    for(const {kind,c,tex} of screens){c.fillStyle='#0a1e1b';c.fillRect(0,0,512,384);c.strokeStyle='#649e76';c.lineWidth=2;c.strokeRect(9,9,494,365);c.fillStyle='#a8f5b7';c.font='bold 23px monospace';c.textAlign='left';c.fillText(kind==='flight'?'FLIGHT DATA':'ENGINE / FUEL',22,38);c.font='24px monospace';
      if(kind==='flight'){
        c.save();c.beginPath();c.rect(28,64,228,245);c.clip();c.translate(142,186);c.rotate(s.bank);c.translate(0,s.pitch*148);c.fillStyle='#385a6d';c.fillRect(-360,-350,720,350);c.fillStyle='#715a3b';c.fillRect(-360,0,720,350);c.strokeStyle='#f1edc9';c.lineWidth=3;c.beginPath();c.moveTo(-360,0);c.lineTo(360,0);c.stroke();c.restore();c.strokeStyle='#8fce9e';c.strokeRect(28,64,228,245);c.beginPath();c.moveTo(70,186);c.lineTo(125,186);c.lineTo(142,197);c.lineTo(159,186);c.lineTo(214,186);c.stroke();c.fillStyle='#9bebaf';c.fillText('IAS '+knots,277,89);c.fillText('ALT '+alt,277,139);c.fillText('VS '+Math.round(s.vs*197),277,189);c.fillText('HDG '+heading,277,239);c.fillText('BANK '+Math.round(s.bank*57.3),277,289);c.fillText(s.ground?'GROUND':'AIRBORNE',28,346);
      }else{
        const vals=[['THRUST',s.throttle],['FUEL',s.fuel],['LOAD',Math.min(1,Math.abs(s.load)/8)]];
        vals.forEach(([label,val],i)=>{const y=78+i*83;c.fillStyle='#a8f5b7';c.fillText(label,24,y);c.fillText(Math.round(val*100)+'%',355,y);c.strokeStyle='#5c8767';c.strokeRect(23,y+13,466,23);c.fillStyle=i===0&&val>.82?'#e9af69':'#7dce94';c.fillRect(26,y+16,460*clamp(val,0,1),17);});
        c.fillStyle=s.throttle>.82?'#e9af69':'#a8f5b7';c.fillText(s.throttle>.82?'AFTERBURNER':'NORMAL POWER',24,349);
      }tex.needsUpdate=true;}
  }
  return {update};
}
function create(container){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x9db7c6);scene.fog=new THREE.FogExp2(0xa9b9bc,.000045);
  const airframe=new THREE.Group();scene.add(airframe);const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.035,95000);airframe.add(camera);
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;container.appendChild(renderer.domElement);
  const dome=sky(scene,camera);scene.add(new THREE.HemisphereLight(0xd3e4f5,0x6b5944,1.4));const light=new THREE.DirectionalLight(0xffe0ae,2.1);light.position.set(-5200,2800,-8200);scene.add(light);
  const geo=new THREE.PlaneGeometry(64000,64000,384,384);geo.rotateX(-Math.PI/2);const p=geo.attributes.position,colors=[];const col=new THREE.Color(),rock=new THREE.Color(0x827b68),grass=new THREE.Color(0x596d43),sand=new THREE.Color(0x8b805c);
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=P.terrain(x,z);p.setY(i,y);let slopes=Math.hypot(P.terrain(x+42,z)-P.terrain(x-42,z),P.terrain(x,z+42)-P.terrain(x,z-42))/84;let noise=.5+.5*Math.sin(x*.0019+Math.cos(z*.006))*Math.cos(z*.0021);col.copy(grass).lerp(sand,noise*.55).lerp(rock,clamp(slopes*1.7+Math.max(0,y-630)/700,0,1));if(y<4&&Math.abs(x)>2500)col.lerp(sand,.8);col.multiplyScalar(.84+.22*noise);colors.push(col.r,col.g,col.b);}
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();const tex=noiseTexture('land');tex.repeat.set(2100,2100);scene.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,map:tex,roughness:1})));
  const water=new THREE.Mesh(new THREE.CircleGeometry(1,100),new THREE.MeshStandardMaterial({color:0x447e90,roughness:.26,metalness:.15}));water.rotation.x=-Math.PI/2;water.scale.set(3500,5500,1);water.position.set(5500,.35,-6200);scene.add(water);
  const asphalt=noiseTexture('asphalt');asphalt.repeat.set(9,340);const runwayMat=new THREE.MeshStandardMaterial({color:0x48494b,map:asphalt,roughness:.98});
  function flat(w,l,x,z,mat,y=.14){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);scene.add(m);return m;}
  flat(60,3300,0,-1020,runwayMat);const paint=new THREE.MeshStandardMaterial({color:0xe2e1d5,roughness:1});for(let z=480;z>-2620;z-=72)flat(1.25,34,0,z,paint,.18);for(const x of [-28,28])flat(.8,3260,x,-1020,paint,.18);for(const z of [550,-2600])for(let i=0;i<10;i++)flat(2.7,36,-24.3+i*5.4,z,paint,.2);
  const tx=new THREE.MeshStandardMaterial({color:0x505153,roughness:.95});flat(22,1680,113,-320,tx);flat(112,114,81,300,tx);flat(150,125,190,300,tx);
  const yellow=new THREE.MeshStandardMaterial({color:0xd9a94e});flat(.7,1650,113,-320,yellow,.18);flat(82,.7,69,300,yellow,.18);
  const lightMat=new THREE.MeshBasicMaterial({color:0xece8bb});const runwayLights=new THREE.InstancedMesh(new THREE.BoxGeometry(.5,.24,.5),lightMat,112);let n=0;const dummy=new THREE.Object3D();for(const x of [-31,31])for(let j=0;j<56;j++){dummy.position.set(x,.22,600-j*59);dummy.updateMatrix();runwayLights.setMatrixAt(n++,dummy.matrix);}scene.add(runwayLights);
  const hangarMat=new THREE.MeshStandardMaterial({color:0x8b9293,roughness:.82}),roofMat=new THREE.MeshStandardMaterial({color:0x545d5e,roughness:.8}),glassMat=new THREE.MeshStandardMaterial({color:0x304854,roughness:.25,metalness:.15}),doorMat=new THREE.MeshStandardMaterial({color:0x626b69,roughness:.82});
  for(let j=0;j<6;j++){let z=200-j*100,x=208;scene.add(meshBox(40,11,36,hangarMat,x,5.5,z));const roof=new THREE.Mesh(new THREE.CylinderGeometry(27,27,36,3,1,false,Math.PI/2),roofMat);roof.rotation.x=Math.PI/2;roof.scale.set(1,.73,.26);roof.position.set(x,12,z);scene.add(roof);scene.add(meshBox(.25,8,24,doorMat,x-20.2,4.2,z));for(let k=0;k<5;k++)scene.add(meshBox(.28,1.3,3,glassMat,x-20.5,9,z-9+k*4.5));}
  scene.add(meshBox(8,24,8,hangarMat,160,12,400));scene.add(meshBox(15,5,15,glassMat,160,24,400));scene.add(meshBox(16,1,16,roofMat,160,27,400));
  const random=seedRandom(64),nTrees=6500,trees=new THREE.InstancedMesh(new THREE.ConeGeometry(3.4,11,7),new THREE.MeshStandardMaterial({color:0x4c603b,roughness:1}),nTrees);const treeColor=new THREE.Color();for(let i=0;i<nTrees;i++){let x=(random()-.5)*26000,z=(random()-.5)*30000,h=P.terrain(x,z);if(Math.abs(x)<340||h<2){dummy.position.set(0,-80,0)}else dummy.position.set(x,h+5,z);dummy.rotation.y=random()*6.28;dummy.scale.set(.65+random()*.65,.7+random()*.95,.65+random()*.65);dummy.updateMatrix();trees.setMatrixAt(i,dummy.matrix);treeColor.setHSL(.25+random()*.06,.28,.24+random()*.12);trees.setColorAt(i,treeColor);}scene.add(trees);
  const cockpit=createCockpit(airframe);let hudLast=0;const orientation=new THREE.Euler(0,0,0,'YXZ');
  function render(s,now,shake){airframe.position.set(s.x,s.y,s.z);orientation.set(s.pitch,-s.heading,-s.bank,'YXZ');airframe.quaternion.setFromEuler(orientation);dome.position.copy(airframe.position);camera.position.set(0,shake?Math.sin(now*.027)*.0015*Math.min(1,s.v/90):0,0);camera.rotation.set(shake?Math.sin(now*.031)*.0009*Math.min(1,s.v/90):0,0,0);if(now-hudLast>55){cockpit.update(s);hudLast=now;}renderer.render(scene,camera);}
  function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
  window.addEventListener('resize',resize);
  return {render,quality(n){renderer.setPixelRatio(Math.min(n,devicePixelRatio));resize();},renderer};
}
root.FlightScene={create};
})(window);
