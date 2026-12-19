(function(root){
'use strict';
const P=root.FlightPhysics, clamp=P.clamp, T=()=>root.THREE;
function seedRandom(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function canvasTexture(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');draw(ctx,w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t;}
function noiseTexture(kind){const rand=seedRandom(kind==='asphalt'?91:18);const t=canvasTexture(256,256,(c,w,h)=>{const im=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let v=kind==='asphalt'?115+rand()*55:155+rand()*60+14*Math.sin(x*.35)*Math.cos(y*.47);im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=255;}c.putImageData(im,0,0);});t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}
function surfaceTexture(kind){
  const random=seedRandom(kind==='metal'?112:79);
  const t=canvasTexture(256,256,(c,w,h)=>{const im=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=kind==='metal'?144+random()*35+12*Math.sin(y*.67):142+random()*70;const k=(y*w+x)*4;im.data[k]=im.data[k+1]=im.data[k+2]=v;im.data[k+3]=255;}
    c.putImageData(im,0,0);
  });t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t;
}
function makeEnvironment(){
  const t=canvasTexture(512,256,(c,w,h)=>{const im=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const phi=x/w*Math.PI*2,theta=y/h*Math.PI,up=Math.cos(theta),k=(y*w+x)*4;
      const horizon=Math.exp(-Math.abs(up)*6);let r=up>0?72+100*horizon:76+38*horizon,g=up>0?128+64*horizon:78+32*horizon,b=up>0?190+25*horizon:68+49*horizon;
      const sun=Math.exp(-Math.pow(Math.atan2(Math.sin(phi-2.7),Math.cos(phi-2.7))/.35,2)-Math.pow((up-.53)/.26,2));im.data[k]=Math.min(255,r+155*sun);im.data[k+1]=Math.min(255,g+115*sun);im.data[k+2]=Math.min(255,b+75*sun);im.data[k+3]=255;
    }c.putImageData(im,0,0);});
  t.mapping=THREE.EquirectangularReflectionMapping;return t;
}
function shapeMesh(points,depth,material){const sh=new THREE.Shape();points.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();return new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:.013,bevelThickness:.012,bevelSegments:2,steps:1}),material);}
function meshBox(w,h,d,mat,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);return m;}
function createCockpit(airframe){
  const g=new THREE.Group();airframe.add(g);
  const grain=surfaceTexture('grain'),brush=surfaceTexture('metal');
  const dark=new THREE.MeshStandardMaterial({color:0x242b2c,roughness:.83,metalness:.14,bumpMap:grain,bumpScale:.007}), edge=new THREE.MeshStandardMaterial({color:0x414747,roughness:.63,metalness:.46,bumpMap:brush,bumpScale:.003}), rubber=new THREE.MeshStandardMaterial({color:0x10181a,roughness:.94,bumpMap:grain,bumpScale:.012}),metal=new THREE.MeshStandardMaterial({color:0x9aa5a4,roughness:.31,metalness:.78,bumpMap:brush,bumpScale:.002}),switchMat=new THREE.MeshStandardMaterial({color:0x78847f,roughness:.48,metalness:.24}),black=new THREE.MeshStandardMaterial({color:0x121b20,roughness:.72,bumpMap:grain,bumpScale:.004});
  // r128 stores numeric colors in linear space; convert intended sRGB panel colors to linear.
  for(const m of [dark,edge,rubber,metal,switchMat,black]){m.color.convertSRGBToLinear();m.envMapIntensity=.30;}
  function add(m){g.add(m);return m;}
  // Instrument coaming and recessed cockpit panels, modeled in real view space.
  const dash=shapeMesh([[-1.30,-.92],[-1.23,-.49],[-.78,-.41],[-.54,-.39],[-.40,-.32],[.40,-.32],[.54,-.39],[.78,-.41],[1.23,-.49],[1.30,-.92]],.10,dark);dash.position.z=-1.16;add(dash);
  const visor=shapeMesh([[-.64,-.46],[-.56,-.33],[-.41,-.265],[.41,-.265],[.56,-.33],[.64,-.46]],.12,rubber);visor.position.z=-1.31;add(visor);
  // Bottom and side consoles taper back toward the seat.
  const consoleL=meshBox(.43,.12,1.2,dark,-.93,-.63,-.42);consoleL.rotation.z=-.09;add(consoleL);const consoleR=consoleL.clone();consoleR.position.x=.93;consoleR.rotation.z=.09;add(consoleR);
  function tube(points,r,mat){const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));return add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,r,8,false),mat));}
  // Frameless forward canopy.
  tube([[-1.25,-.54,.25],[-1.05,-.49,-.4],[-.89,-.45,-.98]],.038,edge);tube([[1.25,-.54,.25],[1.05,-.49,-.4],[.89,-.45,-.98]],.038,edge);
  // Curved canopy, inner structural ribs and softly tinted reflective windshield surface.
  const rings=[[-1.55,.85,.98],[-1.18,1.13,1.25],[-.45,1.22,1.38],[.38,1.16,1.31],[.88,.91,1.10]];
  const canopyV=[],canopyI=[],segments=36;
  for(let i=0;i<rings.length;i++){const [z,rw,rh]=rings[i];for(let k=0;k<=segments;k++){const ang=k/segments*Math.PI;canopyV.push(Math.cos(ang)*rw,-.53+Math.sin(ang)*rh,z);if(i>0&&k>0){const j=i*(segments+1)+k;canopyI.push(j-1,j,j-segments-2,j,j-segments-1,j-segments-2);}}}
  const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.Float32BufferAttribute(canopyV,3));cg.setIndex(canopyI);cg.computeVertexNormals();
  const canopyMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,vertexShader:`varying vec3 nView,pView;void main(){vec4 p=modelViewMatrix*vec4(position,1.);pView=p.xyz;nView=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`,fragmentShader:`varying vec3 nView,pView;void main(){float f=pow(1.-abs(dot(normalize(nView),normalize(-pView))),3.5);vec3 color=mix(vec3(.17,.31,.34),vec3(.75,.88,.84),f);gl_FragColor=vec4(color,.018+f*.11);}`});
  const canopy=new THREE.Mesh(cg,canopyMat);canopy.renderOrder=3;add(canopy);
  for(const z of [.82]){const ridge=z<0?1.12:.93,high=z<0?1.24:1.12;const pts=[];for(let i=0;i<=12;i++){const a=Math.PI-i*Math.PI/12;pts.push([ridge*Math.cos(a),-.53+high*Math.sin(a),z]);}tube(pts,.026,edge);}
  for(const side of [-1,1]){
    const rail=meshBox(.07,.055,1.65,rubber,side*1.12,-.50,-.17);rail.rotation.y=side*.06;add(rail);
    const trim=meshBox(.028,.022,1.58,metal,side*1.085,-.465,-.18);add(trim);
    add(meshBox(.38,.39,.96,dark,side*1.015,-.81,-.35));
  }
  // Coaming padding and visible panel layers, original fictional avionics layout.
  const lip=shapeMesh([[-1.18,-.44],[-.84,-.34],[-.52,-.31],[-.38,-.245],[.38,-.245],[.52,-.31],[.84,-.34],[1.18,-.44],[1.18,-.48],[.50,-.39],[-.50,-.39]],.045,rubber);lip.position.z=-1.235;add(lip);
  function labelPlate(text,x,y,z,w,h,rotate=0){
    const tex=canvasTexture(256,64,(c)=>{c.fillStyle='#182023';c.fillRect(0,0,256,64);c.strokeStyle='#63736f';c.lineWidth=2;c.strokeRect(2,2,252,60);c.fillStyle='#c0cbc1';c.font='bold 22px sans-serif';c.textAlign='center';c.fillText(text,128,41);});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));m.position.set(x,y,z);m.rotation.x=rotate;add(m);return m;
  }
  const icp=meshBox(.34,.175,.065,black,0,-.392,-1.02);add(icp);
const ded=canvasTexture(512,128,c=>{c.fillStyle='#051711';c.fillRect(0,0,512,128);c.fillStyle='#9eea93';c.font='24px monospace';c.fillText(' CNI     UHF  251.00',12,36);c.fillText(' STPT  01    NAV',12,72);c.fillText(' PULSO     CORDOBA',12,108);});
const dedMesh=new THREE.Mesh(new THREE.PlaneGeometry(.30,.075),new THREE.MeshBasicMaterial({map:ded,toneMapped:false}));dedMesh.position.set(0,-.345,-.983);add(dedMesh);
const keyTex=canvasTexture(512,192,c=>{c.fillStyle='#252b2a';c.fillRect(0,0,512,192);c.font='bold 22px monospace';c.textAlign='center';for(let j=0;j<3;j++)for(let i=0;i<5;i++){let x=9+i*101,y=9+j*61;c.fillStyle='#101515';c.fillRect(x,y,91,50);c.strokeStyle='#656e65';c.strokeRect(x,y,91,50);c.fillStyle='#d7ded1';c.fillText(['1','2','3','RCL','ENT','4','5','6','NAV','COM','7','8','9','0','RTN'][j*5+i],x+45,y+32);}});
const keyMesh=new THREE.Mesh(new THREE.PlaneGeometry(.29,.097),new THREE.MeshBasicMaterial({map:keyTex}));keyMesh.position.set(0,-.435,-.982);add(keyMesh);
  labelPlate('AVIONICS',-.75,-.54,-.79,.17,.044,-1.18);
  labelPlate('ELECTRICAL',.75,-.54,-.79,.17,.044,-1.18);
  // Windshield HUD glass, transparent tint and fine edge.
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(.52,.39),new THREE.MeshBasicMaterial({color:0x9fdfbd,transparent:true,opacity:.033,depthWrite:false,side:THREE.DoubleSide}));glass.position.set(0,-.066,-1.43);add(glass);
  const points=[[-.26,-.26,-1.425],[-.26,.13,-1.425],[.26,.13,-1.425],[.26,-.26,-1.425]].map(v=>new THREE.Vector3(...v));add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x6a9a88,transparent:true,opacity:.58})));
  // Display screens are live textures, not a flat overlay.
  const screens=[];
  function screen(x,y,w,h,kind){
    const panel=meshBox(w+.06,h+.06,.07,edge,x,y,-1.00);add(panel);
    const ctxCanvas=document.createElement('canvas');ctxCanvas.width=512;ctxCanvas.height=384;const c=ctxCanvas.getContext('2d'),tex=new THREE.CanvasTexture(ctxCanvas);tex.encoding=THREE.sRGBEncoding;
    const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));face.position.set(x,y,-.959);add(face);const gloss=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:0xa4c9d2,transparent:true,opacity:.025,depthWrite:false}));gloss.position.set(x,y,-.952);add(gloss);
    for(let side of [-1,1])for(let j=0;j<5;j++){add(meshBox(.027,.014,.012,black,x+(j-2)*w/5,y+side*(h/2+.02),-.952));add(meshBox(.014,.023,.012,black,x+side*(w/2+.02),y+(j-2)*h/5,-.952));}
    screens.push({kind,c,tex,face});
  }
  screen(-.405,-.535,.40,.29,'flight');screen(.405,-.535,.40,.29,'engine');
  // Center pedestal with small illuminated buttons and standby instrument.
  add(meshBox(.24,.24,.08,black,0,-.56,-1.00));
  const dialTex=canvasTexture(256,256,(c,w,h)=>{c.fillStyle='#121e21';c.fillRect(0,0,w,h);c.strokeStyle='#d5e1d2';c.lineWidth=4;c.beginPath();c.arc(128,128,99,0,Math.PI*2);c.stroke();for(let i=0;i<36;i++){const a=i*Math.PI/18;c.beginPath();c.moveTo(128+83*Math.sin(a),128-83*Math.cos(a));c.lineTo(128+96*Math.sin(a),128-96*Math.cos(a));c.stroke();}c.fillStyle='#b2c5b8';c.font='bold 22px monospace';c.textAlign='center';c.fillText('STBY',128,80);c.fillText('ALT',128,175);});
  const dial=new THREE.Mesh(new THREE.CircleGeometry(.082,48),new THREE.MeshBasicMaterial({map:dialTex}));dial.position.set(0,-.535,-.95);add(dial);
  const needle=meshBox(.009,.065,.005,new THREE.MeshBasicMaterial({color:0xbdecc7}),0,-.51,-.945);add(needle);
  const rand=seedRandom(82);for(const side of [-1,1])for(let i=0;i<14;i++){const x=side*(.67+(i%3)*.075),z=-.9+Math.floor(i/3)*.14;const base=meshBox(.035,.016,.036,black,x,-.556,z);add(base);const sw=meshBox(.012,.035,.010,i%5===0?metal:switchMat,x,-.535,z);sw.rotation.x=(rand()-.5)*.65;add(sw);}
  for(let i=0;i<14;i++){const x=(i%7-3)*.027,y=-.665-Math.floor(i/7)*.025;add(meshBox(.019,.017,.008,i%5===0?switchMat:black,x,y,-.95));}
  for(let i=0;i<14;i++){const x=(i-6.5)*.135;const screw=new THREE.Mesh(new THREE.CircleGeometry(.008,12),metal);screw.position.set(x,-.44-Math.abs(x)*.022,-1.055);add(screw);}
  // Side controls, hardware, indicator strips and mechanical details.
  const amber=new THREE.MeshStandardMaterial({color:0xd4a653,emissive:0xb28325,emissiveIntensity:.35,roughness:.6});
  const red=new THREE.MeshStandardMaterial({color:0x9b3526,roughness:.52}),green=new THREE.MeshBasicMaterial({color:0x8effbc});
  for(const side of [-1,1]){
    for(let row=0;row<3;row++)for(let j=0;j<5;j++){
      let x=side*(.72+row*.082),z=-.84+j*.11;add(meshBox(.053,.018,.06,black,x,-.538,z));
      const knob=new THREE.Mesh(new THREE.CylinderGeometry(.019,.022,.025,12),j%3===0?edge:rubber);knob.position.set(x,-.515,z);add(knob);
      add(meshBox(.005,.008,.022,metal,x,-.495,z));
    }
    for(let j=0;j<5;j++){add(meshBox(.025,.013,.045,j===2?amber:black,side*.58,-.705+j*.034,-.946));}
    for(let i=0;i<6;i++){const x=side*(.68+i*.064);add(meshBox(.047,.020,.013,i%3===0?green:black,x,-.425,-1.07));}
  }
  const throttleGroup=new THREE.Group();throttleGroup.position.set(-.80,-.64,-.14);g.add(throttleGroup);
  add(meshBox(.27,.047,.43,black,-.80,-.61,-.14));
  const lever=new THREE.Group();throttleGroup.add(lever);
  const post=meshBox(.045,.22,.055,metal,0,.13,0);lever.add(post);
  const grip=meshBox(.195,.075,.11,rubber,.035,.24,0);lever.add(grip);
  for(let j=0;j<4;j++)lever.add(meshBox(.025,.011,.092,edge,-.027+j*.036,.281,0));
  lever.add(meshBox(.017,.025,.025,red,.12,.24,-.025));
  // Right-side flight grip, above side console. Tilt visibly as aircraft rates change.
  const stickPivot=new THREE.Group();stickPivot.position.set(.83,-.67,-.14);g.add(stickPivot);
  const stickStem=new THREE.Mesh(new THREE.CylinderGeometry(.028,.035,.20,12),metal);stickStem.position.y=.12;stickPivot.add(stickStem);
  const stickGrip=meshBox(.087,.145,.083,rubber,0,.27,0);stickPivot.add(stickGrip);
  stickPivot.add(meshBox(.065,.053,.096,black,.006,.34,-.008));stickPivot.add(meshBox(.026,.018,.015,red,.02,.37,.028));
  for(let j=0;j<3;j++)stickPivot.add(meshBox(.074,.008,.009,edge,0,.22+j*.027,.045));
  // Seat harness and deep side walls become visible with look-around controls.
  const seat=meshBox(.63,.92,.18,rubber,0,-.16,.77);add(seat);
  for(const x of [-.22,.22]){const strap=meshBox(.085,.70,.018,edge,x,-.11,.665);strap.rotation.z=x*.37;add(strap);}
  // HUD texture directly placed in cockpit 3D space; display black is transparent.
  const cv=document.createElement('canvas');cv.width=768;cv.height=576;const hctx=cv.getContext('2d'),htex=new THREE.CanvasTexture(cv);htex.encoding=THREE.sRGBEncoding;
  const hudMesh=new THREE.Mesh(new THREE.PlaneGeometry(.69,.518),new THREE.MeshBasicMaterial({map:htex,transparent:true,depthWrite:false,opacity:1,toneMapped:false}));hudMesh.position.set(0,-.04,-1.44);hudMesh.renderOrder=10;add(hudMesh);
  // Slight cockpit-specific lighting for materials without lighting the entire world.
  const fill=new THREE.PointLight(0xc7e2f0,.42,3);fill.position.set(0,.30,-.25);g.add(fill);
  function update(s){
    needle.rotation.z=-(s.y+root.FlightGeo.getDatum())*.0006;lever.rotation.x=(.5-s.throttle)*1.08;stickPivot.rotation.set(-P.clamp(s.omega.x,-1,1)*.20,0,P.clamp(s.omega.z,-2.5,2.5)*.13);
    const knots=Math.round(s.ias*1.94384),alt=Math.round((s.y+root.FlightGeo.getDatum())*3.28084),heading=(Math.round(s.heading*180/Math.PI)+360)%360;
    const h=hctx;h.clearRect(0,0,768,576);h.strokeStyle='#b6ffb0';h.fillStyle='#b6ffb0';h.shadowColor='rgba(2,29,8,.85)';h.shadowBlur=2;h.lineWidth=4.1;h.font='26px monospace';h.textAlign='center';
    const line=(x1,y1,x2,y2)=>{h.beginPath();h.moveTo(x1,y1);h.lineTo(x2,y2);h.stroke();};
    h.save();h.translate(384,266);h.rotate(s.bank);const pitchDeg=s.pitch*57.2958;for(let p=-40;p<=40;p+=5){const y=(pitchDeg-p)*10;if(Math.abs(y)>160)continue;let w=p===0?100:48;line(-w-17,y,-17,y);line(17,y,w+17,y);if(p%10===0){h.font='19px monospace';h.fillText(String(p),-w-34,y+6);h.fillText(String(p),w+34,y+6);}}h.restore();
    // Flight-path vector: where velocity really points, distinct from the nose.
    if(s.v>20){const vb=s.vel.clone().applyQuaternion(s.q.clone().invert());if(vb.z<0){const vx=384+clamp(vb.x/-vb.z,-.45,.45)*430,vy=266-clamp(vb.y/-vb.z,-.33,.33)*430;h.beginPath();h.arc(vx,vy,11,0,Math.PI*2);h.stroke();line(vx-24,vy,vx-11,vy);line(vx+11,vy,vx+24,vy);line(vx,vy-11,vx,vy-23);}}
    const nav=root.FlightNav.info(s);h.font='18px monospace';h.fillText('BASE '+nav.bearingText+' '+nav.distance.toFixed(1)+'KM',384,493);h.fillText(nav.turnText,384,518);
    h.lineWidth=3;line(338,266,371,266);line(397,266,430,266);line(371,266,384,276);line(384,276,397,266);
    h.strokeRect(78,244,106,48);h.strokeRect(584,244,106,48);h.font='31px monospace';h.fillText(knots,131,277);h.fillText(alt,637,277);
    h.font='22px monospace';h.fillText('SPD',131,232);h.fillText('ALT',637,232);h.strokeRect(337,42,94,38);h.font='28px monospace';h.fillText(String(heading).padStart(3,'0'),384,70);
    h.font='19px monospace';for(let i=-3;i<=3;i++){const x=384+i*57;line(x,89,x,100);if(i!==0)h.fillText(String(((heading+i*10+360)%360)).padStart(3,'0'),x,123);}
    h.font='22px monospace';h.fillText(s.gearPos>.999?'GEAR DOWN':s.gearPos<.001?'GEAR UP':'GEAR TRANSIT',384,429);if(s.brake)h.fillText('AIR BRAKE',384,459);h.fillText(s.load.toFixed(1)+' G',136,394);h.fillText('M '+s.mach.toFixed(2),136,424);if(s.stall){h.fillStyle='#ffc27b';h.fillText('STALL',384,393);}htex.needsUpdate=true;
    for(const {kind,c,tex} of screens){c.fillStyle='#0a1e1b';c.fillRect(0,0,512,384);c.strokeStyle='#649e76';c.lineWidth=2;c.strokeRect(9,9,494,365);c.fillStyle='#a8f5b7';c.font='bold 23px monospace';c.textAlign='left';c.fillText(kind==='flight'?'FLIGHT DATA':'ENGINE / FUEL',22,38);c.font='24px monospace';
      if(kind==='flight'){
        c.save();c.beginPath();c.rect(28,64,228,245);c.clip();c.translate(142,186);c.rotate(s.bank);c.translate(0,s.pitch*148);c.fillStyle='#385a6d';c.fillRect(-360,-350,720,350);c.fillStyle='#715a3b';c.fillRect(-360,0,720,350);c.strokeStyle='#f1edc9';c.lineWidth=3;c.beginPath();c.moveTo(-360,0);c.lineTo(360,0);c.stroke();c.restore();c.strokeStyle='#8fce9e';c.strokeRect(28,64,228,245);c.beginPath();c.moveTo(70,186);c.lineTo(125,186);c.lineTo(142,197);c.lineTo(159,186);c.lineTo(214,186);c.stroke();c.fillStyle='#9bebaf';c.fillText('IAS '+knots,277,89);c.fillText('ALT '+alt,277,139);c.fillText('VS '+Math.round(s.vs*197),277,189);c.fillText('HDG '+heading,277,239);c.fillText('BANK '+Math.round(s.bank*57.3),277,289);c.fillText(s.ground?'GROUND':'AIRBORNE',28,346);
      }else{
        const vals=[['THRUST',s.throttle],['FUEL',s.fuel],['LOAD',Math.min(1,Math.abs(s.load)/8)]];
        vals.forEach(([label,val],i)=>{const y=78+i*83;c.fillStyle='#a8f5b7';c.fillText(label,24,y);c.fillText(Math.round(val*100)+'%',355,y);c.strokeStyle='#5c8767';c.strokeRect(23,y+13,466,23);c.fillStyle=i===0&&val>.82?'#e9af69':'#7dce94';c.fillRect(26,y+16,460*clamp(val,0,1),17);});
        c.fillStyle=s.throttle>.82?'#e9af69':'#a8f5b7';c.fillText(s.throttle>.82?'AFTERBURNER':'NORMAL POWER',24,349);
      }tex.needsUpdate=true;}
  }
  // The licensed shell is loaded separately and replaces the placeholder
  // only after its geometry is available. Live instrument canvases are retained.
  // Independent live center instruments, not a black empty panel.
  const aux=document.createElement('canvas');aux.width=512;aux.height=512;const ac=aux.getContext('2d'),at=new THREE.CanvasTexture(aux);at.encoding=THREE.sRGBEncoding;
  const auxGroup=new THREE.Group(),auxMat=new THREE.MeshBasicMaterial({map:at,toneMapped:false});
  const auxFace=new THREE.Mesh(new THREE.PlaneGeometry(.151,.174),auxMat);auxFace.position.set(0,-.41,-.572);auxFace.rotation.x=.30;auxGroup.add(auxFace);
  const dedCv=document.createElement('canvas');dedCv.width=512;dedCv.height=160;const dc=dedCv.getContext('2d'),dt=new THREE.CanvasTexture(dedCv);dt.encoding=THREE.sRGBEncoding;
  const liveDed=new THREE.Mesh(new THREE.PlaneGeometry(.107,.045),new THREE.MeshBasicMaterial({map:dt,toneMapped:false}));liveDed.position.set(.181,-.213,-.574);auxGroup.add(liveDed);
  function drawAux(s){ac.fillStyle='#181c1c';ac.fillRect(0,0,512,512);
    function dial(cx,cy,r,label,value,max,unit){ac.fillStyle='#090c0e';ac.strokeStyle='#858d87';ac.lineWidth=5;ac.beginPath();ac.arc(cx,cy,r,0,Math.PI*2);ac.fill();ac.stroke();for(let i=0;i<=10;i++){const a=(-140+i*28)*Math.PI/180;ac.beginPath();ac.moveTo(cx+Math.sin(a)*(r-18),cy-Math.cos(a)*(r-18));ac.lineTo(cx+Math.sin(a)*(r-5),cy-Math.cos(a)*(r-5));ac.stroke();}ac.textAlign='center';ac.fillStyle='#d5ded6';ac.font='bold 20px monospace';ac.fillText(label,cx,cy-r*.31);ac.font='20px monospace';ac.fillText(Math.round(value)+' '+unit,cx,cy+r*.52);let a=(-140+280*clamp(value/max,0,1))*Math.PI/180;ac.strokeStyle='#edeee1';ac.lineWidth=5;ac.beginPath();ac.moveTo(cx,cy);ac.lineTo(cx+Math.sin(a)*(r-20),cy-Math.cos(a)*(r-20));ac.stroke();}
    dial(130,130,112,'IAS',s.ias*1.94384,700,'KT');dial(382,130,112,'ALT',(s.y+root.FlightGeo.getDatum())*3.28084,20000,'FT');
    ac.save();ac.beginPath();ac.arc(130,380,110,0,Math.PI*2);ac.clip();ac.translate(130,380);ac.rotate(s.bank);ac.translate(0,s.pitch*190);ac.fillStyle='#466b8c';ac.fillRect(-350,-350,700,350);ac.fillStyle='#846446';ac.fillRect(-350,0,700,350);ac.strokeStyle='#e4e7db';ac.lineWidth=5;ac.beginPath();ac.moveTo(-260,0);ac.lineTo(260,0);ac.stroke();ac.restore();ac.strokeStyle='#858d87';ac.beginPath();ac.arc(130,380,110,0,Math.PI*2);ac.stroke();ac.strokeStyle='#dfc277';ac.beginPath();ac.moveTo(65,380);ac.lineTo(115,380);ac.lineTo(130,390);ac.lineTo(145,380);ac.lineTo(195,380);ac.stroke();
    dial(382,380,112,'FUEL',s.fuel*100,100,'%');at.needsUpdate=true;
    dc.fillStyle='#061711';dc.fillRect(0,0,512,160);dc.fillStyle='#a9ef98';dc.font='25px monospace';dc.textAlign='left';dc.fillText('NAV  STPT 01  CBA',10,32);dc.fillText('HDG '+String(Math.round((s.heading*180/Math.PI+360)%360)).padStart(3,'0')+'   M '+s.mach.toFixed(2),10,72);dc.fillText('FUEL '+Math.round(s.fuel*100)+'%   '+(s.gear?'DN':'UP'),10,112);dt.needsUpdate=true;
  }
  let real=false,requested=true,model=null;
  const originals=g.children.slice();
  const initial=new Map(originals.map(o=>[o,{visible:o.visible,position:o.position.clone(),scale:o.scale.clone(),rotation:o.rotation.clone()}]));
  function setReal(on){requested=!!on;if(!model)return;real=requested;auxGroup.visible=real;
   for(const o of originals){const a=initial.get(o);o.visible=real?false:a.visible;o.position.copy(a.position);o.scale.copy(a.scale);o.rotation.copy(a.rotation);}
   model.group.visible=real;
   if(real){
     canopy.visible=true;canopy.scale.setScalar(.55);canopy.position.y=-.045;
     hudMesh.visible=true;hudMesh.scale.setScalar(.47);hudMesh.position.set(0,-.038,-.63);
     for(let i=0;i<screens.length;i++){const face=screens[i].face;face.visible=true;face.scale.set(.29,.38,1);face.position.set(i===0?-.157:.157,-.3779,-.635);face.rotation.x=.241;}
     fill.visible=true;fill.position.set(0,.28,-.12);fill.intensity=.62;model.gripPivot.visible=true;
   }else fill.intensity=.42;
   const e=document.getElementById('cockpit-status');if(e)e.textContent=real?'Cabina FlightGear 3D · instrumentos en vivo':'Cabina original';
  }
  root.FlightGearCockpit.load(THREE).then(m=>{model=m;g.add(m.group);g.add(auxGroup);setReal(requested);const e=document.getElementById('cockpit-status');if(e)e.dataset.triangles=String(m.triangles);}).catch(e=>{console.warn('Detailed cockpit unavailable:',e);const p=document.getElementById('cockpit-status');if(p)p.textContent='Cabina original · modelo no disponible';});
  return {group:g,update(s){update(s);if(real){drawAux(s);if(model?.gripPivot){model.gripPivot.rotation.x=clamp(s.omega.x,-1,1)*.04;model.gripPivot.rotation.z=clamp(s.omega.z,-2,2)*.035;}}},setReal,isReal:()=>real};
}
function create(container){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x9db7c6);scene.fog=new THREE.FogExp2(0x91adbf,.000058);scene.environment=makeEnvironment();
  const airframe=new THREE.Group();scene.add(airframe);const camera=new THREE.PerspectiveCamera(57,innerWidth/innerHeight,.035,95000);airframe.add(camera);
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});let renderQuality=1,autoQuality=true,autoRatio=1,autoLast=0,autoSamples=[],autoLevel=1;function pixelRatio(){const q=autoQuality?autoRatio:renderQuality;const budget=q<.9?1152000:q>1?3500000:2073600;return Math.min(q,Math.sqrt(budget/Math.max(1,innerWidth*innerHeight)));}renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;container.appendChild(renderer.domElement);
  const hemi=new THREE.HemisphereLight(0xc7dafa,0x766b52,.95);scene.add(hemi);
  const light=new THREE.DirectionalLight(0xffecd3,1.82);light.position.copy(root.FlightWorld.sunDir.clone().multiplyScalar(10000));scene.add(light);
  const world=root.FlightWorld.create(scene),weather=root.FlightWeather.create(scene);world.setCloudShadow(weather.getShadow());
  const asphalt=noiseTexture('asphalt');asphalt.repeat.set(7,260);const runwayMat=new THREE.MeshStandardMaterial({color:0x2f3335,map:asphalt,bumpMap:asphalt,bumpScale:.004,roughness:.98});
  function flat(w,l,x,z,mat,y=.14){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);scene.add(m);return m;}
  flat(60,3300,0,-1020,runwayMat);const paint=new THREE.MeshStandardMaterial({color:0xe2e1d5,roughness:1});for(let z=480;z>-2620;z-=72)flat(1.25,34,0,z,paint,.18);for(const x of [-28,28])flat(.8,3260,x,-1020,paint,.18);for(const z of [550,-2600])for(let i=0;i<10;i++)flat(2.7,36,-24.3+i*5.4,z,paint,.2);
  // Painted runway numbers, rubber tracks and approach/touchdown zone detail.
  for(const [z,label,turn] of [[480,'36',false],[-2520,'18',true]]){
    const tex=canvasTexture(256,256,c=>{c.clearRect(0,0,256,256);c.fillStyle='#e7e7dd';c.font='bold 172px sans-serif';c.textAlign='center';c.fillText(label,128,191);});
    const mark=flat(24,30,0,z,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.93}),.205);if(turn)mark.rotation.z=Math.PI;
  }
  for(const side of [-1,1])for(const z of [350,210,70,-2420,-2280,-2140])flat(3.2,25,side*11,z,paint,.185);
  const rubberMat=new THREE.MeshStandardMaterial({color:0x22282a,transparent:true,opacity:.28,depthWrite:false,roughness:.96});
  for(const side of [-1,1])for(const z of [300,-2350])for(let j=0;j<4;j++)flat(.42+j*.09,140+j*28,side*(3.9+j*.31),z-j*14,rubberMat,.17+j*.001);
  const shoulder=new THREE.MeshStandardMaterial({color:0x59564a,map:asphalt,roughness:1});for(const x of [-35,35])flat(9,3300,x,-1020,shoulder,.11);const joint=new THREE.MeshStandardMaterial({color:0x222628,transparent:true,opacity:.20,depthWrite:false});for(let z=600;z>-2670;z-=28)flat(59,.13,0,z,joint,.16);const tx=new THREE.MeshStandardMaterial({color:0x505153,roughness:.95});flat(22,1680,113,-320,tx);flat(112,114,81,300,tx);flat(150,125,190,300,tx);
  const yellow=new THREE.MeshStandardMaterial({color:0xd9a94e});flat(.7,1650,113,-320,yellow,.18);flat(82,.7,69,300,yellow,.18);
  const lightMat=new THREE.MeshBasicMaterial({color:0xece8bb});const runwayLights=new THREE.InstancedMesh(new THREE.BoxGeometry(.5,.24,.5),lightMat,112);let n=0;const dummy=new THREE.Object3D();for(const x of [-31,31])for(let j=0;j<56;j++){dummy.position.set(x,.22,600-j*59);dummy.updateMatrix();runwayLights.setMatrixAt(n++,dummy.matrix);}scene.add(runwayLights);
  const hangarMat=new THREE.MeshStandardMaterial({color:0x8b9293,roughness:.82}),roofMat=new THREE.MeshStandardMaterial({color:0x545d5e,roughness:.8}),glassMat=new THREE.MeshStandardMaterial({color:0x304854,roughness:.25,metalness:.15}),doorMat=new THREE.MeshStandardMaterial({color:0x626b69,roughness:.82});
  for(let j=0;j<6;j++){let z=200-j*100,x=208;scene.add(meshBox(40,11,36,hangarMat,x,5.5,z));const roof=new THREE.Mesh(new THREE.CylinderGeometry(27,27,36,3,1,false,Math.PI/2),roofMat);roof.rotation.x=Math.PI/2;roof.scale.set(1,.73,.26);roof.position.set(x,12,z);scene.add(roof);scene.add(meshBox(.25,8,24,doorMat,x-20.2,4.2,z));for(let k=0;k<5;k++)scene.add(meshBox(.28,1.3,3,glassMat,x-20.5,9,z-9+k*4.5));}
  scene.add(meshBox(8,24,8,hangarMat,160,12,400));scene.add(meshBox(15,5,15,glassMat,160,24,400));scene.add(meshBox(16,1,16,roofMat,160,27,400));
  // Additional close range scale references: parked service vehicles, signage and boundary posts.
  const vehicleMat=new THREE.MeshStandardMaterial({color:0xded5b6,roughness:.63,metalness:.25}),vehicleGlass=new THREE.MeshStandardMaterial({color:0x435e70,roughness:.2,metalness:.36}),wheelMat=new THREE.MeshStandardMaterial({color:0x1d2426,roughness:.95});
  for(let i=0;i<9;i++){
    const x=91+(i%3)*15,z=285-Math.floor(i/3)*19;
    scene.add(meshBox(2.4,1.25,5.2,vehicleMat,x,1.1,z));scene.add(meshBox(2.14,1.07,1.96,vehicleGlass,x,2.00,z-1.15));
    for(const a of [-1,1])for(const b of [-1,1]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.32,14),wheelMat);wheel.rotation.z=Math.PI/2;wheel.position.set(x+a*1.14,.48,z+b*1.58);scene.add(wheel);}
  }
  const signMat=new THREE.MeshStandardMaterial({color:0xe5ba42,roughness:.85}),signText=canvasTexture(256,96,c=>{c.fillStyle='#e4b83e';c.fillRect(0,0,256,96);c.fillStyle='#202521';c.font='bold 65px sans-serif';c.textAlign='center';c.fillText('A  →',128,72);});
  for(let z=500;z>-2200;z-=450){scene.add(meshBox(2.9,.86,.16,signMat,36,.72,z));const face=new THREE.Mesh(new THREE.PlaneGeometry(2.75,.77),new THREE.MeshBasicMaterial({map:signText}));face.position.set(36,.72,z+.085);scene.add(face);}
  // Repeated real-scale edge lights, fixed to the runway (not screen-space speed streaks).
  const lightPosts=[],lightDummy=new THREE.Object3D();
  for(let z=580;z>-2680;z-=58)for(const x of [-31,31])lightPosts.push([x,z]);
  const baseLights=new THREE.InstancedMesh(new THREE.CylinderGeometry(.15,.24,.42,8),new THREE.MeshStandardMaterial({color:0x6c7473,roughness:.72}),lightPosts.length);
  const lenses=new THREE.InstancedMesh(new THREE.SphereGeometry(.14,8,5),new THREE.MeshBasicMaterial({color:0xffeac0}),lightPosts.length);
  lightPosts.forEach(([x,z],i)=>{lightDummy.position.set(x,.24,z);lightDummy.updateMatrix();baseLights.setMatrixAt(i,lightDummy.matrix);lightDummy.position.y=.52;lightDummy.updateMatrix();lenses.setMatrixAt(i,lightDummy.matrix);});scene.add(baseLights,lenses);
  const cockpit=createCockpit(airframe),jet=root.FlightAircraft.create();airframe.add(jet.group);
const beacon=new THREE.Group();scene.add(beacon);const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.016,8,80),new THREE.MeshBasicMaterial({color:0x87e5ed,transparent:true,opacity:.48,depthWrite:false}));beacon.add(ring);
const challengeJet=root.FlightAircraft.create();scene.add(challengeJet.group);challengeJet.group.visible=false;const previewRings=[0,1].map(()=>{const o=new THREE.Mesh(new THREE.TorusGeometry(1,.009,8,64),new THREE.MeshBasicMaterial({color:0xb5bdc4,transparent:true,opacity:.28,depthWrite:false}));scene.add(o);return o;});const traffic=[0,1].map(i=>{const a=root.FlightAircraft.create();scene.add(a.group);return a;});
function missionVisual(m,s,now){const g=root.FlightMission.guidance(m,s);beacon.visible=g?.type==='gate';if(beacon.visible){beacon.position.set(g.x,g.y,g.z);beacon.lookAt(s.x,s.y,s.z);ring.scale.setScalar(g.r);}const lead=root.FlightMission.leader(m)||root.FlightMission.rival(m);challengeJet.group.visible=!!lead&&!lead.finished&&m?.status==='active';if(challengeJet.group.visible){challengeJet.group.position.set(lead.x,lead.y,lead.z);challengeJet.group.rotation.set(0,-lead.heading,0,'YXZ');challengeJet.update({...s,ground:false,gearPos:0,throttle:.65},now);}previewRings.forEach((o,i)=>{const a=m?.kind==='race'&&m.status==='active'?m.stages[m.index+i+1]:null;o.visible=!!a;if(a){o.position.set(a.x,a.y,a.z);o.lookAt(s.x,s.y,s.z);o.scale.setScalar(a.r);}});
traffic.forEach((a,i)=>{const t=s.elapsed*.014+i*Math.PI,rad=6200+i*1600,x=rad*Math.cos(t)-3700,z=rad*Math.sin(t)-6900,y=Math.max(P.terrain(x,z)+650,2200+i*350);a.group.position.set(x,y,z);a.group.rotation.set(0,-Math.atan2(-Math.sin(t),-Math.cos(t)),.12,'YXZ');a.update({...s,ground:false,gearPos:0,throttle:.57},now);});}
  let terrainState={compatible:false,automatic:false};
  let hudLast=0,view='cockpit',lookYaw=0,lookPitch=0,actualYaw=0,actualPitch=0,previous=0,headYaw=0,headPitch=0;
  function toggleView(){view=view==='cockpit'?'chase':'cockpit';centerView();return view;}
  function centerView(){lookYaw=lookPitch=0;headYaw=headPitch=0;}
  function headLook(p){headYaw=p?.valid?p.yaw:0;headPitch=p?.valid?p.pitch:0;}
  function lookBy(yaw,pitch){lookYaw=clamp(lookYaw+yaw,-2.45,2.45);lookPitch=clamp(lookPitch+pitch,-.9,.9);}
  function render(s,now,shake){
    const dt=Math.min(.1,Math.max(0,(now-(previous||now))/1000));previous=now;
    airframe.position.set(s.x,s.y,s.z);airframe.quaternion.copy(s.q);world.update(s);missionVisual(s.mission,s,now);
    cockpit.group.visible=view==='cockpit';jet.group.visible=view==='chase';jet.update(s,now);
    actualYaw=P.approach(actualYaw,clamp(lookYaw+(view==='cockpit'?headYaw:0),-2.45,2.45),12,dt);actualPitch=P.approach(actualPitch,clamp(lookPitch+(view==='cockpit'?headPitch:0),-.9,.9),12,dt);
    // No constant vertical shake in normal flight. Optional low-amplitude stall buffet only.
    const bump=shake&&s.stall?Math.sin(now*.021)*.0014*Math.min(1,s.v/90):0;
    if(view==='chase'){camera.position.set(0,3.4,15.5);camera.rotation.set(-.16+actualPitch,actualYaw,0,'YXZ');}
    else {camera.position.set(0,bump,0);camera.rotation.set(actualPitch+bump+(cockpit.isReal()?-.12:0),actualYaw,0,'YXZ');}
    airframe.updateMatrixWorld(true);camera.updateMatrixWorld(true);world.updateTrees(camera);const atm=weather.update(s,camera);world.setCloudShadow(weather.getShadow(),atm.dx,atm.dz);
    if(now-hudLast>55){cockpit.update(s);hudLast=now;}renderer.render(scene,camera);const target=root.FlightMission.guidance(s.mission,s),indicator=document.getElementById('target-pointer');if(indicator){const valid=target&&(target.type==='gate'||target.type==='formation');indicator.classList.toggle('hide',!valid);if(valid){const v=new THREE.Vector3(target.x,target.y,target.z),local=v.clone().applyMatrix4(camera.matrixWorldInverse),p=v.project(camera);let x=p.x,y=p.y;if(local.z>=0){x=local.x>=0?1:-1;y=0;}const off=local.z>=0||Math.abs(x)>.88||Math.abs(y)>.80;indicator.style.left=(50+Math.max(-.88,Math.min(.88,x))*50)+'%';indicator.style.top=(50-Math.max(-.80,Math.min(.80,y))*50)+'%';indicator.textContent=(off?(x>0?'▶ ':'◀ '):'◇ ')+Math.round(target.distance)+' m';}}terrainState=world.checkRenderer(renderer);
  }
  function adapt(frameMs,now,active){
    if(!autoQuality||!active||!Number.isFinite(frameMs)||frameMs<=0){autoSamples=[];autoLast=now;return;}
    autoSamples.push(Math.min(frameMs,500));if(now-autoLast<1500||autoSamples.length<5)return;
    const sorted=autoSamples.sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length*.5)];autoSamples=[];autoLast=now;
    const next=clamp(autoRatio+(median>38?-.18:median>20.5?-.09:median<15.8?.035:0),.50,1);
    if(Math.abs(next-autoRatio)<.001)return;autoRatio=next;
    const level=autoRatio<.65?.55:autoRatio<.82?.75:1;if(level!==autoLevel){autoLevel=level;world.setQuality(level);weather.setQuality(level);}resize();
  }
  function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);}
  window.addEventListener('resize',resize);
  return {ready:world.ready,render,toggleView,centerView,lookBy,headLook,adapt,setCockpit(on){cockpit.setReal(on);},setLight(mode){const sunset=mode==='sunset';root.FlightWorld.sunDir.set(sunset?-.83:-.58,sunset?.19:.53,sunset?-.52:-.62).normalize();light.position.copy(root.FlightWorld.sunDir.clone().multiplyScalar(10000));light.color.set(sunset?0xffb273:0xffecd3);light.intensity=sunset?1.45:1.82;hemi.intensity=sunset?.54:.78;renderer.toneMappingExposure=sunset?.95:1.04;weather.setMode(document.getElementById('weather').value);},renderScale:()=>pixelRatio(),getView:()=>view,getTerrainState:()=>terrainState,compatibility(on){world.setCompatibility(on);},weather(m){weather.setMode(m);world.setCloudShadow(weather.getShadow());},fov(n){camera.fov=P.clamp(n,12,85);camera.updateProjectionMatrix();},quality(n){autoQuality=n==='auto';autoRatio=1;autoLevel=1;autoSamples=[];renderQuality=autoQuality?1:Number(n);world.setQuality(renderQuality);weather.setQuality(renderQuality);resize();},renderer};
}
root.FlightScene={create};
})(window);
