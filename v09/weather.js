/* World-anchored raymarched volumetric clouds, atmospheric sky and cloud shadow field. */
(function(root){
'use strict';
const THREE=root.THREE,P=root.FlightPhysics;
const sunDir=root.FlightWorld.sunDir;
function rand(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function makeNoise(){
  // A 32×32×32 scalar noise volume packed into a 256×128 RGBA WebGL1-compatible atlas.
  const N=32,W=N*8,H=N*4,data=new Uint8Array(W*H*4);
  function hash(x,y,z){const n=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return n-Math.floor(n);}
  function sample(x,y,z,f){const a=x*f,b=y*f,c=z*f,i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
    const sm=t=>t*t*(3-2*t),u=sm(a-i),v=sm(b-j),w=sm(c-k),lerp=(x,y,t)=>x+(y-x)*t;
    const h=(x,y,z)=>hash((x%f+f)%f,(y%f+f)%f,(z%f+f)%f);
    return lerp(lerp(lerp(h(i,j,k),h(i+1,j,k),u),lerp(h(i,j+1,k),h(i+1,j+1,k),u),v),lerp(lerp(h(i,j,k+1),h(i+1,j,k+1),u),lerp(h(i,j+1,k+1),h(i+1,j+1,k+1),u),v),w);
  }
  for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){let n=.55*sample(x/31,y/31,z/31,4)+.28*sample(x/31,y/31,z/31,8)+.17*sample(x/31,y/31,z/31,16);
    const i=((Math.floor(z/8)*N+y)*W+(z%8)*N+x)*4;data[i]=data[i+1]=data[i+2]=Math.round(255*n);data[i+3]=255;}
  const tex=new THREE.DataTexture(data,W,H,THREE.RGBAFormat);tex.magFilter=tex.minFilter=THREE.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
function sky(scene){
  const uniforms={sunDir:{value:sunDir},uTime:{value:0},eye:{value:new THREE.Vector3()},cover:{value:1.0}};
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms,vertexShader:`
    varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
  `,fragmentShader:`
    uniform vec3 sunDir,eye;uniform float uTime,cover;varying vec3 direction;
    float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
    float fractal(vec2 p){return n(p)*.53+n(p*2.03+18.0)*.27+n(p*4.1-7.0)*.14+n(p*8.3)*.06;}
    void main(){vec3 d=normalize(direction);float ey=max(0.0,d.y);float horizon=exp(-ey*5.8);
      vec3 zenith=vec3(.018,.085,.24),air=vec3(.32,.48,.60);
      vec3 color=mix(zenith,air,horizon*.88);
      float altitude=clamp(eye.y/15000.0,0.0,1.0);color=mix(color,color*vec3(.58,.72,.92),altitude*.7);
      if(d.y<0.0)color=mix(air,vec3(.19,.28,.32),min(1.0,-d.y*2.8));
      float sd=max(0.0,dot(d,sunDir));
      color+=vec3(.36,.23,.10)*pow(sd,9.0)*.58+vec3(1.,.82,.50)*pow(sd,160.0)*.85+vec3(3.1,2.65,1.7)*smoothstep(.99972,.99986,sd);
      // High thin cirrus at fixed world altitude, distinct from nearby volume clouds.
      if(d.y>.07&&eye.y<8400.0){vec2 p=(eye.xz+d.xz*(8400.0-eye.y)/d.y-vec2(uTime*7.,-uTime*2.))/6500.0;
        vec2 r=mat2(.91,-.42,.42,.91)*p;float cloud=fractal(r*vec2(.8,4.0)+vec2(6.,3.));
        float c=smoothstep(.60,.79,cloud)*smoothstep(.08,.34,d.y)*.19*cover;
        color=mix(color,vec3(.80,.86,.90),c);
      }
      gl_FragColor=vec4(color,1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }
  `});
  const dome=new THREE.Mesh(new THREE.SphereGeometry(54000,40,24),mat);dome.frustumCulled=false;dome.renderOrder=-10;scene.add(dome);
  return {dome,uniforms};
}
const cloudVertex=`
  varying vec3 localP;void main(){localP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const cloudFragment=`
  uniform sampler2D volumeNoise;uniform vec3 cameraLocal,sunLocal,sunDir;uniform float seed,alphaMul,uSteps,distant;
  varying vec3 localP;
  float sliceNoise(vec2 p,float z){
    vec2 tile=vec2(mod(z,8.0),floor(z/8.0));
    return texture2D(volumeNoise,(tile*32.0+p*31.0+0.5)/vec2(256.0,128.0)).r;
  }
  float noise3(vec3 p){p=fract(p);float zz=p.z*31.0;float z=floor(zz);return mix(sliceNoise(p.xy,z),sliceNoise(p.xy,min(31.0,z+1.0)),fract(zz));}
  float lobe(vec3 p,vec3 c,vec3 r){return 1.0-length((p-c)/r);}
  float form(vec3 p){
    float a=lobe(p,vec3(-.35,-.22,-.04),vec3(.59,.57,.67));
    a=max(a,lobe(p,vec3(.21,-.17,.08),vec3(.70,.57,.68)));
    a=max(a,lobe(p,vec3(-.1,.26,-.13),vec3(.53,.65,.55)));
    a=max(a,lobe(p,vec3(.39,.20,.13),vec3(.40,.53,.48)));
    a=max(a,lobe(p,vec3(-.58,.04,.17),vec3(.37,.44,.45)));
    return a;
  }
  float density(vec3 p){float a=form(p);
    float v=(noise3(p*.43+seed)-.50)*.70+(noise3(p*1.19+seed*1.8)-.50)*.52+(noise3(p*2.55+seed*.73)-.5)*.26;
    float edge=1.0-max(abs(p.x),max(abs(p.y),abs(p.z)));
    return smoothstep(-.105,.21,a+v)*smoothstep(0.0,.14,edge);
  }
  void main(){
    vec3 rd=normalize(localP-cameraLocal);
    vec3 inv=1.0/(rd+vec3(.000001));
    vec3 t0=(-vec3(1.)-cameraLocal)*inv,t1=(vec3(1.)-cameraLocal)*inv;
    vec3 ta=min(t0,t1),tb=max(t0,t1);
    float nearT=max(0.0,max(ta.x,max(ta.y,ta.z))),farT=min(tb.x,min(tb.y,tb.z));
    if(farT<=nearT)discard;
    float stepLen=(farT-nearT)/uSteps;
    float a=0.0;vec3 color=vec3(0.);
    float sunFacing=max(0.0,dot(rd,sunLocal));
    for(int i=0;i<44;i++){
      if(float(i)>=uSteps||a>.985)break;
      vec3 p=cameraLocal+rd*(nearT+(float(i)+.5)*stepLen);
      float den=density(p);if(den>.008){
        vec3 sunSample=p+sunLocal*.27;float shade=smoothstep(-.10,.23,form(sunSample)+(noise3(sunSample*.43+seed)-.5)*.70);float lit=clamp(.41+(den-shade)*1.50+p.y*.32-shade*.15,.08,1.);
        vec3 c=mix(vec3(.105,.16,.235),vec3(.95,.90,.82),lit);
        c+=vec3(.16,.12,.06)*pow(sunFacing,6.0)*(1.0-den);
        float part=1.0-exp(-den*stepLen*4.0);
        color+=(1.0-a)*part*c;
        a+=(1.0-a)*part;
      }
    }
    if(a<.003)discard;
    vec3 col=color/max(a,.001);
    col=mix(col,vec3(.34,.48,.61),distant*.52);
    gl_FragColor=vec4(col,a*alphaMul);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`;
function create(scene){
  const sk=sky(scene),volumeNoise=makeNoise(),clouds=[],r=rand(1784),geo=new THREE.BoxGeometry(2,2,2),origin=new THREE.Vector3();
  function put(x,y,z,sx,sy,sz,extra=false){
    const uniforms={volumeNoise:{value:volumeNoise},cameraLocal:{value:new THREE.Vector3()},sunLocal:{value:new THREE.Vector3(sunDir.x/sx,sunDir.y/sy,sunDir.z/sz).normalize()},sunDir:{value:sunDir},seed:{value:r()*4.},alphaMul:{value:.97},uSteps:{value:26},distant:{value:0}};
    const mat=new THREE.ShaderMaterial({uniforms,vertexShader:cloudVertex,fragmentShader:cloudFragment,side:THREE.FrontSide,transparent:true,depthWrite:false,depthTest:true});
    const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.renderOrder=1;scene.add(mesh);
    clouds.push({mesh,mat,x,y,z,sx,sy,sz,extra,inside:false});
  }
  // Deliberately compose near and distant layers around runway, free flight and aerobatics.
  put(-1280,1230,-2300,1050,470,690);put(970,1770,-4250,1370,690,940);put(-140,2100,-8050,1140,670,1000);
  put(2700,1380,1250,1300,480,700);put(-2800,2200,-5550,1150,650,930);put(-2100,3150,1000,1750,730,1000);
  put(3000,2900,-3500,1500,780,1100);put(1100,4200,-6900,1600,800,1150);
  for(let i=0;i<22;i++){const a=r()*Math.PI*2,rad=6500+r()*20000,x=Math.cos(a)*rad,z=Math.sin(a)*rad;let sx=750+r()*1400,sy=300+r()*850,sz=650+r()*1250;
    const y=(i%4===0?2800:1300)+r()*1550;put(x,y,z,sx,sy,sz);}
  // Optional denser visual cloud deck.
  for(let i=0;i<12;i++){const a=i/12*6.283,rad=3500+r()*7500;put(Math.cos(a)*rad,1850+r()*550,Math.sin(a)*rad,1300+r()*850,430+r()*450,1250+r()*850,true);}
  let mode='scattered',quality=1,shadow;
  function shadowTexture(){
    const N=256,data=new Uint8Array(N*N*4);data.fill(255);
    if(mode!=='clear')for(const c of clouds){if(c.extra&&mode!=='dense')continue;const gx=(c.x-sunDir.x*c.y/sunDir.y+32000)/64000*N,gz=(c.z-sunDir.z*c.y/sunDir.y+32000)/64000*N,rx=c.sx*1.25/64000*N,rz=c.sz*1.25/64000*N;
      for(let y=Math.max(0,Math.floor(gz-rz));y<Math.min(N,Math.ceil(gz+rz));y++)for(let x=Math.max(0,Math.floor(gx-rx));x<Math.min(N,Math.ceil(gx+rx));x++){
        const d=((x-gx)/rx)**2+((y-gz)/rz)**2;if(d>=1)continue;const i=(y*N+x)*4,v=Math.round(255*(1-.43*(1-d)**1.5));data[i]=data[i+1]=data[i+2]=Math.min(data[i],v);}
    }
    const t=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;if(shadow)shadow.dispose();shadow=t;return t;
  }
  function setMode(m){mode=['clear','scattered','dense'].includes(m)?m:'scattered';sk.uniforms.cover.value=mode==='clear'?.3:mode==='dense'?1.3:1;return shadowTexture();}
  function setQuality(n){quality=n;}
  function update(s,camera){
    const t=s.elapsed||0,dx=t*3.6,dz=-t*1.7;
    camera.getWorldPosition(origin);sk.dome.position.copy(origin);sk.uniforms.eye.value.copy(origin);sk.uniforms.uTime.value=t;
    let insideAny=false;
    for(const c of clouds){
      c.mesh.position.set(c.x+dx,c.y,c.z+dz);
      const d=c.mesh.position.distanceTo(origin);
      c.mesh.visible=mode!=='clear'&&(!c.extra||mode==='dense')&&d<28500;
      if(!c.mesh.visible)continue;
      const cam=c.mat.uniforms.cameraLocal.value.set((origin.x-c.mesh.position.x)/c.sx,(origin.y-c.y)/c.sy,(origin.z-c.mesh.position.z)/c.sz);
      const inside=Math.max(Math.abs(cam.x),Math.abs(cam.y),Math.abs(cam.z))<1.0;
      if(inside!==c.inside){c.inside=inside;c.mat.side=inside?THREE.BackSide:THREE.FrontSide;c.mat.needsUpdate=true;}
      c.mat.uniforms.uSteps.value=quality<.65?(d>9000?7:12):quality<.9?(d>9000?12:18):quality>1?(d>12500?20:36):(d>11000?16:26);
      c.mat.uniforms.distant.value=P.clamp((d-4000)/27000,0,1);insideAny=insideAny||inside;
    }
    return {dx,dz,inside:insideAny};
  }
  setMode('scattered');
  return {update,setQuality,setMode,getShadow:()=>shadow,clouds};
}
root.FlightWeather={create};
})(window);
