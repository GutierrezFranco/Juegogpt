import ctypes as C, ctypes.util, os, json
from pathlib import Path
import sys
es3='--webgl2' in sys.argv
if es3: sys.argv.remove('--webgl2')
os.environ['EGL_PLATFORM']='surfaceless'
E=C.CDLL('libEGL.so.1'); G=C.CDLL('libGLESv2.so.2')
I=C.c_int; U=C.c_uint; V=C.c_void_p; F=C.c_float; S=C.c_char_p
def func(lib,n,r,a):
 f=getattr(lib,n);f.restype=r;f.argtypes=a;return f
D=func(E,'eglGetDisplay',V,[V])(None)
major,minor=I(),I()
assert func(E,'eglInitialize',U,[V,C.POINTER(I),C.POINTER(I)])(D,C.byref(major),C.byref(minor)), 'EGL init failed'
assert func(E,'eglBindAPI',U,[U])(0x30A0)
attrs=(I*17)(0x3033,1,0x3040,0x40 if es3 else 4,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,0x3026,0,0x3038)
config=V();num=I();assert func(E,'eglChooseConfig',U,[V,C.POINTER(I),C.POINTER(V),I,C.POINTER(I)])(D,attrs,C.byref(config),1,C.byref(num)) and num.value
size=(I*5)(0x3057,960,0x3056,540,0x3038)
surface=func(E,'eglCreatePbufferSurface',V,[V,V,C.POINTER(I)])(D,config,size)
ctx=func(E,'eglCreateContext',V,[V,V,V,C.POINTER(I)])(D,config,None,(I*3)(0x3098,3 if es3 else 2,0x3038))
assert func(E,'eglMakeCurrent',U,[V,V,V,V])(D,surface,surface,ctx)
print('GLES renderer:',func(G,'glGetString',S,[U])(0x1F01).decode())
glCreateShader=func(G,'glCreateShader',U,[U]); glShaderSource=func(G,'glShaderSource',None,[U,I,C.POINTER(S),C.POINTER(I)]);glCompileShader=func(G,'glCompileShader',None,[U]); getShader=func(G,'glGetShaderiv',None,[U,U,C.POINTER(I)]); logShader=func(G,'glGetShaderInfoLog',None,[U,I,C.POINTER(I),V])
def shader(source,stage):
 sh=glCreateShader(stage); v=S(source.encode()); glShaderSource(sh,1,C.byref(v),None);glCompileShader(sh); status=I();getShader(sh,0x8B81,C.byref(status))
 if not status.value:
  x=C.create_string_buffer(16384);logShader(sh,len(x),None,x);raise RuntimeError(x.value.decode())
 return sh
def program(v,f):
 a=shader(v,0x8B31); b=shader(f,0x8B30); p=func(G,'glCreateProgram',U,[])()
 attach=func(G,'glAttachShader',None,[U,U]);attach(p,a);attach(p,b);func(G,'glLinkProgram',None,[U])(p);ok=I();func(G,'glGetProgramiv',None,[U,U,C.POINTER(I)])(p,0x8B82,C.byref(ok))
 if not ok.value:
  x=C.create_string_buffer(16384);func(G,'glGetProgramInfoLog',None,[U,I,C.POINTER(I),V])(p,len(x),None,x);raise RuntimeError(x.value.decode())
 return p
programs={}
for s in json.loads(Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/flight-shaders.json').read_text()):
 if es3:
  s['vertex']='#version 300 es\n#define attribute in\n#define varying out\n'+s['vertex']
  s['fragment']='#version 300 es\n#define varying in\n#define texture2D texture\nout highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\n'+s['fragment']
 try: programs[s['type']]=program(s['vertex'],s['fragment']);print('PASS GLSL ES '+('3.00' if es3 else '1.00')+' compile/link:',s['type'])
 except Exception as e: print('FAIL',s['type'],e);raise
if len(sys.argv)<3 or es3: sys.exit(0)
# Actual custom-shader render preview with the game scene's Three.js geometry/matrices, excluding
# standard-material meshes (cockpit, plants, buildings) and browser-specific PBR pipeline.
import numpy as np,base64
from PIL import Image
data=json.loads(Path(sys.argv[2]).read_text())
glViewport=func(G,'glViewport',None,[I,I,I,I]);glViewport(0,0,960,540)
glClearColor=func(G,'glClearColor',None,[F,F,F,F]);glClearColor(.4,.6,.8,1);func(G,'glClear',None,[U])(0x4100)
enable=func(G,'glEnable',None,[U]);disable=func(G,'glDisable',None,[U]);depthMask=func(G,'glDepthMask',None,[U]);cull=func(G,'glCullFace',None,[U]);enable(0x0B44);enable(0x0B71)
func(G,'glDepthFunc',None,[U])(0x0203)
blend=func(G,'glBlendFunc',None,[U,U]);blend(0x0302,0x0303)
use=func(G,'glUseProgram',None,[U]);loc=func(G,'glGetUniformLocation',I,[U,S]);attrib=func(G,'glGetAttribLocation',I,[U,S])
mat4=func(G,'glUniformMatrix4fv',None,[I,I,U,C.POINTER(F)]);v1=func(G,'glUniform1f',None,[I,F]);v2=func(G,'glUniform2f',None,[I,F,F]);v3=func(G,'glUniform3f',None,[I,F,F,F]);vint=func(G,'glUniform1i',None,[I,I])
glGenTextures=func(G,'glGenTextures',None,[I,C.POINTER(U)]);bindTex=func(G,'glBindTexture',None,[U,U]);active=func(G,'glActiveTexture',None,[U]);texParam=func(G,'glTexParameteri',None,[U,U,I]);texImage=func(G,'glTexImage2D',None,[U,I,I,I,I,I,U,U,V])
def texture(pixels,w,h,mirror=False,mips=False):
 tex=U();glGenTextures(1,C.byref(tex));bindTex(0x0DE1,tex);buf=C.create_string_buffer(pixels);texImage(0x0DE1,0,0x1908,w,h,0,0x1908,0x1401,buf)
 for name in (0x2802,0x2803):texParam(0x0DE1,name,0x8370 if mirror else 0x812F)
 texParam(0x0DE1,0x2800,0x2601);texParam(0x0DE1,0x2801,0x2703 if mips else 0x2601)
 if mips:func(G,'glGenerateMipmap',None,[U])(0x0DE1)
 return tex
textures={}
for key,name in [('wood','woodland'),('rock','granite'),('grass','meadow'),('farm','fields')]:
 im=Image.open('assets/'+name+'.jpg').convert('RGBA');textures[key]=texture(im.tobytes(),*im.size,True,True)
def data_tex(v):return texture(base64.b64decode(v['data']),v['w'],v['h'])
textures['volumeNoise']=data_tex(data['noise']); 
for m in data['meshes']:
 if m['kind']=='ground':textures['cloudShadow']=data_tex(m['uniforms']['cloudShadow']);break
vertexPtr=func(G,'glVertexAttribPointer',None,[U,I,U,U,I,V]);ena=func(G,'glEnableVertexAttribArray',None,[U]);disa=func(G,'glDisableVertexAttribArray',None,[U]);draw=func(G,'glDrawElements',None,[U,I,U,V]);drawA=func(G,'glDrawArrays',None,[U,I,I])
geom=[]
for g in data['geometry']:geom.append([np.array(g['position'],np.float32),np.array(g['normal'],np.float32),np.array(g['index'],np.uint16) if g['index'] else None])
def uniform(p,k,v):
 l=loc(p,k.encode())
 if l<0:return
 if isinstance(v,list):
  if len(v)==16:mat4(l,1,0,(F*16)(*v))
  elif len(v)==3:v3(l,*v)
  elif len(v)==2:v2(l,*v)
 elif isinstance(v,(float,int)):v1(l,v)
order=sorted(data['meshes'],key=lambda m:(0 if m['kind']=='sky' else 2 if m['kind']=='cloud' else 1,-m['distance'] if m['kind']=='cloud' else m['distance']))
for item in order:
 k=item['kind'];p=programs[k];use(p)
 if item['side']==1:cull(0x0404)
 else:cull(0x0405)
 if k=='sky':disable(0x0B71);depthMask(0);disable(0x0BE2)
 elif k=='cloud':enable(0x0B71);depthMask(0);enable(0x0BE2)
 else:enable(0x0B71);depthMask(1);disable(0x0BE2)
 for name,val in [('modelMatrix',item['matrix']),('modelViewMatrix',item['view']),('viewMatrix',data['view']),('projectionMatrix',data['projection']),('cameraPosition',data['camera']),('toneMappingExposure',1.04)]:uniform(p,name,val)
 for name,val in item['uniforms'].items():
  if not isinstance(val,dict):uniform(p,name,val)
 for i,key in enumerate(textures):
  l=loc(p,key.encode())
  if l>=0:active(0x84C0+i);bindTex(0x0DE1,textures[key]);vint(l,i)
 pos,norm,idx=geom[item['gi']]; enabled=[]
 for name,arr in [('position',pos),('normal',norm)]:
  l=attrib(p,name.encode())
  if l>=0:ena(l);enabled.append(l);vertexPtr(l,3,0x1406,0,0,arr.ctypes.data)
 if idx is not None:draw(4,len(idx),0x1403,idx.ctypes.data)
 else:drawA(4,0,len(pos)//3)
 for l in enabled:disa(l)
func(G,'glFinish',None,[])()
err=func(G,'glGetError',U,[])();print('GL error',hex(err),'meshes',len(order))
arr=np.empty((540,960,4),np.uint8);func(G,'glReadPixels',None,[I,I,I,I,U,U,V])(0,0,960,540,0x1908,0x1401,arr.ctypes.data)
Image.fromarray(arr[::-1]).convert('RGB').save(sys.argv[3] if len(sys.argv)>3 else '/tmp/flight-preview.jpg',quality=93)
