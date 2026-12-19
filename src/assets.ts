import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { LightingPreset } from './environment';

export interface LoadedPBR {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface RealAssetBundle {
  hdris: Record<'golden' | 'noon' | 'dusk', THREE.DataTexture>;
  asphaltRoad: LoadedPBR; // Real photographed asphalt_02 + weathered Italian lane lines
  cliff: LoadedPBR;       // Real photographed cliff_side 2K PBR
  hillside: LoadedPBR;    // Real photographed Mediterranean grass & limestone rock PBR
  stone: LoadedPBR;       // Real photographed castle_wall_varriation PBR
  roof: LoadedPBR;        // Real photographed clay_roof_tiles_02 PBR
  plaster: LoadedPBR;     // Real photographed painted_plaster_wall PBR
  ferrariAO: THREE.Texture;

  ferrariGLB: THREE.Group;
  villaA: THREE.Group;
  villaB: THREE.Group;
  villaC: THREE.Group;
  church: THREE.Group;
  cypress: THREE.Group;
  stonePine: THREE.Group;
  coastalOak: THREE.Group;
  medShrub: THREE.Group;
  jungleTree: THREE.Group;
  junglePalm: THREE.Group;
  jungleFern: THREE.Group;
  trafficGT: THREE.Group;
  rockFace: THREE.Group;
  streetLamp: THREE.Group;
}

const texLoader = new THREE.TextureLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./assets/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);
const rgbeLoader = new RGBELoader();

function loadTex(url: string, srgb: boolean, repeatX = 1, repeatY = 1): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    texLoader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 16;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

async function loadPBR(folder: string, repeatX = 1, repeatY = 1): Promise<LoadedPBR> {
  const base = `./assets/textures/${folder}`;
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTex(`${base}/diff.jpg`, true, repeatX, repeatY),
    loadTex(`${base}/nor.jpg`, false, repeatX, repeatY),
    loadTex(`${base}/rough.jpg`, false, repeatX, repeatY),
  ]);
  return { map, normalMap, roughnessMap };
}

function loadHDRI(url: string): Promise<THREE.DataTexture> {
  return new Promise((resolve, reject) => {
    rgbeLoader.load(
      url,
      (hdr) => {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        resolve(hdr);
      },
      undefined,
      reject
    );
  });
}

function loadGLTF(url: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      reject
    );
  });
}

/**
 * Composite weathered authentic Italian highway lines & worn tire-track sheen
 * directly over the REAL photographed 2K Poly Haven asphalt_02 diffuse image!
 */
function buildItalianHighwayDiffuse(photoTex: THREE.Texture): THREE.CanvasTexture {
  const img = photoTex.image as HTMLImageElement;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Draw real photographed 2K asphalt base tiled 2x across width for realistic aggregate scale
  ctx.drawImage(img, 0, 0, size * 0.5, size);
  ctx.drawImage(img, size * 0.5, 0, size * 0.5, size);

  // Subtle dark realistic rubber tire-track darkening in both Italian lanes
  const drawTrack = (cx: number) => {
    const g = ctx.createLinearGradient(cx - 58, 0, cx + 58, 0);
    g.addColorStop(0, 'rgba(10, 11, 14, 0)');
    g.addColorStop(0.5, 'rgba(10, 11, 14, 0.28)');
    g.addColorStop(1, 'rgba(10, 11, 14, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 58, 0, 116, size);
  };
  drawTrack(size * 0.25);
  drawTrack(size * 0.37);
  drawTrack(size * 0.63);
  drawTrack(size * 0.75);

  // Subtle sun-bleached limestone dust along extreme highway shoulder edges
  const leftDust = ctx.createLinearGradient(0, 0, 62, 0);
  leftDust.addColorStop(0, 'rgba(176, 162, 138, 0.42)');
  leftDust.addColorStop(1, 'rgba(176, 162, 138, 0)');
  ctx.fillStyle = leftDust;
  ctx.fillRect(0, 0, 62, size);

  const rightDust = ctx.createLinearGradient(size, 0, size - 62, 0);
  rightDust.addColorStop(0, 'rgba(176, 162, 138, 0.42)');
  rightDust.addColorStop(1, 'rgba(176, 162, 138, 0)');
  ctx.fillStyle = rightDust;
  ctx.fillRect(size - 62, 0, 62, size);

  // Crisp weathered Italian solid white edge stripes
  ctx.fillStyle = 'rgba(235, 232, 222, 0.84)';
  ctx.fillRect(size * 0.056, 0, 14, size);
  ctx.fillRect(size * 0.944 - 14, 0, 14, size);

  // Dashed Italian center highway dividing line
  ctx.fillStyle = 'rgba(236, 233, 224, 0.82)';
  for (let y = 0; y < size; y += 256) {
    ctx.fillRect(size * 0.5 - 6, y + 32, 12, 112);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/** Bind shared real Poly Haven PBR maps onto villas/church and tune embedded real photogrammetry foliage materials */
function bindSharedWorldMaterials(
  root: THREE.Group,
  plaster: LoadedPBR,
  stone: LoadedPBR,
  roof: LoadedPBR,
  cliff: LoadedPBR
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    if (mat.name.includes('__plaster')) {
      mat.map = plaster.map;
      mat.normalMap = plaster.normalMap;
      mat.normalScale.set(0.85, 0.85);
      mat.roughnessMap = plaster.roughnessMap;
      mat.roughness = 0.90;
      mat.envMapIntensity = 0.34;
      mat.needsUpdate = true;
    } else if (mat.name.includes('__stone')) {
      mat.map = stone.map;
      mat.normalMap = stone.normalMap;
      mat.normalScale.set(0.95, 0.95);
      mat.roughnessMap = stone.roughnessMap;
      mat.roughness = 0.95;
      mat.envMapIntensity = 0.30;
      mat.needsUpdate = true;
    } else if (mat.name.includes('__roof')) {
      mat.map = roof.map;
      mat.normalMap = roof.normalMap;
      mat.normalScale.set(1.0, 1.0);
      mat.roughnessMap = roof.roughnessMap;
      mat.roughness = 0.84;
      mat.envMapIntensity = 0.36;
      mat.needsUpdate = true;
    } else if (mat.name.includes('__bark')) {
      mat.map = cliff.map;
      mat.normalMap = cliff.normalMap;
      mat.normalScale.set(1.25, 1.25);
      mat.roughnessMap = cliff.roughnessMap;
      mat.roughness = 0.94;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.16;
      mat.needsUpdate = true;
    } else if (mat.name.includes('__foliageCard') || mat.name.includes('__realFoliage')) {
      if (mat.map) {
        mat.map.anisotropy = 8;
        mat.map.colorSpace = THREE.SRGBColorSpace;
      }
      const isBakedBough = mat.name.includes('RealBough');
      // Deepen EEVEE-baked bough albedo to rich natural sunlit rainforest chlorophyll green & crisp airy leaf silhouettes!
      if (isBakedBough) {
        mat.color.setRGB(0.46, 0.58, 0.36);
        mat.alphaTest = 0.46;
      } else {
        mat.alphaTest = 0.32;
      }
      mat.transparent = false;
      mat.depthWrite = true;
      mat.side = THREE.DoubleSide;
      mat.roughness = 0.76;
      mat.metalness = 0.0;
      mat.envMapIntensity = 0.28;
      mat.vertexColors = Boolean(obj.geometry.attributes.color);
      mat.needsUpdate = true;
    } else if (mat.map) {
      // Preserve embedded real Poly Haven photogrammetry bark & branch maps cleanly!
      mat.map.anisotropy = 8;
      mat.metalness = Math.min(mat.metalness, 0.05);
      mat.envMapIntensity = 0.26;
      mat.needsUpdate = true;
    }
  });
}

export async function loadRealAssetBundle(): Promise<RealAssetBundle> {
  const [
    hdriGolden,
    hdriNoon,
    hdriDusk,
    asphaltPhoto,
    cliff,
    hillside,
    stone,
    roof,
    plaster,
    ferrariAO,
    ferrariGLB,
    villaA,
    villaB,
    villaC,
    church,
    cypress,
    stonePine,
    coastalOak,
    medShrub,
    jungleTree,
    junglePalm,
    jungleFern,
    trafficGT,
    rockFace,
    streetLamp,
  ] = await Promise.all([
    loadHDRI('./assets/hdris/golden.hdr'),
    loadHDRI('./assets/hdris/noon.hdr'),
    loadHDRI('./assets/hdris/dusk.hdr'),
    loadPBR('asphalt', 2, 1),
    loadPBR('cliff', 1, 1),
    loadPBR('hillside', 1, 1),
    loadPBR('stone', 1, 1),
    loadPBR('roof', 1, 1),
    loadPBR('plaster', 1, 1),
    loadTex('./assets/textures/ferrari_ao.png', true, 1, 1),
    loadGLTF('./assets/models/ferrari_458_italia.glb'),
    loadGLTF('./assets/models/positano_villa_a.glb'),
    loadGLTF('./assets/models/positano_villa_b.glb'),
    loadGLTF('./assets/models/positano_villa_c.glb'),
    loadGLTF('./assets/models/positano_church.glb'),
    loadGLTF('./assets/models/tuscan_cypress.glb'),
    loadGLTF('./assets/models/stone_pine.glb'),
    loadGLTF('./assets/models/coastal_oak_tree.glb'),
    loadGLTF('./assets/models/med_shrub.glb'),
    loadGLTF('./assets/models/jungle_canopy_tree.glb'),
    loadGLTF('./assets/models/jungle_palm.glb'),
    loadGLTF('./assets/models/jungle_fern.glb'),
    loadGLTF('./assets/models/traffic_gt.glb'),
    loadGLTF('./assets/models/rock_face_opt.glb'),
    loadGLTF('./assets/models/street_lamp_opt.glb'),
  ]);

  // Composite Italian lane markings onto real photographed 2K asphalt
  const roadDiff = buildItalianHighwayDiffuse(asphaltPhoto.map);
  asphaltPhoto.normalMap.repeat.set(2, 1);
  asphaltPhoto.roughnessMap.repeat.set(2, 1);

  for (const mdl of [
    villaA,
    villaB,
    villaC,
    church,
    cypress,
    stonePine,
    coastalOak,
    medShrub,
    jungleTree,
    junglePalm,
    jungleFern,
  ]) {
    bindSharedWorldMaterials(mdl, plaster, stone, roof, cliff);
  }

  return {
    hdris: {
      golden: hdriGolden,
      noon: hdriNoon,
      dusk: hdriDusk,
    },
    asphaltRoad: {
      map: roadDiff,
      normalMap: asphaltPhoto.normalMap,
      roughnessMap: asphaltPhoto.roughnessMap,
    },
    cliff,
    hillside,
    stone,
    roof,
    plaster,
    ferrariAO,
    ferrariGLB,
    villaA,
    villaB,
    villaC,
    church,
    cypress,
    stonePine,
    coastalOak,
    medShrub,
    jungleTree,
    junglePalm,
    jungleFern,
    trafficGT,
    rockFace,
    streetLamp,
  };
}
