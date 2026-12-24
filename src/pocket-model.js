import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Metres, Y-up, front +Z. GLB extras define part roles and animation vectors. */
export async function loadPocketModel() {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/pocket-v2/pocket-v2.glb?revision=4.8`);
  return preparePocketModel(scene);
}

export function preparePocketModel(scene) {
  scene.name = 'Pocket';
  const parts = [], controls = [], shells = [], glass = [], buttonCaps = [];
  const buttonCapNames = /^(?:Button_[ABXY]_Cap|Button_(?:Start|Select|Analogue)_Cap|Power_Cap|Button_Volume_(?:Up|Down)_Cap|DPad|Shoulder_[LR]_Cap)$/;
  const originalButtonMaterials = new Map();
  const nodes = new Map();
  scene.traverse(node => {
    nodes.set(node.name, node);
    if (node.userData.part) {
      node.userData.restPosition = node.position.clone();
      node.userData.restQuaternion = node.quaternion.clone();
      node.userData.press = 0;
      parts.push(node);
      if (node.userData.part === 'control') controls.push(node);
    }
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material.name === 'Shell_Polycarbonate') shells.push(node);
    if (node.material.name === 'Cover_Glass') glass.push(node);
    if (buttonCapNames.test(node.name)) {
      buttonCaps.push(node);
      originalButtonMaterials.set(node, node.material);
    }
  });
  const surface = nodes.get('Screen_Surface');
  // Display is self-lit: product lights and exposure must not wash out the UI.
  surface.material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  let explosion = 0;
  const setExplosion = value => { explosion = THREE.MathUtils.clamp(Number(value), 0, 1); update(0); };
  function update(delta, dpadDirection) {
    for (const part of parts) {
      const data = part.userData;
      data.press *= Math.exp(-Math.min(delta, .1) * 13);
      part.position.copy(data.restPosition).addScaledVector(new THREE.Vector3(...data.explode), explosion);
      part.quaternion.copy(data.restQuaternion);
      if (data.pressAxis) part.position.addScaledVector(new THREE.Vector3(...data.pressAxis), data.press * data.travel);
      if (data.hingeAxis) part.rotateOnAxis(new THREE.Vector3(...data.hingeAxis), data.press * (data.hingeAngle ?? .11));
      if (part.name === 'DPad_Pivot' && dpadDirection) {
        part.rotation.x += dpadDirection.y * data.press * .1;
        part.rotation.y -= dpadDirection.x * data.press * .1;
      }
    }
  }
  function setScreenTexture(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false; // Blender glTF export uses upper-left texture coordinates.
    surface.material.map = texture;
    surface.material.needsUpdate = true;
  }
  function setGlassMode(mode) {
    for (const mesh of glass) {
      mesh.visible = mode !== 'direct';
      // Simulated cover has no extra refraction pass; highlights remain independent.
      const previous = mesh.material;
      mesh.material = mode === 'physical'
        ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, opacity: 1, roughness: .065, ior: 1.46, thickness: .0015, envMapIntensity: .35 })
        : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .035, roughness: .13, metalness: .1, depthWrite: false, envMapIntensity: .25 });
      previous.dispose();
    }
    // Remain selectable even in direct mode; visible glass is never used for input.
  }
  function setFinish(color, translucent = false, metallic = false, look = 'polished') {
    const looks = {
      polished: { roughness:.04, transmission:.98, coat:.22, coatRoughness:.12, thickness:.0008, ior:1.49 },
      satin: { roughness:.09, transmission:.92, coat:.08, coatRoughness:.3, thickness:.0009, ior:1.49 },
      haze: { roughness:.45, transmission:.55, coat:.02, coatRoughness:.5, thickness:.0018, ior:1.49 },
    };
    const surface = looks[look] ?? looks.polished;
    const material = new THREE.MeshPhysicalMaterial({
      color, roughness: translucent ? surface.roughness : metallic ? .38 : .4,
      metalness: metallic ? .95 : 0, transmission: translucent ? surface.transmission : 0,
      opacity: 1, transparent: false, thickness: translucent ? surface.thickness : .0016, ior: surface.ior,
      clearcoat: translucent ? surface.coat : .15, clearcoatRoughness:surface.coatRoughness, envMapIntensity: .65,
    });
    if(translucent&&look==='satin') {
      // Tiny, stable object-space roughness variation suggests molded ABS grain
      // without adding the cloudy blur of a heavily frosted surface.
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vTauObjectPosition;');
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTauObjectPosition=position;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vTauObjectPosition;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat tauGrain=sin(vTauObjectPosition.x*1450.0+sin(vTauObjectPosition.y*1130.0))*sin(vTauObjectPosition.y*1370.0+vTauObjectPosition.z*910.0);\nroughnessFactor=clamp(roughnessFactor+tauGrain*0.025,0.04,0.75);');
      };
      material.customProgramCacheKey=()=> 'tau-satin-abs-micrograin-v1';
    }
    // Translucent colorways use the same ABS finish on shell and exposed button caps.
    // Their independent meshes and control motion stay intact.
    if (translucent) buttonCaps.forEach(mesh => { mesh.material = material; });
    else buttonCaps.forEach(mesh => { mesh.material = originalButtonMaterials.get(mesh); });
    // These are shared per finish; release the replaced shell material once.
    const previous = new Set(shells.map(mesh => mesh.material));
    shells.forEach(mesh => { mesh.material = material; });
    previous.forEach(old => old.dispose());
  }
  function controlFor(object) {
    while (object && object !== scene) {
      if (object.userData.part === 'control') return object;
      object = object.parent;
    }
    return null;
  }
  setGlassMode('simulated');
  return { scene, parts, controls, shells, glass, buttonCaps, nodes, surface, setExplosion, update, setScreenTexture, setGlassMode, setFinish, controlFor };
}
