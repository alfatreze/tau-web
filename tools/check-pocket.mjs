import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { preparePocketModel } from '../src/pocket-model.js';
const bytes=await fs.readFile(new URL('../public/assets/pocket-v2/pocket-v2.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const model=preparePocketModel(scene);
assert.equal(model.parts.length,27);
assert.equal(model.controls.length,13);
for(const name of ['Shell_Front','Shell_Rear','Battery_Cover','Screen_Glass','Screen_Bezel','Screen_Content','LCD_Module','Main_PCB','Shoulder_PCB','Battery','DPad_Pivot','Button_A','Button_B','Button_X','Button_Y','Button_Start','Button_Select','Button_Analogue','Shoulder_L_Pivot','Shoulder_R_Pivot','Button_Power','Button_Volume_Up','Button_Volume_Down'])assert(model.nodes.has(name),name);
assert(model.nodes.get('Battery_Cover_Shell_Polycarbonate').isMesh,'separate battery shell/tray geometry');
scene.updateMatrixWorld(true);
const size=new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
assert(Math.abs(size.x-.09)<.002,`width with side buttons: ${size.x}`);
assert(Math.abs(size.y-.149)<.0001,`height ${size.y}`);
assert(size.z<.024&&size.z>.021,`depth ${size.z}`);
const geometry=model.surface.geometry;geometry.computeBoundingBox();
const screenSize=geometry.boundingBox.getSize(new THREE.Vector3());
assert(Math.abs(screenSize.x/screenSize.y-10/9)<.0001,'screen aspect');
const uv=geometry.attributes.uv;const us=[],vs=[];
for(let i=0;i<uv.count;i++){us.push(uv.getX(i));vs.push(uv.getY(i));}
assert.equal(Math.min(...us),0);assert.equal(Math.max(...us),1);assert.equal(Math.min(...vs),0);assert.equal(Math.max(...vs),1);
// Mechanical regressions missed by the first contract: caps must not overlap,
// retainers stay behind the faceplate, and connector mouths must be unobstructed.
const faceNames=['Button_A','Button_B','Button_X','Button_Y'];
for(let i=0;i<faceNames.length;i++)for(let j=i+1;j<faceNames.length;j++) {
 const a=model.nodes.get(faceNames[i]),b=model.nodes.get(faceNames[j]);
 const gap=a.position.distanceTo(b.position)-a.userData.capRadius-b.userData.capRadius;
 assert(gap>.002,`${a.name}/${b.name} clear gap ${gap}`);
 assert(a.userData.apertureRadius-a.userData.capRadius>.00015,'radial clearance');
}
for(const name of [...faceNames,'DPad_Pivot','Button_Select','Button_Start','Button_Analogue']) {
 const root=model.nodes.get(name),flange=root.children.find(node=>/Flange|Retention/.test(node.name));
 const bounds=new THREE.Box3().setFromObject(flange);
 assert(bounds.max.z<.0079,`${name} retention flange concealed: ${bounds.max.z}`);
}
assert(model.nodes.get('Button_X').userData.surfaceCurve>-.0003,'shallow concavity');
assert(model.nodes.get('Button_Volume_Up').position.y>model.nodes.get('Button_Volume_Down').position.y);
assert(model.nodes.get('Shoulder_L_Pivot').position.y<.025,'shoulder beside cartridge base');
const ray=new THREE.Raycaster();
// Authoritative guide side DXFs show the rear half-depth terminating at the
// shoulder band; do not require a full-height rear panel from Fusion exports.
const rearBounds=new THREE.Box3().setFromObject(model.nodes.get('Shell_Rear'));
assert(rearBounds.max.y>.020&&rearBounds.max.y<.021,'rear-shell shoulder height follows the guide side profile');
const rearSideSource=JSON.parse(await fs.readFile(new URL('../public/assets/pocket-v2/rear-side-profile-source.json',import.meta.url),'utf8'));
assert.equal(rearSideSource.fusion_used_as_authority,false,'guide side DXFs, not Fusion, drive rear-side geometry');
assert.equal(rearSideSource.left_dxf.polyline,13);assert.equal(rearSideSource.right_dxf.polyline,10);
const rearSurface=model.nodes.get('Shell_Rear_Shell_Polycarbonate'),rearPositions=rearSurface.geometry.attributes.position;
const sourceProfile=rearSideSource.upper_return_profile;
function maxHeightAtDepth(depth){
 if(depth<=sourceProfile[0].depth)return sourceProfile[0].height;
 if(depth>=sourceProfile.at(-1).depth)return sourceProfile.at(-1).height;
 let i=1;while(sourceProfile[i].depth<depth)i++;
 const a=sourceProfile[i-1],b=sourceProfile[i],t=(depth-a.depth)/(b.depth-a.depth);return a.height+(b.height-a.height)*t;
}
let maxSourceProfileError=-Infinity,deepShoulderTop=-Infinity;
for(let i=0;i<rearPositions.count;i++){
 const depth=rearPositions.getZ(i)*1000,height=rearPositions.getY(i)*1000;
 maxSourceProfileError=Math.max(maxSourceProfileError,height-maxHeightAtDepth(depth));
 if(depth< -10.98)deepShoulderTop=Math.max(deepShoulderTop,height);
}
assert(maxSourceProfileError<.06,`rear shell stays beneath its sampled DXF contour (${maxSourceProfileError.toFixed(3)} mm overshoot)`);
assert(deepShoulderTop<18.7&&deepShoulderTop>17.8,'deep rear shoulder rolls down to the DXF 18.1 mm point');
ray.set(new THREE.Vector3(.06,0,.004),new THREE.Vector3(-1,0,0));
assert(Math.abs(ray.intersectObject(model.nodes.get('Shell_Front'),true)[0].point.x-.044)<.0001,'Fusion front side reaches 88 mm envelope');
ray.set(new THREE.Vector3(.06,0,-.0068),new THREE.Vector3(-1,0,0));
assert(Math.abs(ray.intersectObject(model.nodes.get('Shell_Rear'),true)[0].point.x-.0429)<.0002,'Fusion rear cover has 1.1 mm side inset');
ray.set(new THREE.Vector3(.06,-.073,.004),new THREE.Vector3(-1,0,0));
assert(ray.intersectObject(model.nodes.get('Shell_Front'),true)[0].point.x<.043,'broader bottom corner radius');
// The lower front/rear seam sits at the depth midpoint, with bonded glass.
for(const [z,rootName] of [[.005,'Shell_Front'],[-.005,'Shell_Rear']]){
 ray.set(new THREE.Vector3(.06,-.02,z),new THREE.Vector3(-1,0,0));
 const hit=ray.intersectObject(scene,true)[0];
 let root=hit.object;while(root.parent&&!root.userData.part)root=root.parent;
 assert.equal(root.name,rootName,'lower side seam at depth mid-plane');
}
const lensBounds=new THREE.Box3().setFromObject(model.nodes.get('Cover_Lens'));
ray.set(new THREE.Vector3(.043,.05,.03),new THREE.Vector3(0,0,-1));
const rim=ray.intersectObject(model.nodes.get('Shell_Front'),true)[0];
assert(Math.abs(lensBounds.min.z-rim.point.z-.00005)<.00005,'glass begins at the documented 0.05 mm adhesive bond line');
assert(Math.abs(lensBounds.max.z-.0120498)<.00015,'bonded glass defines the frontmost device surface');
const worldScreen=new THREE.Box3().setFromObject(model.surface),worldScreenSize=worldScreen.getSize(new THREE.Vector3());
assert(Math.abs(worldScreenSize.x-.06782312)<.0001&&Math.abs(worldScreenSize.y-.0610499)<.0001,'active display follows the Fusion parameters');
for(const side of [-1,1]){
 ray.set(new THREE.Vector3(side*.06,.018,-.0058),new THREE.Vector3(-side,0,0));
 const hit=ray.intersectObject(scene,true)[0];
 assert.equal(model.controlFor(hit.object)?.name,side<0?'Shoulder_L_Pivot':'Shoulder_R_Pivot','shoulder visible from exact side');
}
ray.set(new THREE.Vector3(.0245,.09,.005),new THREE.Vector3(0,-1,0));
const topShelf=ray.intersectObject(scene,true)[0];
assert(topShelf.point.y>.017,'cartridge shelf closes sightline to bottom ports');
// The guide drawing shows a partial rear-depth return and a lower removable
// battery cover; verify each back face against its own height range.
function rearHit(x,y){ray.set(new THREE.Vector3(x,y,-.03),new THREE.Vector3(0,0,1));return ray.intersectObject(scene,true)[0];}
for(const [x,y] of [[0,-.025],[.0377,-.025]]) {
 const hit=rearHit(x,y);
 assert(Math.abs(hit.point.z+.011)<.0002,`battery-cover back face follows its rear datum: ${hit.point.z}`);
 let owner=hit.object;while(owner.parent&&!owner.userData.part)owner=owner.parent;
 assert.equal(owner.name,'Battery_Cover','lower rear surface belongs to the removable battery panel');
}
const batteryShell=model.nodes.get('Battery_Cover_Shell_Polycarbonate');
const batteryShellBounds=new THREE.Box3().setFromObject(batteryShell),batteryShellSize=batteryShellBounds.getSize(new THREE.Vector3());
assert(batteryShell.isMesh&&batteryShell.geometry.attributes.position.count>400,'removable battery shell has real geometry');
assert(batteryShellSize.x>.082&&batteryShellSize.x<.084,'battery shell is inset within the rear housing width');
assert(batteryShellBounds.min.y>-.075&&batteryShellBounds.min.y<-.073,'battery shell reaches the lower rear edge');
const batteryEstimate=JSON.parse(await fs.readFile(new URL('../public/assets/pocket-v2/battery-shell-estimate.json',import.meta.url),'utf8'));
assert.equal(batteryEstimate.measured_dxf_side_return.polyline,10,'battery lower roll is traced from the guide side DXF');
assert(batteryShellBounds.max.y>.015&&batteryShellBounds.max.y<.016,'battery shell hooks reach the lower shoulder/button band');
assert(batteryShellSize.y<.09,'battery shell is partial rather than a full-height plate');
assert(batteryShellBounds.max.y<new THREE.Box3().setFromObject(model.nodes.get('Shell_Rear')).max.y-.004,'battery shell stops below the DXF shoulder return');
const batteryPositions=batteryShell.geometry.attributes.position,batteryNormals=batteryShell.geometry.attributes.normal;
let moldedEdgeSamples=0;
for(let i=0;i<batteryPositions.count;i++){
 const y=batteryPositions.getY(i),nx=batteryNormals.getX(i),ny=batteryNormals.getY(i),nz=batteryNormals.getZ(i);
 if((y<-.070||y>.012&&y<.014)&&Math.abs(nz)>.2&&Math.abs(nx)+Math.abs(ny)>.2)moldedEdgeSamples++;
}
assert(moldedEdgeSamples>100,'battery cover has curved molded fillets around its upper and lower perimeter edges');
// Six-view contract: the source profile leaves no full-depth rear shell above
// the shoulder band. A side ray at the backmost depth must therefore be clear.
const sidePlate=ray;
sidePlate.set(new THREE.Vector3(-.06,-.035,-.0105),new THREE.Vector3(1,0,0));
const sidePanelHit=sidePlate.intersectObject(scene,true).find(h=>h.object===batteryShell);
assert(sidePanelHit,'left orthographic side ray crosses the thin battery panel');
assert(batteryShellSize.z>.005&&batteryShellSize.z<.008,'battery shell includes the DXF-derived 4.8 mm lower return');
sidePlate.set(new THREE.Vector3(-.06,.045,-.0105),new THREE.Vector3(1,0,0));
const upperRearHits=sidePlate.intersectObjects([model.nodes.get('Shell_Rear'),batteryShell],true);
assert.equal(upperRearHits.length,0,'upper side profile does not carry the full lower rear depth');
// Sample rear-orthographic mesh coordinates: broad lower radii and tighter
// shoulder transitions must remain distinct as the outline is refined.
function panelOutlineXAtY(y){
 const a=batteryShell.geometry.attributes.position,xs=[];
 for(let i=0;i<a.count;i++){
  const p=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(batteryShell.matrixWorld);
  if(Math.abs(p.y-y)<.0003)xs.push(p.x);
 }
 assert(xs.length>0,`battery-panel outline samples exist at y=${y}`);
 return [Math.min(...xs),Math.max(...xs)];
}
const lowerCorner=panelOutlineXAtY(-.073),lowerStraight=panelOutlineXAtY(-.070);
assert(lowerCorner[1]<.040&&lowerStraight[1]>.0405,'lower battery-panel corners retain the broader ~6 mm return');
const upperCorner=panelOutlineXAtY(.013);
assert(upperCorner[1]<.041&&upperCorner[1]>.040,'upper battery-panel corners retain tighter ~2 mm radii');
assert(Math.abs(batteryShellBounds.min.z+.01116)<.0002,'shallow grip ribs sit flush on the outer rear face');
let innerCoverMaxZ=-Infinity;
for(let i=0;i<batteryPositions.count;i++)if(batteryPositions.getY(i)>-.067)innerCoverMaxZ=Math.max(innerCoverMaxZ,batteryPositions.getZ(i));
assert(innerCoverMaxZ<-.008,'battery cell guards stay inset behind the DXF-shaped lower return');
let bottomReturnZ=-Infinity;
for(let i=0;i<batteryPositions.count;i++)if(batteryPositions.getY(i)<-.0733)bottomReturnZ=Math.max(bottomReturnZ,batteryPositions.getZ(i));
assert(bottomReturnZ>-.007&&bottomReturnZ<-.004,'battery cover rolls forward to the DXF −6.2 mm lower corner');
for(const name of ['Shoulder_L_Pivot','Shoulder_R_Pivot']){
 const cap=model.nodes.get(name).children.find(n=>n.name.endsWith('_Cap'));
 const capSize=new THREE.Box3().setFromObject(cap).getSize(new THREE.Vector3());
 assert(capSize.z>.0085&&capSize.z<.0091,'shoulder cap depth follows the latest Fusion parameter');
}
const grooveHit=rearHit(0,-.012),landHit=rearHit(0,-.014);
assert(Math.abs(grooveHit.point.z-landHit.point.z)>.00012,'battery-shell exterior ribs have visible relief');
for(const x of [-.03254,.03254])for(const y of [-.0026,-.06549]){
 const head=rearHit(x,y);
 assert(head.object.material.name==='Fastener_Black','recessed black rear fasteners');
 assert(head.point.z>-.0109,'screw heads below cover surface');
}
for(const name of ['Shoulder_L_Pivot','Shoulder_R_Pivot']){
 const shoulder=model.nodes.get(name);
 assert(shoulder.userData.hingeAngle<=.04,'shallow shoulder pivot travel');
}

const portTests=[['Port_USB_C','USB_C_Tongue'],['Port_Link','Link_Back_Insulator'],['Port_Audio','Audio_Recess_Back'],['Window_IR','IR_Lightpipe'],['Window_LED','LED_Lightpipe'],['Port_MicroSD','MicroSD_Black_Recess']];
for(const [name,expected] of portTests) {
 const port=model.nodes.get(name),axis=new THREE.Vector3(...port.userData.openingAxis),mouth=new THREE.Vector3(...port.userData.mouthPosition);
 ray.set(mouth.clone().addScaledVector(axis,.008),axis.clone().negate());
 const hit=ray.intersectObject(scene,true)[0];assert(hit,`${name} has an interior`);
 assert.equal(hit.object.name,expected,`${name} throat must not be blocked by shell, PCB or a solid shield`);
}
for(const name of ['Shoulder_L_Pivot','Shoulder_R_Pivot','Button_Volume_Up','Button_Volume_Down','Button_Power']) {
 const control=model.nodes.get(name),side=name.startsWith('Shoulder');
 const point=control.position.clone();if(side)point.y-=.0033;
 const axis=new THREE.Vector3(side?0:-1,0,side?-1:0);
 ray.set(point.clone().addScaledVector(axis,.025),axis.clone().negate());
 const hit=ray.intersectObject(scene,true)[0];assert.equal(model.controlFor(hit?.object)?.name,name,`${name} exposed through housing`);
}
const order=['Port_Link','Port_USB_C','Window_LED','Window_IR','Port_Audio'].map(name=>model.nodes.get(name).userData.mouthPosition[0]);
assert(order.every((x,i)=>i===0||x>order[i-1]),'bottom port order');
const rest=new Map(model.parts.map(part=>[part.name,part.position.clone()]));
model.setExplosion(1);for(const part of model.parts){assert(part.position.distanceTo(rest.get(part.name))>.00001,`${part.name} separates`);}
model.setExplosion(0);for(const part of model.parts)assert(part.position.distanceTo(rest.get(part.name))<1e-10,`${part.name} restores`);
const leftShoulder=model.nodes.get('Shoulder_L_Pivot'),rightShoulder=model.nodes.get('Shoulder_R_Pivot');
const leftRest=leftShoulder.quaternion.clone(),rightRest=rightShoulder.quaternion.clone();
leftShoulder.userData.press=1;model.update(0);
assert(leftShoulder.quaternion.angleTo(leftRest)>.03,'left shoulder pivots independently');
assert(rightShoulder.quaternion.angleTo(rightRest)<1e-8,'right shoulder stays at rest');
leftShoulder.userData.press=0;model.update(0);
const a=model.nodes.get('Button_A'),b=model.nodes.get('Button_B');
a.userData.press=1;model.update(0);assert(a.position.z<rest.get('Button_A').z);assert(b.position.equals(rest.get('Button_B')));
model.update(1);assert(a.userData.press<1);
for(const mode of ['physical','direct','simulated']){model.setGlassMode(mode);assert(model.glass.every(mesh=>mesh.visible===(mode!=='direct')));}
const originalCaps=new Map(model.buttonCaps.map(mesh=>[mesh,mesh.material]));
model.setFinish('#aaffcc',true,false,'polished');
assert(model.shells.every(mesh=>mesh.material.transmission>.9&&mesh.material.opacity===1),'polished clear transmission');
assert(model.buttonCaps.length>=12,'all exposed button caps are collected');
assert(model.buttonCaps.every(mesh=>mesh.material===model.shells[0].material),'translucent buttons share the shell ABS finish');
model.setFinish('#aaffcc',true,false,'satin');
assert(Math.abs(model.shells[0].material.roughness-.09)<1e-8&&Math.abs(model.shells[0].material.transmission-.92)<1e-8,'satin ABS response');
assert.equal(model.shells[0].material.customProgramCacheKey(),'tau-satin-abs-micrograin-v1','satin GLSL variant is uniquely cached');
model.setFinish('#aaffcc',true,false,'haze');
assert(Math.abs(model.shells[0].material.roughness-.45)<1e-8&&model.shells[0].material.transmission<.6,'soft haze comparison response');
model.setFinish('#161c1c',false);
assert(model.buttonCaps.every(mesh=>mesh.material===originalCaps.get(mesh)),'opaque finish restores the original button materials');
let triangles=0,meshes=0;
scene.traverse(node=>{if(node.isMesh){meshes++;triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3;const pos=node.geometry.attributes.position;for(const v of pos.array)assert(Number.isFinite(v),`${node.name} finite vertex`);}});
console.log(JSON.stringify({assemblies:model.parts.length,controls:model.controls.length,meshes,triangles,bytes:bytes.length,envelopeWithControls_m:size.toArray(),screen_m:screenSize.toArray(),checks:'names, units, display ratio/UVs, finite vertices, control isolation, explosion restoration, glass modes, transmission, button clearances/retainers, shallow cap profiles, separate volume keys, connector throat raycasts, port order, recessed cartridge details, grip groove depth, recessed black fasteners, shallow shoulder pivots, DXF upper rear profile, curved shoulder return, reduced upper rear depth, lower cover DXF corner return, partial battery cover, panel radii and hooks, bonded lens and side-visible shoulders'},null,2));
