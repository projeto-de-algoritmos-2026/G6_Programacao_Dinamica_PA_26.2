import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from './assetUrl.js';

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(1.45, 1.35, 2.75);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.95, 0);
controls.enableDamping = true;
controls.update();

const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.2);
const key = new THREE.DirectionalLight(0xfff5e4, 2.0);
key.position.set(3, 5, 4);
const rim = new THREE.DirectionalLight(0x60a5fa, 1.2);
rim.position.set(-3, 3, -3);
scene.add(hemi, key, rim);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1.1, 32),
  new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.85, metalness: 0.05 }),
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const loader = new GLTFLoader();
let mixer: THREE.AnimationMixer | null = null;
let swatModel: THREE.Object3D | null = null;
let loaded = false;

function colorSwat(hex: string) {
  if (!swatModel) return;
  const mainColor = new THREE.Color(hex);
  const darkGear = mainColor.clone().lerp(new THREE.Color(0x14171d), 0.78);
  swatModel.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.name === 'Swat') {
        mat.color.copy(mainColor);
      } else if (mat.name === 'Swat_Black') {
        mat.color.copy(darkGear);
      } else if (mat.name === 'Visor') {
        mat.color.setHex(0x06090e);
        mat.roughness = 0.28;
        mat.metalness = 0.35;
      }
    }
  });
}

Promise.all([
  loader.loadAsync(assetUrl('/models/player_swat.glb')),
  loader.loadAsync(assetUrl('/models/player.glb')),
  loader.loadAsync(assetUrl('/models/weapon_rifle.glb')),
]).then(([swatGltf, animGltf, gunGltf]) => {
  const model = swatGltf.scene;
  swatModel = model;
  colorSwat('#eab308');

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  model.scale.multiplyScalar(1.78 / Math.max(0.001, size.y));
  model.updateMatrixWorld(true);
  const sBox = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  sBox.getCenter(center);
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= sBox.min.y;
  scene.add(model);

  mixer = new THREE.AnimationMixer(model);
  const rawClip =
    THREE.AnimationClip.findByName(animGltf.animations, 'CharacterArmature|Idle_Gun_Pointing') ||
    animGltf.animations[0];
  if (rawClip) {
    const tracks = rawClip.tracks
      .filter((tr) => tr.name.endsWith('.quaternion') && !tr.name.startsWith('PT.'))
      .map((tr) => {
        const c = tr.clone();
        if (c.name.startsWith('Body.')) c.name = c.name.replace(/^Body\./, 'Hips.');
        return c;
      });
    const act = mixer.clipAction(new THREE.AnimationClip(rawClip.name, rawClip.duration, tracks));
    act.play();
    mixer.update(0.2);
  }

  const gun = gunGltf.scene;
  gun.updateMatrixWorld(true);
  const gBox = new THREE.Box3().setFromObject(gun);
  const gSize = new THREE.Vector3();
  gBox.getSize(gSize);
  gun.scale.multiplyScalar(0.72 / Math.max(gSize.x, gSize.y, gSize.z));
  gun.rotation.y = -Math.PI / 2;

  const handBone = model.getObjectByName('HandR') || model.getObjectByName('Hand.R');
  const midBone = model.getObjectByName('Middle2R') || model.getObjectByName('Middle2.R');
  if (handBone) {
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    handBone.getWorldScale(ws);
    handBone.getWorldQuaternion(wq);
    const inv = 1 / Math.max(0.0001, ws.x);
    const socket = new THREE.Group();
    socket.scale.setScalar(inv);
    socket.quaternion.copy(wq).invert();
    if (midBone && midBone.parent === handBone) {
      socket.position.copy(midBone.position).multiplyScalar(0.52);
    }
    gun.position.set(0, 0.042, 0.085);
    socket.add(gun);
    handBone.add(socket);
  } else {
    scene.add(gun);
  }

  loaded = true;
  (window as unknown as { __PREVIEW_READY__?: boolean }).__PREVIEW_READY__ = true;
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (mixer && loaded) mixer.update(dt * 0.4);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.getElementById('suit-color')?.addEventListener('input', (e) => {
  colorSwat((e.target as HTMLInputElement).value);
});

let transparentBg = false;
document.getElementById('toggle-bg')?.addEventListener('click', () => {
  transparentBg = !transparentBg;
  document.body.style.background = transparentBg
    ? 'transparent'
    : 'radial-gradient(circle at 50% 42%, #2b303a 0%, #14171d 70%, #0b0d11 100%)';
  floor.visible = !transparentBg;
});

document.getElementById('download-btn')?.addEventListener('click', () => {
  const toolbar = document.getElementById('toolbar');
  if (toolbar) toolbar.style.display = 'none';
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = 'protagonista_swat_spritebreach.png';
  a.click();
  if (toolbar) toolbar.style.display = 'flex';
});
