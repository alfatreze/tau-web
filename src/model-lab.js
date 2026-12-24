import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadPocketModel } from './pocket-model.js';
import './model-lab.css';
const $ = selector => document.querySelector(selector);
const canvas = $('#model-canvas'), status = $('#model-status');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
const environment = pmrem.fromScene(room, .04);
scene.environment = environment.texture;
room.dispose(); pmrem.dispose();
const camera = new THREE.OrthographicCamera(-.1, .1, .1, -.1, .002, 3);
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.minDistance = .19; orbit.maxDistance = .8;
const stage=$('.stage'), fusionReference=$('#fusion-reference'), compareButton=$('#compare-fusion');
let compareMode=false, currentView='front', modelReviewSize=new THREE.Vector3(.088,.149,.022), originalMaterials=new Map(), reviewMaterials={}, reviewEdgeMaterial;
const resetCamera = () => { camera.zoom=1;camera.up.set(0,1,0);camera.updateProjectionMatrix();const narrow = matchMedia('(max-width:850px)').matches; camera.position.set(narrow ? .195 : .175, .085, narrow ? .38 : .31); orbit.target.set(0, narrow ? .014 : 0, .01); orbit.update(); };
resetCamera();
$('#reset-camera').addEventListener('click', resetCamera);
const viewPresets={front:[0,0,.4],bottom:[0,-.4,0],top:[0,.4,0],left:[-.4,0,0],right:[.4,0,0],rear:[0,0,-.4]};
function setReference(view){fusionReference.src=`${import.meta.env.BASE_URL}assets/pocket-v2/fusion-reference/${view}.jpg?revision=20261018-current-fusion`;fusionReference.alt=`Fusion orthographic ${view} reference`}
function viewExtent(view){
  if(view==='left'||view==='right')return {width:modelReviewSize.z,height:modelReviewSize.y};
  if(view==='top'||view==='bottom')return {width:modelReviewSize.x,height:modelReviewSize.z};
  return {width:modelReviewSize.x,height:modelReviewSize.y};
}
function applyView(view){
  currentView=view;orbit.enableDamping=false;orbit.update();
  camera.up.set(...(view==='top'?[0,0,-1]:view==='bottom'?[0,0,1]:[0,1,0]));
  camera.position.set(...viewPresets[view]);orbit.target.set(0,0,0);
  camera.zoom=compareMode?1:((view==='top'||view==='bottom')?1.5:1);
  if(compareMode){const rect=canvas.getBoundingClientRect(),aspect=rect.width/rect.height,extent=viewExtent(view),span=Math.max(extent.height,extent.width/aspect)*1.04;camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;setReference(view);}
  camera.updateProjectionMatrix();orbit.update();orbit.enableDamping=true;
  document.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===view)));
  status.textContent=`${view[0].toUpperCase()+view.slice(1)} · ${compareMode?'Fusion comparison':'orthographic view'} · drag to inspect`;
}
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{
  applyView(button.dataset.view);
}));
scene.add(new THREE.HemisphereLight(0xecfff6, 0x26312f, 2));
for (const [position, intensity, color] of [[[.15,.2,.25], 2.5, 0xe8ffec], [[-.2,.05,-.15], 3, 0xc4d8ff]]) {
  const light = new THREE.DirectionalLight(color, intensity); light.position.set(...position); scene.add(light);
}
const observer = new ResizeObserver(() => {
  const { width, height } = canvas.getBoundingClientRect();
  renderer.setSize(width, height, false);const aspect=width/height;
  if(compareMode){const extent=viewExtent(currentView),span=Math.max(extent.height,extent.width/aspect)*1.04;camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;}
  else{const span=Math.max(.225,.12/aspect);camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;}
  camera.updateProjectionMatrix();
}); observer.observe(canvas.parentElement);
const screenCanvas = document.createElement('canvas');screenCanvas.width=800;screenCanvas.height=720;
const ctx = screenCanvas.getContext('2d');
const texture = new THREE.CanvasTexture(screenCanvas);
const palettes = ['#c6ef9b', '#88ddd3', '#f0b9a0', '#c9b7f4'];
let palette = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, track = 0, level = 7, content = 'player', model;
let videoTexture, videoURL, lastScreenTime = -1;
const video = $('#screen-video');
const isVideoContent = () => content === 'video' || content === 'test-video';
const trackNames = ['A quieter frequency', 'Somewhere, slowly', 'Small hours', 'Between the stations'];
function drawScreen(time) {
  const accent = palettes[palette];
  ctx.fillStyle='#0d1d1a';ctx.fillRect(0,0,800,720);
  if (content === 'grid') {
    const colors=['#ffffff','#ffff00','#00ffff','#00ff00','#ff00ff','#ff0000','#0000ff','#000000'];
    colors.forEach((color,index)=>{ctx.fillStyle=color;ctx.fillRect(index*100,0,100,360);});
    ctx.strokeStyle='#8bb9a4';ctx.lineWidth=1;
    for(let x=0;x<=800;x+=40){ctx.beginPath();ctx.moveTo(x,360);ctx.lineTo(x,720);ctx.stroke();}
    for(let y=360;y<=720;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(800,y);ctx.stroke();}
    ctx.fillStyle='#ffffff';ctx.font='30px monospace';ctx.fillText('TOP LEFT  /  10:9',20,42);ctx.fillText('BOTTOM RIGHT',530,690);
    ctx.strokeStyle='#ffffff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(400,540,130,0,Math.PI*2);ctx.stroke();
  } else {
    ctx.fillStyle=accent;ctx.font='bold 26px monospace';ctx.fillText('τ  TAU',34,52);
    ctx.font='18px monospace';ctx.fillText('POCKET / STUDY 02',500,52);
    ctx.fillStyle='#92aa9e';ctx.font='18px monospace';ctx.fillText('NOW LISTENING',34,109);
    ctx.fillStyle=accent;ctx.font='38px sans-serif';ctx.fillText(trackNames[track],34,164);
    ctx.fillStyle='#91a99c';ctx.font='20px monospace';ctx.fillText('TAU SESSIONS   /   0'+(track+1),36,205);
    ctx.strokeStyle='#28473a';ctx.lineWidth=1;
    for(let y=264;y<=510;y+=41){ctx.beginPath();ctx.moveTo(34,y);ctx.lineTo(766,y);ctx.stroke();}
    for(let i=0;i<36;i++) {
      const h=(playing ? 28+(Math.sin(time*.002+i*.6)+1)*54+(Math.cos(time*.001+i*.29)+1)*36 : 8)*level/10;
      ctx.fillStyle=accent;ctx.fillRect(37+i*20.3,510-h,11,h);ctx.fillRect(37+i*20.3,505-h,11,2);
    }
    ctx.fillStyle='#385648';ctx.fillRect(34,559,732,3);ctx.fillStyle=accent;ctx.fillRect(34,559,(time*.008)%732,3);
    ctx.font='21px monospace';ctx.fillText(playing?'▶ PLAYING':'Ⅱ PAUSED',34,609);ctx.fillText('LEVEL '+level,614,609);
    ctx.fillStyle='#92aa9e';ctx.font='18px monospace';ctx.fillText('‹ PREVIOUS',34,677);ctx.fillText('NEXT ›',665,677);
  }
  texture.needsUpdate=true;
}
function announce(message){status.textContent=message;}
function act(action,point,root) {
  if(action==='browse') {
    const local=root.worldToLocal(point.clone());
    if(Math.abs(local.x)>Math.abs(local.y)){track=(track+(local.x>0?1:3))%4;}else{level=THREE.MathUtils.clamp(level+(local.y>0?1:-1),0,10);}
    dpadDirection.set(Math.sign(local.x),Math.sign(local.y));
  } else if(action==='play') playing=!playing;
  else if(action==='previous')track=(track+3)%4;
  else if(action==='next')track=(track+1)%4;
  else if(action==='theme')palette=(palette+1)%palettes.length;
  else if(action==='meters')content=content==='grid'?'player':'grid';
  else if(action==='power')playing=!playing;
  else if(action==='volume-up')level=Math.min(10,level+1);
  else if(action==='volume-down')level=Math.max(0,level-1);
  $('#content').value=content;
  useContent();
  announce(`${root?.name.replaceAll('_',' ') || 'Screen'} · ${trackNames[track]} · Level ${level}`);
}
const dpadDirection=new THREE.Vector2();
try {
  model=await loadPocketModel(); scene.add(model.scene);model.setScreenTexture(texture);
  const finishes={black:['#161c1c',false],white:['#e8e9df',false],clear:['#e4f0ee',true],green:['#8bc993',true],smoke:['#676f73',true],aluminium:['#a8b0b1',false,true]};
  const setFinish=()=>{const [color,translucent,metallic]=finishes[$('#finish').value];const look=$('#plastic-look');look.disabled=!translucent||compareMode;model.setFinish(color,translucent,metallic,look.value);if(compareMode)applyComparisonMaterials();announce('Drag to turn · tap a control · scroll to zoom');};
  $('#finish').addEventListener('change',setFinish);setFinish();
  $('#plastic-look').addEventListener('change',setFinish);
  $('#explode').addEventListener('input',event=>{const value=+event.target.value;model.setExplosion(value/100);$('#explode-value').value=value===0?'Assembled':value+'%';});
  $('#glass-mode').addEventListener('change',event=>model.setGlassMode(event.target.value));
  const box=new THREE.Box3().setFromObject(model.scene),size=box.getSize(new THREE.Vector3());modelReviewSize.copy(size);
  model.scene.traverse(node=>{if(node.isMesh)originalMaterials.set(node,node.material);});
  let triangles=0,meshes=0;model.scene.traverse(node=>{if(node.isMesh){meshes++;triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3;}});
  $('#model-stats').textContent=`${model.parts.length} assemblies / ${Math.round(triangles/1000)}k triangles`;
  // Exposed read-only model context for manual inspection and automated geometry checks.
  window.pocketWorkbench={model,scene,camera,renderer,dimensions:size.toArray(),meshes,triangles};
} catch(error) {announce('The model could not load. Refresh to try again.');console.error(error);}
function comparisonMaterial(key,color,roughness=.72){
  if(!reviewMaterials[key])reviewMaterials[key]=new THREE.MeshStandardMaterial({name:`FusionReview_${key}`,color,roughness,metalness:0});return reviewMaterials[key];
}
function applyComparisonMaterials(){
  const shell=comparisonMaterial('shell',0xbcbdb8),dark=comparisonMaterial('dark',0x303232,.52),screen=comparisonMaterial('screen',0x202524,.34),green=comparisonMaterial('green',0x83ad43,.55),metal=comparisonMaterial('metal',0x929692,.48);
  const shells=new Set(model.shells),caps=new Set(model.buttonCaps),glass=new Set(model.glass);
  model.scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const source=originalMaterials.get(mesh),name=source?.name||mesh.material?.name||'';
    if(mesh===model.surface)mesh.material=screen;
    else if(shells.has(mesh))mesh.material=shell;
    else if(caps.has(mesh))mesh.material=mesh.name.includes('Power')?green:dark;
    else if(glass.has(mesh)||/Bezel_Black|Controls_Polymer|Fastener_Black|Silicone_Membrane/.test(name))mesh.material=dark;
    else if(/Power_Green/.test(name))mesh.material=green;
    else if(/Metal|Contact_Gold/.test(name))mesh.material=metal;
    else if(/Shell|Battery/.test(name))mesh.material=shell;
    else mesh.material=dark;
  });
}
function setReviewEdges(enabled){
  if(enabled){
    if(!reviewEdgeMaterial)reviewEdgeMaterial=new THREE.LineBasicMaterial({color:0x303633,transparent:true,opacity:.7,depthWrite:false,toneMapped:false});
    const candidates=[];model.scene.traverse(node=>{if(node.isMesh&&originalMaterials.has(node))candidates.push(node);});
    for(const mesh of candidates){
      if(mesh.children.some(child=>child.name.startsWith('FusionReviewEdges_')))continue;
      const edges=new THREE.EdgesGeometry(mesh.geometry,24);
      if(!edges.attributes.position.count){edges.dispose();continue;}
      const lines=new THREE.LineSegments(edges,reviewEdgeMaterial);lines.name=`FusionReviewEdges_${mesh.name}`;lines.renderOrder=5;lines.raycast=()=>{};mesh.add(lines);
    }
  }else{
    const removals=[];model.scene.traverse(node=>{for(const child of [...node.children])if(child.name.startsWith('FusionReviewEdges_'))removals.push([node,child]);});
    for(const [parent,lines] of removals){parent.remove(lines);lines.geometry.dispose();}
  }
}
function setComparisonMode(enabled){
  compareMode=enabled;stage.classList.toggle('compare-mode',enabled);fusionReference.hidden=!enabled;compareButton.setAttribute('aria-pressed',String(enabled));compareButton.textContent=enabled?'Exit Fusion comparison':'Compare with Fusion views';
  $('#finish').disabled=enabled;$('#plastic-look').disabled=enabled||!['clear','green','smoke'].includes($('#finish').value);$('#glass-mode').disabled=enabled;
  if(enabled){applyComparisonMaterials();setReviewEdges(true);setReference(currentView);}
  else{
    setReviewEdges(false);
    const finishes={black:['#161c1c',false],white:['#e8e9df',false],clear:['#e4f0ee',true],green:['#8bc993',true],smoke:['#676f73',true],aluminium:['#a8b0b1',false,true]};
    const [color,translucent,metallic]=finishes[$('#finish').value];model.setFinish(color,translucent,metallic,$('#plastic-look').value);
    model.scene.traverse(mesh=>{if(mesh.isMesh&&!model.shells.includes(mesh)&&!model.buttonCaps.includes(mesh)&&originalMaterials.has(mesh))mesh.material=originalMaterials.get(mesh);});
  }
  applyView(currentView);
}
compareButton.addEventListener('click',()=>setComparisonMode(!compareMode));
$('#play').addEventListener('click',()=>{playing=!playing;announce(playing?'Screen animation playing':'Screen animation paused');});
$('#theme').addEventListener('click',()=>{palette=(palette+1)%palettes.length;});
function useContent() {
  content=$('#content').value;
  if(content==='test-video'&&!video.src.endsWith('/assets/pocket-v2/screen-test.mp4')) {
    video.pause();videoTexture?.dispose();if(videoURL){URL.revokeObjectURL(videoURL);videoURL=null;}
    video.src=`${import.meta.env.BASE_URL}assets/pocket-v2/screen-test.mp4`;
    videoTexture=new THREE.VideoTexture(video);
  }
  $('#video-label').hidden=content!=='video';$('#video-play').hidden=!isVideoContent()||!video.src;
  if(isVideoContent()&&videoTexture)applyVideoTexture();
  else {video.pause();model?.setScreenTexture(texture);}
  if(content==='video'&&!videoTexture)announce('Choose a local video to preview it on the screen.');
}
$('#content').addEventListener('change',useContent);
$('#video-file').addEventListener('change',event=>{
  const file=event.target.files[0];if(!file)return;
  video.pause();videoTexture?.dispose();if(videoURL)URL.revokeObjectURL(videoURL);
  videoURL=URL.createObjectURL(file);video.src=videoURL;
  videoTexture=new THREE.VideoTexture(video);applyVideoTexture();
  // A UV mask supplies black margins while preserving the source video's ratio.
  $('#video-play').hidden=false;announce('Video ready. Press Play video.');
});
$('#video-play').addEventListener('click',async()=>{
  if(video.paused){try{await video.play();$('#video-play').textContent='Pause video';}catch{announce('Playback was blocked. Press Play video again.');}}
  else{video.pause();$('#video-play').textContent='Play video';}
});
// Fit local video into the same 10:9 content surface, without stretching it.
function applyVideoTexture() {
  if(!model||!videoTexture)return;
  model.setScreenTexture(videoTexture);
  if(!video.videoWidth)return;
  const aspect=video.videoWidth/video.videoHeight,panel=10/9;
  videoTexture.repeat.set(Math.max(1,panel/aspect),Math.max(1,aspect/panel));
  videoTexture.offset.set((1-videoTexture.repeat.x)/2,(1-videoTexture.repeat.y)/2);
  videoTexture.wrapS=videoTexture.wrapT=THREE.ClampToEdgeWrapping;
  // Texture extension at the margins would repeat edge pixels; an explicit mask supplies black bars.
  const material=model.surface.material;
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif(any(lessThan(vMapUv,vec2(0.))) || any(greaterThan(vMapUv,vec2(1.)))) diffuseColor.rgb=vec3(0.);');
  };
  material.needsUpdate=true;
}
video.addEventListener('loadedmetadata',applyVideoTexture);
video.addEventListener('error',()=>announce('This video could not play. Try an MP4 or WebM supported by your browser.'));
// Reset optional video shader when switching back to canvas content.
$('#content').addEventListener('change',()=>{if(!isVideoContent()){model.surface.material.onBeforeCompile=()=>{};model.surface.material.needsUpdate=true;}});
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down;
canvas.addEventListener('pointerdown',event=>{down={x:event.clientX,y:event.clientY,id:event.pointerId};});
canvas.addEventListener('pointercancel',()=>{down=null;});
canvas.addEventListener('lostpointercapture',()=>{down=null;});
window.addEventListener('blur',()=>{down=null;});
canvas.addEventListener('pointerup',event=>{
  if(!down||!model)return;const origin=down;down=null;
  if(origin.id!==event.pointerId||Math.hypot(event.clientX-origin.x,event.clientY-origin.y)>6)return;
  const rect=canvas.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
  ray.setFromCamera(pointer,camera);
  // Check the first visible surface, so rear controls cannot be clicked through the body.
  const hits=ray.intersectObject(model.scene,true).filter(hit=>hit.object.visible&&!model.glass.includes(hit.object));
  const hit=hits[0];if(!hit)return;
  const root=model.controlFor(hit.object);
  if(root){root.userData.press=1;act(root.userData.action,hit.point,root);}
  else if(hit.object===model.surface){track=(track+(hit.uv.x<.5?3:1))%4;announce(trackNames[track]);}
});
let last=performance.now();
function animate(time){
  const delta=(time-last)/1000;last=time;orbit.update();model?.update(delta,dpadDirection);
  if(!isVideoContent()&&time-lastScreenTime>1000/30){drawScreen(time);lastScreenTime=time;}
  renderer.render(scene,camera);requestAnimationFrame(animate);
}requestAnimationFrame(animate);
window.addEventListener('pagehide',()=>{video.pause();if(videoURL)URL.revokeObjectURL(videoURL);});
