import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const project=path.resolve(here,'..');
const root=path.resolve(project,'..');
const asset=path.resolve(project,'public/assets/pocket-v2/pocket-v2.glb');
const sources=['Guide-Left-mm.dxf','Guide-Right-mm.dxf'].map(n=>path.resolve(root,'outputs/pocket-fusion',n));

function readDxfPolyline(file, polylineIndex){
  const lines=requireText(file).split(/\r?\n/);
  const pairs=[]; for(let i=0;i+1<lines.length;i+=2)pairs.push([lines[i].trim(),lines[i+1].trim()]);
  let entities=false,index=-1,current=null;const found=[];
  for(let i=0;i<pairs.length;i++){
    const [code,value]=pairs[i];
    if(code==='0'&&value==='SECTION'&&pairs[i+1]?.[1]==='ENTITIES'){entities=true;i++;continue;}
    if(entities&&code==='0'&&value==='ENDSEC')break;
    if(entities&&code==='0'){
      if(current)found.push(current);
      index++;current=value==='LWPOLYLINE'?[]:null;
    }else if(current)current.push([code,value]);
  }
  if(current)found.push(current);
  const entity=found[polylineIndex];if(!entity)throw new Error(`${file}: missing side-profile polyline ${polylineIndex}`);
  const points=[];
  for(let i=0;i<entity.length;i++)if(entity[i][0]==='10')points.push([Number(entity[i][1]),Number(entity[i+1]?.[1])]);
  return points;
}

// Keep synchronous text access local to avoid ambiguity in the DXF parser.
function requireText(file){return require('node:fs').readFileSync(file,'utf8');}
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);

// In the authoritative side DXFs, the long rear-shell contour is entity 13
// (left) and entity 10 (right). Its first rounded shoulder arc defines the
// upper rear-depth limit. The short tail closes the contour at y=19.4 mm.
const left=readDxfPolyline(sources[0],13),right=readDxfPolyline(sources[1],10);
const arc=points=>{
  const p=points.slice(0,29).map(([height,depth])=>[depth,height]);
  p.push([0,19.405]);
  p.sort((a,b)=>a[0]-b[0]);
  const unique=[];for(const point of p){const old=unique.at(-1);if(old&&Math.abs(old[0]-point[0])<1e-6)old[1]=Math.max(old[1],point[1]);else unique.push(point);}
  return unique;
};
const profile=arc(left),rightProfile=arc(right);
if(profile.length!==rightProfile.length||profile.some((p,i)=>Math.abs(p[0]-rightProfile[i][0])>.03||Math.abs(p[1]-rightProfile[i][1])>.03))throw new Error('Left and right DXF shoulder profiles differ by more than 0.03 mm; inspect the drawings before rebuilding');
const bytes=await fs.readFile(asset);
if(bytes.toString('ascii',0,4)!=='glTF')throw new Error('Input is not a GLB');
const jsonLength=bytes.readUInt32LE(12),json=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
const binHead=20+jsonLength,binLength=bytes.readUInt32LE(binHead);let binary=Buffer.from(bytes.subarray(binHead+8,binHead+8+binLength));
const nodes=new Map(json.nodes.map((n,i)=>[n.name,{node:n,index:i}]));
const rear=nodes.get('Shell_Rear_Shell_Polycarbonate')?.node;
if(!rear?.mesh)throw new Error('GLB is missing the rear shell mesh');
const mesh=json.meshes[rear.mesh],primitive=mesh.primitives[0];
const positionAccessor=json.accessors[primitive.attributes.POSITION],normalAccessor=json.accessors[primitive.attributes.NORMAL],indexAccessor=json.accessors[primitive.indices];
function accessorArray(accessor){
  const view=json.bufferViews[accessor.bufferView],start=(view.byteOffset||0)+(accessor.byteOffset||0),count=accessor.count*3;
  if(accessor.componentType!==5126)throw new Error('Expected float vertex accessor');
  return new Float32Array(binary.buffer,binary.byteOffset+start,count).slice();
}
const positions=accessorArray(positionAccessor),normals=accessorArray(normalAccessor);
const indexView=json.bufferViews[indexAccessor.bufferView],indexStart=(indexView.byteOffset||0)+(indexAccessor.byteOffset||0),indexCount=indexAccessor.count;
const indices=indexAccessor.componentType===5123?new Uint16Array(binary.buffer,binary.byteOffset+indexStart,indexCount).slice():new Uint32Array(binary.buffer,binary.byteOffset+indexStart,indexCount).slice();
const vector=(source,i)=>[source[i*3],source[i*3+1],source[i*3+2]];
const sample=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const outP=[],outN=[],outI=[];
const pushVertex=(p,n)=>{outP.push(...p);outN.push(...n);return outP.length/3-1;};
const clip=(polygon,evaluate)=>{
  const clipped=[];
  for(let k=0;k<polygon.length;k++){
    const a=polygon[k],b=polygon[(k+1)%polygon.length],fa=evaluate(a.p),fb=evaluate(b.p),ina=fa>=-1e-8,inb=fb>=-1e-8;
    if(ina&&inb)clipped.push(b);
    else if(ina&&!inb){const t=fa/(fa-fb);clipped.push({p:sample(a.p,b.p,t),n:sample(a.n,b.n,t)});}
    else if(!ina&&inb){const t=fa/(fa-fb);clipped.push({p:sample(a.p,b.p,t),n:sample(a.n,b.n,t)},b);}
  }
  return clipped;
};
for(let tri=0;tri<indices.length;tri+=3){
  const original=[];for(let k=0;k<3;k++){const id=indices[tri+k];original.push({p:vector(positions,id),n:vector(normals,id)});}
  // Intersect against each DXF line segment as its own vertical slab. This
  // preserves the sampled circular shoulder arc instead of smoothing it into
  // a coarse, over-high diagonal cut between original mesh vertices.
  for(let s=0;s+1<profile.length;s++){
    const [z0,h0]=profile[s],[z1,h1]=profile[s+1],slope=(h1-h0)/(z1-z0);
    let clipped=clip(original,p=>p[2]*1000-z0);
    if(clipped.length<3)continue;
    clipped=clip(clipped,p=>z1-p[2]*1000);if(clipped.length<3)continue;
    clipped=clip(clipped,p=>h0+slope*(p[2]*1000-z0)-p[1]*1000);if(clipped.length<3)continue;
    for(let i=1;i+1<clipped.length;i++){
      for(const v of [clipped[0],clipped[i],clipped[i+1]]){
        const len=Math.hypot(...v.n)||1;pushVertex(v.p,v.n.map(x=>x/len));
      }
      const end=outP.length/3;outI.push(end-3,end-2,end-1);
    }
  }
}
if(!outI.length)throw new Error('DXF side profile clipping removed the complete rear shell');
while(binary.length%4)binary=Buffer.concat([binary,Buffer.from([0])]);
const addView=(buffer,target)=>{while(binary.length%4)binary=Buffer.concat([binary,Buffer.from([0])]);const offset=binary.length;binary=Buffer.concat([binary,buffer]);const i=json.bufferViews.length;json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buffer.length,target});return i;};
const asBuffer=array=>Buffer.from(array.buffer,array.byteOffset,array.byteLength);
const pArray=Float32Array.from(outP),nArray=Float32Array.from(outN),iArray=Uint32Array.from(outI);
const pv=addView(asBuffer(pArray),34962),nv=addView(asBuffer(nArray),34962),iv=addView(asBuffer(iArray),34963);
const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
for(let i=0;i<pArray.length;i+=3)for(let k=0;k<3;k++){min[k]=Math.min(min[k],pArray[i+k]);max[k]=Math.max(max[k],pArray[i+k]);}
const pa=json.accessors.length;json.accessors.push({bufferView:pv,componentType:5126,count:pArray.length/3,type:'VEC3',min,max});
const na=json.accessors.length;json.accessors.push({bufferView:nv,componentType:5126,count:nArray.length/3,type:'VEC3'});
const ia=json.accessors.length;json.accessors.push({bufferView:iv,componentType:5125,count:iArray.length,type:'SCALAR',min:[0],max:[iArray.length-1]});
mesh.name='Shell_Rear_DXF_Profiled_GuideMesh';primitive.attributes.POSITION=pa;primitive.attributes.NORMAL=na;primitive.indices=ia;
rear.extras={...(rear.extras||{}),sideProfileSource:'Guide-Left-mm.dxf polyline 13; Guide-Right-mm.dxf polyline 10',sourceUnits:'mm',upperRearEnvelopeDerived_mm:{depthBreakpoints:profile.map(([depth,height])=>({depth,height})),method:'clip rear-shell mesh to the DXF shoulder return; preserve the full source rear mesh below the traced side boundary'},authority:'User-supplied Analogue Pocket guide DXFs; Fusion excluded as a geometry authority'};
const outJsonBytes=Buffer.from(JSON.stringify(json)),outJsonPad=(4-outJsonBytes.length%4)%4,outJson=Buffer.concat([outJsonBytes,Buffer.alloc(outJsonPad,0x20)]),binPad=(4-binary.length%4)%4,outBin=Buffer.concat([binary,Buffer.alloc(binPad)]);
const header=Buffer.alloc(12);header.write('glTF',0);header.writeUInt32LE(2,4);
const jh=Buffer.alloc(8);jh.writeUInt32LE(outJson.length,0);jh.writeUInt32LE(0x4e4f534a,4);const bh=Buffer.alloc(8);bh.writeUInt32LE(outBin.length,0);bh.writeUInt32LE(0x004e4942,4);
header.writeUInt32LE(12+jh.length+outJson.length+bh.length+outBin.length,8);
await fs.writeFile(asset,Buffer.concat([header,jh,outJson,bh,outBin]));
await fs.writeFile(path.resolve(project,'public/assets/pocket-v2/rear-side-profile-source.json'),JSON.stringify({component:'Shell_Rear_Shell_Polycarbonate',units:'mm',left_dxf:{file:path.basename(sources[0]),polyline:13},right_dxf:{file:path.basename(sources[1]),polyline:10},upper_return_profile:profile.map(([depth,height])=>({depth,height})),rear_shell_height_bounds_m:{min:min[1],max:max[1]},method:'clip rear-shell mesh at the traced upper shoulder contour',fusion_used_as_authority:false},null,2)+'\n');
console.log(JSON.stringify({mesh:mesh.name,sourceVertices:positionAccessor.count,outputVertices:pArray.length/3,triangles:iArray.length/3,dxFProfilePoints:profile.length,depthHeightEnvelope_mm:profile.map(([depth,height])=>[+depth.toFixed(3),+height.toFixed(3)]),bounds_m:{min,max}}));
