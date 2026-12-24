import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const controlsByName = new Map([
  ['A', 'play'], ['B', 'pause'], ['X', 'meter'], ['Y', 'theme'],
  ['Select', 'previous'], ['Analogue', 'play'], ['Start', 'next'],
  ['Power', 'play'], ['Volume up', 'louder'], ['Volume down', 'quieter'],
  ['L shoulder', 'previous'], ['R shoulder', 'next'], ['D-pad', 'direction'],
]);

function coverPrint(source) {
  const ink = new THREE.MeshBasicMaterial({
    map: source.map, alphaMap: source.transmissionMap, alphaTest: .5,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1,
  });
  ink.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphamap_fragment>', `
      float aperture = texture2D(alphaMap, vAlphaMapUv).r;
      diffuseColor.a *= 1.0 - aperture;
      diffuseColor.rgb = max(vec3(0.0), diffuseColor.rgb - vec3(aperture));
    `);
  };
  return ink;
}

export async function loadHeroPocket(texture) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}assets/pocket-assembly/pocket-body.web.glb`);
  const controls = new Map();
  const finishMaterials = new Set();
  const capMaterials = new Map();
  const glass = new Set();
  texture.flipY = false;
  const screen = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  let hasDisplay = false;

  // The assembly root converts millimetres to metres and points local +Y out of the face.
  scene.traverse(node => {
    const name = node.userData.control ?? node.name.replaceAll('_', ' ');
    if (controlsByName.has(name)) {
      controls.set(node, {
        node, name, action: controlsByName.get(name), held: false, depth: 0,
        position: node.position.clone(), rotation: node.quaternion.clone(),
        axis: new THREE.Vector3(...(node.userData.pressAxis ??
          (/^(Power|Volume)/.test(name) ? [1, 0, 0] : [0, -1, 0]))),
        travel: node.userData.switchApproachMm ?? (/^(Power|Volume)/.test(name) ? .65 : .55),
      });
    }
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const refine = material => {
      switch (material.name) {
        case 'LCD_CONTENT':
          hasDisplay = true;
          node.castShadow = false;
          return screen;
        case 'Inactive LCD polarizer':
          return new THREE.MeshBasicMaterial({ color: 0x030303 });
        case 'Glass underside • printed aperture':
          glass.add(node);
          node.castShadow = false;
          return coverPrint(material);
        case 'Optical cover glass':
          glass.add(node);
          node.castShadow = false;
          return new THREE.MeshPhysicalMaterial({
            color: 0x000000, roughness: .12, transparent: true, depthWrite: false,
            blending: THREE.AdditiveBlending, opacity: .25,
          });
        case 'Molded front polycarbonate':
        case 'Translucent smoke polycarbonate':
          let plastic = material;
          if (controls.has(node)) {
            if (!capMaterials.has(material)) capMaterials.set(material, material.clone());
            plastic = capMaterials.get(material);
          }
          if (!plastic.isMeshPhysicalMaterial) {
            plastic = THREE.MeshStandardMaterial.prototype.copy.call(new THREE.MeshPhysicalMaterial(), plastic);
          }
          finishMaterials.add(plastic);
          return plastic;
        default:
          return material;
      }
    };
    node.material = Array.isArray(node.material) ? node.material.map(refine) : refine(node.material);
  });
  if (!hasDisplay || controls.size !== controlsByName.size) {
    throw new Error('The Pocket assembly is missing its LCD or button nodes.');
  }

  const localHit = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const tiltAxis = new THREE.Vector3();
  function pick(raycaster) {
    const hit = raycaster.intersectObject(scene, true).find(({ object }) => object.visible && !glass.has(object));
    for (let node = hit?.object; node; node = node.parent) {
      const control = controls.get(node);
      if (!control) continue;
      if (control.action !== 'direction') return { control, action: control.action };
      node.worldToLocal(localHit.copy(hit.point));
      const { x, z } = localHit;
      const direction = Math.abs(x) > Math.abs(z) ? (x > 0 ? 'right' : 'left') : (z > 0 ? 'down' : 'up');
      return { control, direction, action: direction };
    }
    return null;
  }

  function update(delta) {
    const release = Math.exp(-delta * 17);
    for (const control of controls.values()) {
      const { node, axis, travel, position, rotation, direction } = control;
      control.depth = control.held ? 1 : control.depth * release;
      node.position.copy(position).addScaledVector(axis, travel * control.depth);
      node.quaternion.copy(rotation);
      if (direction) {
        tiltAxis.set(direction === 'down' ? 1 : direction === 'up' ? -1 : 0, 0,
          direction === 'left' ? 1 : direction === 'right' ? -1 : 0);
        node.quaternion.multiply(tilt.setFromAxisAngle(tiltAxis, .085 * control.depth));
      }
    }
  }

  function press(name, direction, held = false) {
    const control = [...controls.values()].find(control => control.name === name);
    if (!control) return;
    control.held = held;
    control.depth = 1;
    control.direction = direction;
  }

  return { scene, finishMaterials, capMaterials: new Set(capMaterials.values()), pick, press, update };
}
