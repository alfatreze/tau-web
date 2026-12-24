import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const here=path.dirname(fileURLToPath(import.meta.url));
const asset=path.resolve(here,'../public/assets/pocket-v2/pocket-v2.glb');
const bytes=await fs.readFile(asset);
if(bytes.toString('ascii',0,4)!=='glTF')throw new Error('Input is not a GLB');
const jsonLength=bytes.readUInt32LE(12),json=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
const binHead=20+jsonLength,binLength=bytes.readUInt32LE(binHead);let binary=Buffer.from(bytes.subarray(binHead+8,binHead+8+binLength));
const names=new Map(json.nodes.map((n,i)=>[n.name,{n,i}]));
const required=['Battery_Cover','Battery_Cover_Shell_Polycarbonate','Battery_Cover_Fastener_Black','Shell_Rear_Shell_Polycarbonate'];
for(const name of required)if(!names.has(name))throw new Error(`GLB is missing ${name}`);
// Rebuild in place without accumulating unreachable geometry chunks on every
// refinement run. The previous generated mesh owns the final three accessors
// and buffer views; verify that invariant before trimming the binary tail.
const coverMeshIndex=names.get('Battery_Cover_Shell_Polycarbonate').n.mesh;
const previousMesh=json.meshes[coverMeshIndex];
if(previousMesh?.name.startsWith('Battery_Shell_Partial_')){
  const primitive=previousMesh.primitives[0];
  const oldAccessorIds=[...Object.values(primitive.attributes),primitive.indices];
  const oldViewIds=oldAccessorIds.map(i=>json.accessors[i].bufferView);
  const expectedAccessors=Array.from({length:oldAccessorIds.length},(_,i)=>json.accessors.length-oldAccessorIds.length+i);
  const expectedViews=Array.from({length:oldViewIds.length},(_,i)=>json.bufferViews.length-oldViewIds.length+i);
  // A later DXF side-profile refinement may append its own accessors after
  // this mesh. Reclaim this geometry only while it still owns the binary tail;
  // otherwise leave its now-unreferenced records in place safely.
  if(oldAccessorIds.slice().sort((a,b)=>a-b).every((id,i)=>id===expectedAccessors[i])&&oldViewIds.slice().sort((a,b)=>a-b).every((id,i)=>id===expectedViews[i])){
    const trimOffset=Math.min(...oldViewIds.map(i=>json.bufferViews[i].byteOffset));
    json.accessors.splice(json.accessors.length-oldAccessorIds.length,oldAccessorIds.length);
    json.bufferViews.splice(json.bufferViews.length-oldViewIds.length,oldViewIds.length);
    binary=binary.subarray(0,trimOffset);json.buffers[0].byteLength=binary.length;
  }
}

// DXF-derived partial battery shell ending at the control/shoulder band. The
// supplied side profile sets the rolled depth; rear-view dimensions still use
// their separately documented estimates. iFixit confirms screw/clip roles.
// ExtrudeGeometry's bevel rolls outward at the largest part of the edge.
// Offset the planform inward by the fillet size so the finished cover keeps
// the same reference envelope rather than growing beyond the housing.
const edgeFillet=.00042;
const x0=-.0413+edgeFillet,x1=.0413-edgeFillet,y0=-.073493+edgeFillet,y1=.0135-edgeFillet,thickness=.0012,z0=-.01102;
const shape=new THREE.Shape();
const br=0.006-edgeFillet, topR=0.002-edgeFillet;
// Plan view follows the supplied rear orthographic diagram: broad lower
// outside corners and tight upper corners. The top edge ends at the lower
// shoulder/button band (about y=13.5 mm), not at the button centres. The side
// view is a shallow flat panel, not a fictitious thick battery-box profile.
shape.moveTo(x0+br,y0);shape.lineTo(x1-br,y0);shape.quadraticCurveTo(x1,y0,x1,y0+br);
shape.lineTo(x1,y1-topR);shape.quadraticCurveTo(x1,y1,x1-topR,y1);
shape.lineTo(x0+topR,y1);shape.quadraticCurveTo(x0,y1,x0,y1-topR);
shape.lineTo(x0,y0+br);shape.quadraticCurveTo(x0,y0,x0+br,y0);shape.closePath();
for(const [x,y,r] of [[-.03254,-.0026,.00155],[.03254,-.0026,.00155],[-.03254,-.06549,.00155],[.03254,-.06549,.00155],[0,-.069,.0045]]){
  const hole=new THREE.Path();hole.absellipse(x,y,r,r,0,Math.PI*2,true,0);shape.holes.push(hole);
}
// The cover is a molded shell, not a razor-edged flat plate. Round both
// perimeter edges with a small continuous molded fillet while preserving the
// measured outer depth envelope. The short straight land between fillets is
// intentional; it prevents the 1.2 mm backing from becoming a knife edge.
const straightLand=thickness-2*edgeFillet;
const plate=new THREE.ExtrudeGeometry(shape,{depth:straightLand,bevelEnabled:true,bevelSegments:4,bevelSize:edgeFillet,bevelThickness:edgeFillet,curveSegments:12,steps:1});
plate.translate(0,0,z0+edgeFillet);plate.computeVertexNormals();
const pieces=[plate];
function box(xa,xb,ya,yb,za,zb){
  const g=new THREE.BoxGeometry(xb-xa,yb-ya,zb-za);g.translate((xa+xb)/2,(ya+yb)/2,(za+zb)/2);pieces.push(g);
}
// Fine raised grip ribs on the removable panel's outer face, as shown in the
// supplied rear technical view. Keep them shallow so the panel still reads flush.
for(let y=-.012;y>=-.067;y-=.00425)box(-.038,.038,y-.00012,y+.00012,-.01116,-.01102);
// Shallow rails guide the 60 × 64 mm cell; end catches engage its short edges.
// They are low molded guards, not a tall rectangular cell enclosure.
box(-.0318,-.0298,-.061,-.009,-.00982,-.0081);
box(.0298,.0318,-.061,-.009,-.00982,-.0081);
box(-.028,.028,-.006,-.0042,-.00982,-.0081);
box(-.028,.028,-.066,-.0642,-.00982,-.0081);
// Two small upper hooks engage the rear-shell slots at the button-band edge.
box(-.030,-.028,.013,.0155,-.01102,-.0097);
box(.028,.030,.013,.0155,-.01102,-.0097);
const expanded=pieces.map(g=>g.index?g.toNonIndexed():g);
let geometry=mergeGeometries(expanded,false);
for(const g of expanded)if(!pieces.includes(g))g.dispose();
for(const g of pieces)g.dispose();

// Trace the battery-cover's lower side return from the Analogue guide DXF.
// It rolls from (height -68.697, depth -10.998) to (-73.493, -6.202) mm.
// Subdivide only triangles crossing that curved band before applying the
// measured depth function, so the return is real mesh geometry, not shading.
function getPolyline(lines,entityIndex){
  const pairs=[];for(let i=0;i+1<lines.length;i+=2)pairs.push([lines[i].trim(),lines[i+1].trim()]);
  let entities=false,index=-1,current=null;const all=[];
  for(let i=0;i<pairs.length;i++){
    const [code,value]=pairs[i];
    if(code==='0'&&value==='SECTION'&&pairs[i+1]?.[1]==='ENTITIES'){entities=true;i++;continue;}
    if(entities&&code==='0'&&value==='ENDSEC')break;
    if(entities&&code==='0'){if(current)all.push(current);index++;current=value==='LWPOLYLINE'?[]:null;}
    else if(current)current.push([code,value]);
  }
  if(current)all.push(current);
  return all[entityIndex].flatMap((entry,i,arr)=>entry[0]==='10'?[[Number(entry[1]),Number(arr[i+1]?.[1])]]:[]);
}
const sideDxf=await fs.readFile(path.resolve(here,'../../outputs/pocket-fusion/Guide-Right-mm.dxf'),'utf8');
const sidePoints=getPolyline(sideDxf.split(/\r?\n/),10);
const rollProfile=sidePoints.filter(([height,depth])=>height<=-68.6&&height>=-73.6&&depth<=-6.0).sort((a,b)=>a[0]-b[0]);
if(rollProfile.length<10||Math.abs(rollProfile[0][0]+73.493)>.1||Math.abs(rollProfile.at(-1)[0]+68.697)>.1)throw new Error('Guide side DXF lower battery-cover return could not be resolved');
const depthAtHeight=height=>{
  if(height<=rollProfile[0][0])return rollProfile[0][1];
  if(height>=rollProfile.at(-1)[0])return rollProfile.at(-1)[1];
  let i=1;while(rollProfile[i][0]<height)i++;
  const a=rollProfile[i-1],b=rollProfile[i],t=(height-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*t;
};
const sourcePositions=geometry.attributes.position.array,curved=[];
const splitTriangle=(a,b,c,depth=0)=>{
  const ys=[a[1],b[1],c[1]],lo=Math.min(...ys),hi=Math.max(...ys);
  const span=Math.max(0,Math.min(hi,-.068697)-Math.max(lo,-.073493));
  if(span<=.0003||depth>12){curved.push(...a,...b,...c);return;}
  const pairs=[[a,b,c],[b,c,a],[c,a,b]].sort((u,v)=>Math.abs(v[0][1]-v[1][1])-Math.abs(u[0][1]-u[1][1]));
  const [u,v,w]=pairs[0],mid=u.map((value,i)=>(value+v[i])/2);
  splitTriangle(u,mid,w,depth+1);splitTriangle(mid,v,w,depth+1);
};
for(let i=0;i<sourcePositions.length;i+=9)splitTriangle(Array.from(sourcePositions.slice(i,i+3)),Array.from(sourcePositions.slice(i+3,i+6)),Array.from(sourcePositions.slice(i+6,i+9)));
geometry.dispose();geometry=new THREE.BufferGeometry();
const curvedPositions=Float32Array.from(curved);
for(let i=0;i<curvedPositions.length;i+=3){
  const height=curvedPositions[i+1]*1000;
  if(height< -68.697){const target=depthAtHeight(height)*.001;curvedPositions[i+2]+=target-(-.010998);}
}
geometry.setAttribute('position',new THREE.BufferAttribute(curvedPositions,3));geometry.computeVertexNormals();

while(binary.length%4)binary=Buffer.concat([binary,Buffer.from([0])]);
const addView=(buf,target)=>{while(binary.length%4)binary=Buffer.concat([binary,Buffer.from([0])]);const offset=binary.length;binary=Buffer.concat([binary,buf]);const id=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buf.length,target});return id;};
const positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal');
const posBuf=Buffer.from(positions.array.buffer,positions.array.byteOffset,positions.array.byteLength),normBuf=Buffer.from(normals.array.buffer,normals.array.byteOffset,normals.array.byteLength);
const posView=addView(posBuf,34962),normalView=addView(normBuf,34962);
const uintIndices=Uint32Array.from({length:positions.count},(_,i)=>i);
const indexBuf=Buffer.from(uintIndices.buffer,uintIndices.byteOffset,uintIndices.byteLength),indexView=addView(indexBuf,34963);
const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
for(let i=0;i<positions.count;i++)for(let k=0;k<3;k++){const v=positions.getComponent(i,k);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}
const pacc=json.accessors.length;json.accessors.push({bufferView:posView,componentType:5126,count:positions.count,type:'VEC3',min,max});
const nacc=json.accessors.length;json.accessors.push({bufferView:normalView,componentType:5126,count:normals.count,type:'VEC3'});
const iacc=json.accessors.length;json.accessors.push({bufferView:indexView,componentType:5125,count:uintIndices.length,type:'SCALAR',min:[0],max:[uintIndices.length-1]});
const coverMesh=coverMeshIndex;
const rearMesh=names.get('Shell_Rear_Shell_Polycarbonate').n.mesh;
const material=json.meshes[rearMesh].primitives[0].material;
json.meshes[coverMesh].name='Battery_Shell_Partial_GuideDXF';
json.meshes[coverMesh].primitives=[{attributes:{POSITION:pacc,NORMAL:nacc},indices:iacc,material,mode:4}];
names.get('Battery_Cover_Shell_Polycarbonate').n.extras={
  dimensionsEstimate_mm:{width:82.6,bottomY:-73.493,topY:13.5,plate:1.2,batteryWell:[60,64]},
  outlineRadiiEstimate_mm:{lowerCorners:6,upperCorners:2},
  moldedEdgeFilletEstimate_mm:.42,
  dxfSideReturn_mm:{source:'Guide-Right-mm.dxf polyline 10',outerDepthStart:-10.998,outerDepthEnd:-6.202,startHeight:-68.697,endHeight:-73.493},
  attachment:'four rear screws; two upper hooks into rear-shell slots',
  dimensionStatus:'photo-derived envelope; refine against measured unit'
};
names.get('Battery_Cover').n.extras={
  part:'shell',explode:[0,-.018,-.026],dimensionStatus:'photo-derived; not manufacturing dimensions',
  source:'Guide-Right-mm.dxf polyline 10; user-supplied rear diagram and shell teardown images',
  functions:['partial removable battery shell ending at lower shoulder/button band','four screw clearances','two upper hook tabs','low battery-cell retaining rails','bottom cable clearance']
};
const newBinary=Buffer.from(binary);json.buffers[0].byteLength=newBinary.length;
const jsonBytes=Buffer.from(JSON.stringify(json));const jsonPad=(4-jsonBytes.length%4)%4;
const outJson=Buffer.concat([jsonBytes,Buffer.alloc(jsonPad,0x20)]),binPad=(4-newBinary.length%4)%4,outBin=Buffer.concat([newBinary,Buffer.alloc(binPad)]);
const header=Buffer.alloc(12);header.write('glTF',0);header.writeUInt32LE(2,4);
const jh=Buffer.alloc(8);jh.writeUInt32LE(outJson.length,0);jh.writeUInt32LE(0x4e4f534a,4);
const bh=Buffer.alloc(8);bh.writeUInt32LE(outBin.length,0);bh.writeUInt32LE(0x004e4942,4);
const total=12+jh.length+outJson.length+bh.length+outBin.length;header.writeUInt32LE(total,8);
await fs.writeFile(asset,Buffer.concat([header,jh,outJson,bh,outBin]));
await fs.writeFile(path.resolve(here,'../public/assets/pocket-v2/battery-shell-estimate.json'),JSON.stringify({component:'Battery_Cover_Shell_Polycarbonate',units:'mm',estimated_envelope:{width:82.6,bottom_y:-73.493,top_y:13.5,plate_thickness:1.2},estimated_outline_radii:{lower_corners:6,upper_corners:2},measured_dxf_side_return:{source:'../../outputs/pocket-fusion/Guide-Right-mm.dxf',polyline:10,start:[-68.697,-10.998],end:[-73.493,-6.202]},estimated_molded_edge_fillet:0.42,estimated_battery_seat:{width:60,height:64,center_y:-35},construction:['partial lower-rear shell ending at the lower shoulder/button band','rounded perimeter edge detail','DXF-traced 4.8 mm lower return in side view','four screw clearances with softened edges','two upper hook tabs','low battery-cell retaining rails and end catches','small bottom cable clearance'],sources:['User supplied Guide-Left-mm.dxf and Guide-Right-mm.dxf','User supplied rear cover/battery drawing','User supplied fully disassembled shell photo','User supplied inner-shell teardown photos'],confidence:'rear side return is taken from the guide DXF; panel planform radii, wall and hidden clearances remain approximate',review_rule:'Use the supplied guide DXFs as geometry authority; Fusion is only a secondary check. Pass both side views and rear/top/bottom views using outputs/pocket-fusion/REAR-SHELL-REFERENCE-CHECKLIST.md'},null,2)+'\n');
console.log(JSON.stringify({mesh:'Battery_Shell_Partial_GuideDXF',vertices:positions.count,triangles:uintIndices.length/3,bounds_m:{min,max}}));
