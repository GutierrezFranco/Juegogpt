/* Face tracking only. Frames are transferred locally, never posted to a server. */
const BASE='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.36-rc.20260613';
const MODEL='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let detector=null,loading=false;
self.onmessage=async e=>{
  const message=e.data;
  if(message.type==='init'&&!loading){
    loading=true;
    try{
      importScripts(BASE+'/vision_bundle.js');
      const {FilesetResolver,FaceLandmarker}=self.Vision;
      const files=await FilesetResolver.forVisionTasks(BASE+'/wasm');
      detector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.55,minFacePresenceConfidence:.55,minTrackingConfidence:.55,outputFacialTransformationMatrixes:true,outputFaceBlendshapes:false});
      self.postMessage({type:'ready'});
    }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
  }
  if(message.type==='frame'){
    const {bitmap,stamp}=message;
    try{
      if(!detector)throw Error('Modelo no disponible');
      const result=detector.detectForVideo(bitmap,stamp);
      const mat=result.facialTransformationMatrixes?.[0],face=result.faceLandmarks?.[0];
      self.postMessage({type:'pose',stamp,matrix:mat?.data||null,nose:face?[face[1].x,face[1].y]:null});
    }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
    finally{bitmap?.close();}
  }
};
