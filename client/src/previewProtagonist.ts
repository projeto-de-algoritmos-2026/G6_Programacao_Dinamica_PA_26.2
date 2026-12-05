import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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

// Iluminação limpa de estúdio 3 pontos
const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.2);
const key = new THREE.DirectionalLight(0xfff5e4, 2.0);
key.position.set(3, 5, 4);
const rim = new THREE.DirectionalLight(0x60a5fa, 1.2);
rim.position.set(-3, 3, -3);
scene.add(hemi, key, rim);

// Pedestal sutil de estúdio
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1.1, 32),
  new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.85, metalness: 0.05 }),
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const loader = new GLTFLoader();
let mixer: THREE.AnimationMixer | null = null;
let loaded = false;

Promise.all([
  loader.loadAsync('/models/player.glb'),
  loader.loadAsync('/models/weapon_rifle.glb'),
  loader.loadAsync('/models/backpack.glb'),
]).then(([playerGltf, gunGltf, packGltf]) => {
  const model = playerGltf.scene;
  model.traverse((obj) => {
    if (obj.name.toLowerCase().includes('sword')) obj.visible = false;
  });

  // Normaliza altura para 1.78m com pés em y=0
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = 1.78 / Math.max(0.001, size.y);
  model.scale.multiplyScalar(scale);
  model.updateMatrixWorld(true);
  const sBox = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  sBox.getCenter(center);
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= sBox.min.y;
  scene.add(model);

  // Pose limpa apontando a arma
  mixer = new THREE.AnimationMixer(model);
  const idleGun =
    THREE.AnimationClip.findByName(playerGltf.animations, 'CharacterArmature|Idle_Gun_Pointing') ||
    playerGltf.animations[0];
  if (idleGun) {
    const act = mixer.clipAction(idleGun);
    act.play();
    mixer.update(0.2);
  }

  // Anexa Rifle na mão direita apontando para +Z (frente do modelo no preview)
  const gun = gunGltf.scene;
  gun.updateMatrixWorld(true);
  const gBox = new THREE.Box3().setFromObject(gun);
  const gSize = new THREE.Vector3();
  gBox.getSize(gSize);
  gun.scale.multiplyScalar(0.72 / Math.max(gSize.x, gSize.y, gSize.z));
  gun.rotation.y = -Math.PI / 2; // +X -> +Z

  const handBone = model.getObjectByName('Hand.R');
  if (handBone) {
    model.updateMatrixWorld(true);
    const handPos = new THREE.Vector3();
    handBone.getWorldPosition(handPos);
    gun.position.copy(handPos).add(new THREE.Vector3(0, 0.03, 0.2));
  }
  scene.add(gun);

  // Mochila nas costas
  const pack = packGltf.scene;
  pack.updateMatrixWorld(true);
  const pBox = new THREE.Box3().setFromObject(pack);
  const pSize = new THREE.Vector3();
  pBox.getSize(pSize);
  pack.scale.multiplyScalar(0.46 / Math.max(pSize.x, pSize.y, pSize.z));
  pack.position.set(0, 1.24, -0.22);
  scene.add(pack);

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
  a.download = 'protagonista_spritebreach.png';
  a.click();
  if (toolbar) toolbar.style.display = 'flex';
});

