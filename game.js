import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const world = $('world');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cae9a);
scene.fog = new THREE.FogExp2(0x9cae9a, 0.00072);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1800);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
world.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe4f0e2, 0x4e5d43, 2.15));
const sun = new THREE.DirectionalLight(0xffe6bf, 2.6);
sun.position.set(-260, 440, 180);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xa6c6d6, 0.65);
fill.position.set(260, 130, -260);
scene.add(fill);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function terrainHeight(x, z) {
  const hills = Math.sin(x * 0.009 + 1.2) * 7 + Math.sin(z * 0.011 - 0.8) * 8 + Math.sin((x + z) * 0.006) * 7;
  const ridge = Math.max(0, Math.sin((-z - 80) * 0.0032)) * (10 + 12 * Math.sin(x * 0.006 + 2));
  const folds = Math.sin(x * 0.022 + z * 0.016) * 2.2 + Math.cos(z * 0.027 - x * 0.013) * 1.6;
  return hills + ridge + folds;
}
const routeNodes = [
  new THREE.Vector3(-24, 0, 32), new THREE.Vector3(-5, 0, -30), new THREE.Vector3(36, 0, -92),
  new THREE.Vector3(92, 0, -148), new THREE.Vector3(106, 0, -224), new THREE.Vector3(65, 0, -292),
  new THREE.Vector3(4, 0, -344), new THREE.Vector3(-28, 0, -418), new THREE.Vector3(18, 0, -478),
  new THREE.Vector3(88, 0, -524), new THREE.Vector3(112, 0, -594), new THREE.Vector3(76, 0, -668),
  new THREE.Vector3(10, 0, -716), new THREE.Vector3(-44, 0, -770)
];
const routeCurve = new THREE.CatmullRomCurve3(routeNodes, false, 'catmullrom', 0.16);
function routePoint(t) { const p = routeCurve.getPointAt(clamp(t, 0, 1)); p.y = terrainHeight(p.x, p.z) + 0.32; return p; }
function routeTangent(t) { return routeCurve.getTangentAt(clamp(t, 0, 1)).normalize(); }
const samples = Array.from({ length: 701 }, (_, i) => routePoint(i / 700));
function nearestRoute(x, z) {
  let best = Infinity, at = 0;
  for (let i = 0; i < samples.length; i += 2) {
    const dx = x - samples[i].x, dz = z - samples[i].z, d = dx * dx + dz * dz;
    if (d < best) { best = d; at = i / 700; }
  }
  return { t: at, distance: Math.sqrt(best) };
}

// A broad, sculpted Sierra Madre valley floor, with low-poly color variation.
const terrainGeo = new THREE.PlaneGeometry(1500, 1500, 150, 150);
terrainGeo.rotateX(-Math.PI / 2);
const pos = terrainGeo.attributes.position;
const colors = [];
const grassA = new THREE.Color(0x687d58), grassB = new THREE.Color(0x89946b), soil = new THREE.Color(0x79775c);
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
  pos.setY(i, h);
  const n = clamp((h + 8) / 42, 0, 1);
  const col = grassA.clone().lerp(grassB, n).lerp(soil, Math.max(0, Math.sin(x * .043 + z * .031)) * .12);
  colors.push(col.r, col.g, col.b);
}
terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
terrainGeo.computeVertexNormals();
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
terrain.position.y = -1.5;
scene.add(terrain);

function makeStrip(width, lift, material, start = 0, end = 1, step = 700) {
  const vertices = [], indices = [];
  for (let i = 0; i <= step; i++) {
    const t = lerp(start, end, i / step), p = routePoint(t), tangent = routeTangent(t);
    const nx = tangent.z, nz = -tangent.x;
    vertices.push(p.x - nx * width / 2, p.y + lift, p.z - nz * width / 2, p.x + nx * width / 2, p.y + lift, p.z + nz * width / 2);
    if (i < step) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geo.setIndex(indices); geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, material));
}
makeStrip(14.5, 0.05, new THREE.MeshStandardMaterial({ color: 0x514f49, roughness: .92, side: THREE.DoubleSide }));
makeStrip(11.5, 0.09, new THREE.MeshStandardMaterial({ color: 0x292d2b, roughness: .8, side: THREE.DoubleSide }));
const paint = new THREE.MeshStandardMaterial({ color: 0xe7d9a8, roughness: .75, side: THREE.DoubleSide });
function roadDashes(offset, width, length, gap) {
  for (let d = 0; d < routeCurve.getLength(); d += gap) {
    const t0 = d / routeCurve.getLength(), t1 = Math.min(1, (d + length) / routeCurve.getLength());
    const verts = [];
    for (const t of [t0, t1]) {
      const p = routePoint(t), tan = routeTangent(t), nx = tan.z, nz = -tan.x;
      verts.push(p.x + nx * (offset - width / 2), p.y + .17, p.z + nz * (offset - width / 2), p.x + nx * (offset + width / 2), p.y + .17, p.z + nz * (offset + width / 2));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, paint));
  }
}
roadDashes(0, .22, 4.5, 13);
roadDashes(-5.15, .16, 8, 8); roadDashes(5.15, .16, 8, 8);

// Distant folded ridges establish the Marilaque/Sierra Madre horizon.
function ridge(x, z, width, height, color) {
  const geo = new THREE.ConeGeometry(width, height, 7, 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  mesh.position.set(x, terrainHeight(x, z) + height * .38, z); mesh.scale.z = 1.35; scene.add(mesh);
}
for (let i = 0; i < 22; i++) {
  const x = -720 + i * 68, z = -720 - Math.sin(i * .8) * 100;
  ridge(x, z, 90 + (i % 4) * 23, 90 + (i % 5) * 28, [0x536b5a, 0x61765c, 0x788365][i % 3]);
}

// Repeated foliage is instanced to keep the large landscape light on mobile GPUs.
let seed = 12042;
function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const trunkGeo = new THREE.CylinderGeometry(.22, .42, 4.2, 5);
const crownGeo = new THREE.ConeGeometry(2.7, 7.5, 6);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x594a35, roughness: 1 });
const crownMat = new THREE.MeshStandardMaterial({ color: 0x496b48, roughness: 1, flatShading: true });
const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 360);
const crowns = new THREE.InstancedMesh(crownGeo, crownMat, 360);
const dummy = new THREE.Object3D(); let trees = 0;
for (let i = 0; i < 900 && trees < 360; i++) {
  const x = (random() - .5) * 1250, z = 120 - random() * 1120;
  const route = nearestRoute(x, z);
  if (route.distance < 22 || (Math.abs(x) < 160 && z > -80)) continue;
  const h = terrainHeight(x, z), scale = .65 + random() * .8;
  dummy.position.set(x, h + 2 * scale, z); dummy.rotation.y = random() * Math.PI * 2; dummy.scale.setScalar(scale); dummy.updateMatrix();
  trunks.setMatrixAt(trees, dummy.matrix);
  dummy.position.y = h + 7 * scale; dummy.scale.set(scale, scale * (.85 + random() * .5), scale); dummy.updateMatrix(); crowns.setMatrixAt(trees, dummy.matrix); trees++;
}
trunks.count = crowns.count = trees; scene.add(trunks, crowns);

// Antipolo roadside homes, shops, and local signposts.
const buildingMats = [0xc6ad82, 0xb7b9a2, 0x9b8067, 0xd0c3a0].map((color) => new THREE.MeshStandardMaterial({ color, roughness: .92 }));
const roofMats = [0x55534b, 0x774f3e, 0x76745e].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
function building(x, z, w, h, d, idx) {
  const base = terrainHeight(x, z), group = new THREE.Group(); group.position.set(x, base, z);
  const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMats[idx % buildingMats.length]); house.position.y = h / 2; group.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .78, h * .38, 4), roofMats[idx % roofMats.length]); roof.rotation.y = Math.PI / 4; roof.position.y = h + h * .18; group.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(w * .14, h * .42, .12), new THREE.MeshStandardMaterial({ color: 0x49382d })); door.position.set(0, h * .21, d / 2 + .07); group.add(door);
  scene.add(group);
}
for (let i = 0; i < 32; i++) {
  const side = i % 2 ? 1 : -1, x = side * (24 + (i % 5) * 10), z = 25 - i * 7.5;
  if (nearestRoute(x, z).distance > 35) building(x, z, 8 + random() * 7, 5 + random() * 5, 7 + random() * 6, i);
}
function roadsideSign(t, title, sub, side = 1) {
  const p = routePoint(t), tan = routeTangent(t), nx = tan.z * side, nz = -tan.x * side;
  const x = p.x + nx * 9, z = p.z + nz * 9, y = p.y;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.13, .17, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x5c5547 })); post.position.set(x, y + 1.6, z); scene.add(post);
  const board = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.3, .18), new THREE.MeshStandardMaterial({ color: 0x244634, roughness: .8 })); board.position.set(x, y + 3.4, z); board.rotation.y = Math.atan2(-tan.x, tan.z); scene.add(board);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 144;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#244634'; ctx.fillRect(0, 0, 512, 144); ctx.strokeStyle = '#d7dfc1'; ctx.lineWidth = 7; ctx.strokeRect(7, 7, 498, 130);
  ctx.fillStyle = '#f3edcf'; ctx.font = 'bold 43px sans-serif'; ctx.fillText(title, 24, 65); ctx.font = '24px sans-serif'; ctx.fillText(sub, 24, 108);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.35, 1.22), new THREE.MeshBasicMaterial({ map: texture })); face.position.set(x, y + 3.4, z + .11); face.rotation.y = Math.atan2(-tan.x, tan.z); scene.add(face);
}
roadsideSign(.04, 'ANTIPOLO', 'RIZAL CITY OVERLOOK', 1);
roadsideSign(.66, 'MARILAQUE', 'SIERRA MADRE RIDGE', -1);
roadsideSign(.31, 'TANAY', 'KM 48 · RIZAL', 1);
roadsideSign(.88, 'PILILLA', 'SIERRA MADRE', -1);

function roadsideStop(t, title, tint, side = 1, kind = 'eatery') {
  const p = routePoint(t), tan = routeTangent(t), nx = tan.z * side, nz = -tan.x * side;
  const x = p.x + nx * 17, z = p.z + nz * 17, y = terrainHeight(x, z);
  const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = Math.atan2(-tan.x, tan.z);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4.2, 5), new THREE.MeshStandardMaterial({ color: tint, roughness: .95 })); wall.position.y = 2.1; group.add(wall);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(9, .3, 5.8), new THREE.MeshStandardMaterial({ color: kind === 'gas' ? 0x254d3f : 0x7d4635, roughness: .85 })); roof.position.y = 4.35; group.add(roof);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(8.7, .35, 1.3), new THREE.MeshStandardMaterial({ color: kind === 'gas' ? 0xe7d5a0 : 0xd7b76c, roughness: .8 })); awning.position.set(0, 3.2, 3); group.add(awning);
  const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 96;
  const ctx = signCanvas.getContext('2d'); ctx.fillStyle = '#173c31'; ctx.fillRect(0, 0, 512, 96); ctx.fillStyle = '#f4eccd'; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(title, 256, 63);
  const signTexture = new THREE.CanvasTexture(signCanvas); signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.7, 1.45), new THREE.MeshBasicMaterial({ map: signTexture })); sign.position.set(0, 4.9, 2.56); group.add(sign);
  if (kind === 'gas') {
    for (const px of [-2.4, 0, 2.4]) { const pump = new THREE.Mesh(new THREE.BoxGeometry(.8, 1.6, .7), new THREE.MeshStandardMaterial({ color: 0xe7e1c8, roughness: .5 })); pump.position.set(px, .8, 5); group.add(pump); }
  } else {
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, .7), new THREE.MeshStandardMaterial({ color: 0x604a37 })); counter.position.set(0, 1.25, 2.9); group.add(counter);
    for (let i = 0; i < 3; i++) { const stool = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .45, 8), new THREE.MeshStandardMaterial({ color: 0xa4553a })); stool.position.set(-1.3 + i * 1.3, .25, 4.2); group.add(stool); }
  }
  scene.add(group);
}
roadsideStop(.23, 'KAPE SA RIDGE', 0x9a7951, 1, 'eatery');
roadsideStop(.52, 'TANAY GAS & GO', 0xd2c5a0, -1, 'gas');
roadsideStop(.77, 'LUTONG BAHAY', 0xa77b55, 1, 'eatery');

// Concrete kilometer markers and reflector posts make the mountain road legible at speed.
for (let i = 1; i <= 12; i++) {
  const t = i / 13, p = routePoint(t), tan = routeTangent(t), side = i % 2 ? 1 : -1;
  const x = p.x + tan.z * side * 8.2, z = p.z - tan.x * side * 8.2;
  const marker = new THREE.Mesh(new THREE.BoxGeometry(.38, 1.05, .32), new THREE.MeshStandardMaterial({ color: 0xd8d2ba, roughness: .9 }));
  marker.position.set(x, terrainHeight(x, z) + .52, z); scene.add(marker);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.4, .18, .34), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x286244 : 0xb64c35 }));
  stripe.position.set(x, terrainHeight(x, z) + .72, z); scene.add(stripe);
}

function makeCar(color = 0xc3d2ae) {
  const root = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({ color, metalness: .3, roughness: .34 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x293d3b, metalness: .2, roughness: .22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x191d1b, roughness: .8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, .78, 4.5), paintMat); body.position.y = .92; root.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.02, .22, 1.35), paintMat); hood.position.set(0, 1.3, 1.28); root.add(hood);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, .83, 2.15), glassMat); cabin.position.set(0, 1.55, -.25); root.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, .12, 1.7), paintMat); roof.position.set(0, 2, -.28); root.add(roof);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.18, .2, .22), darkMat); bumper.position.set(0, .63, 2.3); root.add(bumper);
  for (const x of [-.72, .72]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(.4, .18, .08), new THREE.MeshBasicMaterial({ color: 0xffe6a3 })); light.position.set(x, 1.04, 2.28); root.add(light);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(.34, .18, .08), new THREE.MeshBasicMaterial({ color: 0xe64b38 })); tail.position.set(x, 1.04, -2.28); root.add(tail);
  }
  const wheels = [];
  for (const x of [-1.08, 1.08]) for (const z of [-1.42, 1.42]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.44, .44, .26, 12), darkMat); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, .48, z); root.add(wheel); wheels.push(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .275, 10), new THREE.MeshStandardMaterial({ color: 0xa8aa9b, metalness: .65, roughness: .28 })); hub.rotation.z = Math.PI / 2; hub.position.set(x, .48, z); root.add(hub);
  }
  root.userData.wheels = wheels;
  return root;
}
const player = makeCar(0xc8d7b4); scene.add(player);
const rival = makeCar(0xc45c40); scene.add(rival);
function makeWalker() {
  const group = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: 0xd49b58, roughness: .9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x273b3c, roughness: .9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb77955, roughness: .9 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.29, .75, 4, 8), shirt); torso.position.y = 1.25; group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 10), skin); head.position.y = 1.97; group.add(head);
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .58, 3, 6), pants); legL.position.set(-.16, .48, 0); group.add(legL);
  const legR = legL.clone(); legR.position.x = .16; group.add(legR);
  group.userData.legs = [legL, legR]; return group;
}
const walker = makeWalker(); walker.visible = false; scene.add(walker);

let mode = 'drive', speed = 0, throttle = false, playerYaw = 0, heading = 0, playerRouteT = 0;
let walkLook = 0, walkPitch = 0, walkSpeed = 0, walkStep = 0;
let engineOsc = null, engineGain = null, audioContext = null, audioEnabled = true;
let fuel = 100, damage = 100, driftScore = 0, raceType = 'sprint', weatherIndex = 0;
const weatherModes = [
  { label: 'CLEAR SKIES', sky: 0x9cae9a, fog: 0x9cae9a, fogDensity: 0.00072, exposure: 1.05, surface: 'ASPHALT', rain: false },
  { label: 'RIDGE MIST', sky: 0x8c9b91, fog: 0xa3ada3, fogDensity: 0.0018, exposure: 0.92, surface: 'DAMP ASPHALT', rain: false },
  { label: 'SUMMER RAIN', sky: 0x73847b, fog: 0x7f9187, fogDensity: 0.00135, exposure: 0.82, surface: 'WET ASPHALT', rain: true }
];

const defaultSave = {
  money: 18500,
  owned: ['Hillside GT-R'],
  activeCar: 'Hillside GT-R',
  houseOwned: true,
  upgrades: { engine: 0, handling: 0, paint: 0 }
};
let worldSave = (() => {
  try {
    const stored = JSON.parse(localStorage.getItem('ridgeRunSave') || '{}');
    return {
      ...defaultSave,
      ...stored,
      owned: Array.isArray(stored.owned) ? stored.owned : [...defaultSave.owned],
      upgrades: { ...defaultSave.upgrades, ...(stored.upgrades || {}) }
    };
  } catch { return { ...defaultSave, owned: [...defaultSave.owned], upgrades: { ...defaultSave.upgrades } }; }
})();
const properties = {
  house: { name: 'My Safehouse', position: new THREE.Vector3(-38, 0, 5), radius: 16 },
  garage: { name: 'Hillside Garage', position: new THREE.Vector3(48, 0, 4), radius: 18 },
  dealer: { name: 'Rizal Motor Hub', position: new THREE.Vector3(-4, 0, -68), radius: 18 }
};
function saveWorld() { localStorage.setItem('ridgeRunSave', JSON.stringify(worldSave)); updateWallet(); }
function updateWallet() { if ($('moneyValue')) $('moneyValue').textContent = `₱${worldSave.money.toLocaleString('en-PH')}`; }
updateWallet();

function makePropertyMarker(property, color) {
  const base = terrainHeight(property.position.x, property.position.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.5, 6.2, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(property.position.x, base + .24, property.position.z); scene.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .35 }));
  beam.position.set(property.position.x, base + 6, property.position.z); scene.add(beam);
}
makePropertyMarker(properties.house, 0xd8e6a8);
makePropertyMarker(properties.garage, 0xf3bd72);
makePropertyMarker(properties.dealer, 0x82b7ba);
const pressed = new Set(), touchPressed = new Set();
function isDown(...keys) { return keys.some((key) => pressed.has(key) || touchPressed.has(key)); }
function setMode(next) {
  mode = next;
  $('driveMode').classList.toggle('active', mode === 'drive'); $('walkMode').classList.toggle('active', mode === 'walk');
  player.visible = mode === 'drive'; walker.visible = mode === 'walk';
  document.querySelector('.drive-hud')?.classList.toggle('walk-mode', mode === 'walk');
  $('walkHint')?.classList.toggle('hidden', mode !== 'walk');
  if (mode === 'walk') { walker.position.copy(player.position); walker.position.y = terrainHeight(player.position.x, player.position.z); walkLook = playerYaw; speed = 0; }
  else { player.position.copy(walker.position); player.position.y = terrainHeight(player.position.x, player.position.z) + .05; playerYaw = walkLook; }
}
$('driveMode').addEventListener('click', () => setMode('drive'));
$('walkMode').addEventListener('click', () => setMode('walk'));
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  pressed.add(key);
  if (key === 'e' && !event.repeat) {
    const nearby = getNearbyProperty();
    if (nearby) openPropertyPanel(nearby);
    else setMode(mode === 'drive' ? 'walk' : 'drive');
  }
  if (key === 'enter' && !event.repeat && !$('raceStatus').classList.contains('hidden')) return;
  if (key === 'enter' && !event.repeat) startRace();
});
window.addEventListener('keyup', (event) => pressed.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => { pressed.clear(); touchPressed.clear(); });
$('touchControls').querySelectorAll('button[data-control]').forEach((button) => {
  const control = button.dataset.control;
  const keyMap = { left: 'a', right: 'd', forward: 'w', brake: 's' };
  const key = keyMap[control] || control;
  const start = (event) => { event.preventDefault(); touchPressed.add(key); button.setPointerCapture?.(event.pointerId); };
  const end = (event) => { event.preventDefault(); touchPressed.delete(key); };
  button.addEventListener('pointerdown', start); button.addEventListener('pointerup', end); button.addEventListener('pointercancel', end); button.addEventListener('lostpointercapture', end);
});

$('touchHandbrake').addEventListener('pointerdown', (event) => { event.preventDefault(); touchPressed.add(' '); event.currentTarget.setPointerCapture?.(event.pointerId); });
$('touchHandbrake').addEventListener('pointerup', () => touchPressed.delete(' '));
$('touchHandbrake').addEventListener('pointercancel', () => touchPressed.delete(' '));
$('touchAction').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const nearby = getNearbyProperty();
  if (nearby) openPropertyPanel(nearby);
  else setMode(mode === 'drive' ? 'walk' : 'drive');
});
$('touchRace')?.addEventListener('pointerdown', (event) => { event.preventDefault(); startRace(); });
$('touchWeather')?.addEventListener('pointerdown', (event) => { event.preventDefault(); weatherIndex = (weatherIndex + 1) % weatherModes.length; applyWeather(); });

window.addEventListener('mousemove', (event) => {
  if (mode !== 'walk' || document.pointerLockElement !== renderer.domElement) return;
  walkLook -= event.movementX * 0.0022;
  walkPitch = clamp(walkPitch - event.movementY * 0.0018, -0.45, 0.55);
});
renderer.domElement.addEventListener('click', () => {
  if (mode === 'walk') renderer.domElement.requestPointerLock?.();
});

// Starting position and facing along the Antipolo approach.
const startPoint = routePoint(0.035);
player.position.copy(startPoint); player.position.y += 0.05;
walker.position.copy(player.position);
playerYaw = heading = 0.45;
player.rotation.y = playerYaw;

const rivalStart = routePoint(0.018);
rival.position.copy(rivalStart);
rival.position.y += 0.05;
rival.rotation.y = 0.45;

let raceActive = false;
let countdownActive = false;
let raceFinished = false;
let countdownValue = 3;
let raceStartTime = 0;
let rivalRouteT = 0.018;
let rivalSpeed = 0;
let checkpointIndex = 0;
const checkpointTs = [0.25, 0.5, 0.75, 0.98];

const traffic = [];
for (let i = 0; i < 5; i++) {
  const car = makeCar(i % 2 ? 0x718b83 : 0xb9a36f);
  car.scale.setScalar(.82);
  car.userData.trafficT = i / 5;
  car.userData.trafficDirection = i % 2 ? 1 : -1;
  car.userData.trafficSpeed = 18 + i * 2;
  scene.add(car);
  traffic.push(car);
}

function initAudio() {
  if (audioContext) return;
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  engineOsc = audioContext.createOscillator();
  engineGain = audioContext.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 45;
  engineGain.gain.value = 0;
  engineOsc.connect(engineGain).connect(audioContext.destination);
  engineOsc.start();
}
function setEngineAudio() {
  if (!engineOsc || !engineGain || !audioContext || !audioEnabled) return;
  engineOsc.frequency.setTargetAtTime(42 + Math.abs(speed) * 2.5, audioContext.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(mode === 'drive' ? Math.min(.035, Math.abs(speed) / 900) : 0, audioContext.currentTime, 0.12);
}
$('soundButton').addEventListener('click', () => {
  initAudio();
  audioEnabled = !audioEnabled;
  if (!audioEnabled && engineGain) engineGain.gain.value = 0;
  $('soundButton').innerHTML = audioEnabled ? '♫ <span>SOUND ON</span>' : '♩ <span>SOUND OFF</span>';
});

function showToast(title, detail) {
  const toast = $('toast');
  toast.querySelector('strong').textContent = title;
  toast.querySelector('small').textContent = detail;
  toast.classList.add('visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('visible'), 3600);
}

function startRace() {
  if (raceActive || countdownActive || raceFinished) return;
  initAudio();
  if (audioContext?.state === 'suspended') audioContext.resume();
  setMode('drive');
  countdownActive = true;
  countdownValue = 3;
  const countdown = $('countdown');
  countdown.classList.remove('hidden');
  countdown.textContent = countdownValue;
  $('challengeCard').classList.add('hidden');
  showToast('RACE CHALLENGE', 'Get ready for Mika “Ghost” Santos.');

  const countdownTimer = setInterval(() => {
    countdownValue--;
    if (countdownValue > 0) {
      countdown.textContent = countdownValue;
    } else if (countdownValue === 0) {
      countdown.textContent = 'GO';
    } else {
      clearInterval(countdownTimer);
      countdown.classList.add('hidden');
      countdownActive = false;
      raceActive = true;
      raceStartTime = performance.now();
      rivalRouteT = 0.018;
      rivalSpeed = 0;
      checkpointIndex = 0;
      driftScore = 0;
      $('raceStatus').classList.remove('hidden');
      $('racePhase').textContent = raceType === 'time' ? 'SOLO TIME ATTACK' : raceType === 'drift' ? 'DRIFT SESSION' : 'RACE IN PROGRESS';
      $('raceOpponent').textContent = raceType === 'time' ? 'BEAT THE TARGET TIME' : raceType === 'drift' ? 'TARGET SCORE 1,200' : 'RACING MIKA “GHOST” SANTOS';
      $('raceProgress').textContent = raceType === 'drift' ? 'DRIFT SCORE 000 / 1,200' : 'CHECKPOINT 01 / 04';
    }
  }, 800);
}
$('raceButton').addEventListener('click', startRace);
$('raceType').addEventListener('change', (event) => { raceType = event.target.value; });
$('weatherToggle').addEventListener('click', () => {
  weatherIndex = (weatherIndex + 1) % weatherModes.length;
  applyWeather();
});

function applyWeather() {
  const weather = weatherModes[weatherIndex];
  scene.background.setHex(weather.sky);
  scene.fog = new THREE.FogExp2(weather.fog, weather.fogDensity);
  renderer.toneMappingExposure = weather.exposure;
  if ($('weather')) $('weather').textContent = weather.label;
  if ($('surfaceValue')) $('surfaceValue').innerHTML = `${weather.surface} <i class="surface-dot"></i>`;
  rain.visible = weather.rain;
  showToast(weather.label, weather.rain ? 'Road grip and visibility reduced.' : 'Mountain conditions updated.');
}

const rainPositions = new Float32Array(700 * 3);
for (let i = 0; i < rainPositions.length; i += 3) {
  rainPositions[i] = (Math.random() - 0.5) * 420;
  rainPositions[i + 1] = 20 + Math.random() * 90;
  rainPositions[i + 2] = (Math.random() - 0.5) * 420;
}
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rain = new THREE.Points(rainGeometry, new THREE.PointsMaterial({ color: 0xcbded9, size: 0.13, transparent: true, opacity: 0.75 }));
rain.visible = false;
scene.add(rain);

function finishRace(won) {
  if (!raceActive) return;
  raceActive = false;
  raceFinished = true;
  $('raceStatus').classList.add('hidden');
  $('finishBanner').classList.remove('hidden');
  const reward = won ? 1250 : 0;
  $('finishTitle').textContent = won ? 'RIDGE RUNNER' : (raceType === 'drift' ? 'DRIFT TARGET MISSED' : 'THE GHOST WAS FASTER');
  if (won) { worldSave.money += reward; saveWorld(); }
  $('finishDetail').textContent = won
    ? `${raceType === 'time' ? 'Target completed' : raceType === 'drift' ? `Drift score ${Math.round(driftScore)}` : 'You beat Mika'}. Time ${$('raceTime').textContent} · Reward ₱${reward.toLocaleString('en-PH')}`
    : `Event incomplete · Your time ${$('raceTime').textContent}`;
}
$('finishClose').addEventListener('click', () => {
  $('finishBanner').classList.add('hidden');
  raceFinished = false;
  $('challengeCard').classList.remove('hidden');
  showToast('FREE ROAM', 'Explore the road back to Marilaque.');
});

function updateDestination(name) {
  document.querySelectorAll('.destination').forEach((button) => button.classList.toggle('active', button.dataset.dest === name));
  if (name === 'marilaque') {
    $('locationName').innerHTML = 'MARILAQUE <small>· RIZAL</small>';
    showToast('MARILAQUE HIGHWAY', 'Sierra Madre ridge route selected.');
  } else {
    $('locationName').innerHTML = 'ANTIPOLO <small>· RIZAL</small>';
    showToast('ANTIPOLO', 'City overlook · Rizal.');
  }
}
document.querySelectorAll('.destination').forEach((button) => button.addEventListener('click', () => updateDestination(button.dataset.dest)));

function getNearbyProperty() {
  if (mode === 'drive') return null;
  const pos = walker.position;
  let nearest = null, best = Infinity;
  for (const [id, property] of Object.entries(properties)) {
    const distance = pos.distanceTo(new THREE.Vector3(property.position.x, pos.y, property.position.z));
    if (distance < property.radius && distance < best) { nearest = id; best = distance; }
  }
  return nearest;
}

function closePropertyPanel() {
  $('worldPanel').classList.add('hidden');
}

function openPropertyPanel(id) {
  const panel = $('worldPanel');
  panel.classList.remove('hidden');
  $('panelTitle').textContent = properties[id].name;
  if (id === 'house') {
    $('panelKicker').textContent = 'OWNED PROPERTY';
    $('panelBody').innerHTML = `<div class="property-hero"><span>SAFEHOUSE / ANTIPOLO</span><strong>Your garage and wardrobe are available.</strong></div><div class="panel-actions"><button data-house="sleep">REST &amp; SAVE <b>FREE</b></button><button data-house="garage">VIEW OWNED CARS <b>${worldSave.owned.length}</b></button></div>`;
  } else if (id === 'garage') {
    $('panelKicker').textContent = 'CUSTOM WORKSHOP';
    $('panelBody').innerHTML = `<div class="upgrade-grid">
      ${upgradeRow('engine', 'Engine tune', 'Acceleration & top speed', 4200)}
      ${upgradeRow('handling', 'Racing handling', 'Steering & grip', 3600)}
      ${upgradeRow('paint', 'Signature paint', 'Custom Rizal green', 1800)}
    </div>`;
  } else {
    $('panelKicker').textContent = 'AUTHORIZED DEALER';
    $('panelBody').innerHTML = `<div class="dealer-grid">
      ${dealerCar('Ridgeway Turbo', 'RWD · Turbo', 27500, 0x7e9f78)}
      ${dealerCar('Sierra Trail', 'AWD · Rally', 42000, 0x9b8067)}
      ${dealerCar('Manila Classic', 'RWD · Sport', 68000, 0x8c9aa6)}
    </div>`;
  }
}

function upgradeRow(id, title, detail, cost) {
  const level = worldSave.upgrades[id] || 0;
  return `<div class="upgrade-row"><div><strong>${title}</strong><small>${detail}</small></div><div class="level-dots">${[0,1,2,3].map(i => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</div><button data-upgrade="${id}" data-cost="${cost}" ${level >= 3 ? 'disabled' : ''}>${level >= 3 ? 'MAX' : `₱${cost.toLocaleString('en-PH')}`}</button></div>`;
}

function dealerCar(name, detail, cost, color) {
  const owned = worldSave.owned.includes(name);
  return `<article class="dealer-car"><div class="dealer-swatch" style="--car-color:#${color.toString(16).padStart(6,'0')}"></div><strong>${name}</strong><small>${detail}</small><button data-buy="${name}" data-cost="${cost}" ${owned ? 'disabled' : ''}>${owned ? 'OWNED' : `₱${cost.toLocaleString('en-PH')}`}</button></article>`;
}

$('panelClose').addEventListener('click', closePropertyPanel);
$('worldPanel').addEventListener('click', (event) => {
  const upgrade = event.target.closest('[data-upgrade]');
  const buy = event.target.closest('[data-buy]');
  const house = event.target.closest('[data-house]');
  if (upgrade) {
    const id = upgrade.dataset.upgrade, cost = Number(upgrade.dataset.cost);
    if (worldSave.money < cost) return showToast('NOT ENOUGH CASH', 'Win races or save more pesos.');
    worldSave.money -= cost; worldSave.upgrades[id] = (worldSave.upgrades[id] || 0) + 1;
    if (id === 'paint') {
      player.traverse((object) => {
        if (object.isMesh && object.material?.color && object.geometry?.parameters?.width === 2.15) object.material.color.setHex(0x6f9b70);
      });
    }
    saveWorld(); openPropertyPanel('garage'); showToast('UPGRADE INSTALLED', `${upgradeRow(id, '', '', cost).includes('Engine') ? 'Vehicle tuned' : 'Vehicle modified'}.`);
  }
  if (buy) {
    const name = buy.dataset.buy, cost = Number(buy.dataset.cost);
    if (worldSave.money < cost) return showToast('NOT ENOUGH CASH', 'Complete races to earn more money.');
    worldSave.money -= cost; worldSave.owned.push(name); worldSave.activeCar = name;
    const carColors = { 'Ridgeway Turbo': 0x7e9f78, 'Sierra Trail': 0x9b8067, 'Manila Classic': 0x8c9aa6 };
    player.traverse((object) => {
      if (object.isMesh && object.material?.color && object.geometry?.parameters?.width === 2.15) object.material.color.setHex(carColors[name] || 0xc8d7b4);
    });
    saveWorld(); openPropertyPanel('dealer');
    showToast('NEW CAR ACQUIRED', `${name} added to your garage.`);
  }
  if (house) {
    if (house.dataset.house === 'sleep') { saveWorld(); closePropertyPanel(); showToast('PROGRESS SAVED', 'Welcome back to your Antipolo safehouse.'); }
    else openPropertyPanel('garage');
  }
});

$('resetSave').addEventListener('click', () => {
  if (!confirm('Reset Ridge Run progress?')) return;
  worldSave = { ...defaultSave, upgrades: { ...defaultSave.upgrades }, owned: [...defaultSave.owned] }; saveWorld(); showToast('SAVE RESET', 'Starting car and wallet restored.');
});

$('mapExpand').addEventListener('click', () => {
  const card = document.querySelector('.map-card');
  card.classList.toggle('expanded');
  showToast(card.classList.contains('expanded') ? 'WORLD MAP EXPANDED' : 'WORLD MAP MINIMIZED', 'Rizal route map');
});

function headingLabel(yaw) {
  let deg = (yaw * 180 / Math.PI + 360) % 360;
  if (deg < 22.5 || deg >= 337.5) return ['N', deg];
  if (deg < 67.5) return ['NE', deg];
  if (deg < 112.5) return ['E', deg];
  if (deg < 157.5) return ['SE', deg];
  if (deg < 202.5) return ['S', deg];
  if (deg < 247.5) return ['SW', deg];
  if (deg < 292.5) return ['W', deg];
  return ['NW', deg];
}

function updateHUD() {
  const kmh = Math.round(Math.abs(speed) * 1.25);
  $('speedValue').textContent = String(clamp(kmh, 0, 240)).padStart(3, '0');
  const gear = kmh < 2 ? 'N' : kmh < 48 ? '1' : kmh < 88 ? '2' : kmh < 128 ? '3' : kmh < 170 ? '4' : '5';
  $('gearValue').textContent = gear;
  const arc = $('speedArc');
  if (arc) {
    arc.style.strokeDasharray = `${clamp(kmh / 240, 0, 1) * 195} 195`;
  }
  const [label, deg] = headingLabel(playerYaw);
  $('headingValue').innerHTML = `${label} <small>${String(Math.round(deg)).padStart(3, '0')}°</small>`;
  if ($('fuelValue')) $('fuelValue').textContent = `${Math.ceil(fuel)}%`;
  if ($('fuelBar')) $('fuelBar').style.width = `${fuel}%`;
  if ($('damageValue')) $('damageValue').textContent = `${Math.ceil(damage)}%`;
  if ($('damageBar')) $('damageBar').style.width = `${damage}%`;
  if (player.position.z < -180) updateDestination('marilaque');
  else if (player.position.z > -80) updateDestination('antipolo');
}

function drawMap() {
  const canvas = $('minimap');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#263125'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(202,216,178,.09)'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  ctx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const p = routePoint(i / 100);
    const mx = w * (.5 + p.x / 250);
    const my = h * (.86 + p.z / 900);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.strokeStyle = '#c9d6a7'; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = '#596b50'; ctx.lineWidth = 2; ctx.stroke();

  const px = w * (.5 + player.position.x / 250), py = h * (.86 + player.position.z / 900);
  ctx.fillStyle = '#f4f3e8'; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#181d18'; ctx.lineWidth = 2; ctx.stroke();
}

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(.033, (now - lastTime) / 1000 || 0.016);
  lastTime = now;

  if (mode === 'drive') {
    const forward = isDown('w', 'arrowup');
    const back = isDown('s', 'arrowdown');
    const left = isDown('a', 'arrowleft');
    const right = isDown('d', 'arrowright');
    const handbrake = isDown(' ', 'brake');

    const engineLevel = worldSave.upgrades.engine || 0;
    const handlingLevel = worldSave.upgrades.handling || 0;
    const wetPenalty = weatherIndex === 2 ? 0.82 : 1;
    if (forward) speed += (32 + engineLevel * 4 - speed * (.035 - engineLevel * .002)) * dt * wetPenalty;
    else if (back) speed -= 24 * dt;
    else speed *= Math.pow(.985, dt * 60);
    if (handbrake) speed *= Math.pow(.94 - handlingLevel * .004, dt * 60);
    speed = clamp(speed, -14, 118 + engineLevel * 8);

    if (fuel > 0 && Math.abs(speed) > 2) fuel = clamp(fuel - dt * (0.018 + Math.abs(speed) / 9000), 0, 100);
    if (fuel <= 0) speed *= Math.pow(.96, dt * 60);

    if (handbrake && Math.abs(speed) > 28) driftScore += Math.abs(speed) * dt * (1 + handlingLevel * .12);

    if (Math.abs(speed) > 1.2) {
      const steering = (right ? 1 : 0) - (left ? 1 : 0);
      playerYaw += steering * dt * (0.42 + handlingLevel * .035 + Math.min(Math.abs(speed) / 100, 1) * .48) * (speed >= 0 ? 1 : -1);
    }
    heading = lerp(heading, playerYaw, .12);
    player.rotation.y = heading;

    player.position.x += Math.sin(playerYaw) * speed * dt;
    player.position.z += Math.cos(playerYaw) * speed * dt;
    player.position.x = clamp(player.position.x, -700, 700);
    player.position.z = clamp(player.position.z, -760, 140);
    player.position.y = terrainHeight(player.position.x, player.position.z) + .05;
    playerRouteT = nearestRoute(player.position.x, player.position.z).t;

    if (weatherIndex === 2 && handbrake && Math.abs(speed) > 20) damage = clamp(damage - dt * .025, 0, 100);
    if (nearestRoute(player.position.x, player.position.z).distance > 19) damage = clamp(damage - dt * .018, 0, 100);

    if (player.position.z > 18 && player.position.x > 10 && player.position.x < 70) {
      if (fuel < 100) fuel = clamp(fuel + dt * 8, 0, 100);
      if (damage < 100) damage = clamp(damage + dt * 5, 0, 100);
    }
    for (const wheel of player.userData.wheels) wheel.rotation.x -= speed * dt * 1.9;
  } else {
    const forward = isDown('w', 'arrowup');
    const back = isDown('s', 'arrowdown');
    const left = isDown('a', 'arrowleft');
    const right = isDown('d', 'arrowright');
    const moving = forward || back || left || right;
    const walkTurn = (right ? 1 : 0) - (left ? 1 : 0);
    walkLook += walkTurn * dt * (moving ? 1.25 : 1.8);
    const forwardAmount = (forward ? 1 : 0) - (back ? 1 : 0);
    const strafeAmount = (right ? 1 : 0) - (left ? 1 : 0);
    const sin = Math.sin(walkLook), cos = Math.cos(walkLook);
    const mx = (sin * forwardAmount + cos * strafeAmount);
    const mz = (cos * forwardAmount - sin * strafeAmount);
    walkSpeed = lerp(walkSpeed, moving ? 7.5 : 0, moving ? .18 : .12);
    walker.position.x = clamp(walker.position.x + mx * walkSpeed * dt, -700, 700);
    walker.position.z = clamp(walker.position.z + mz * walkSpeed * dt, -760, 140);
    walker.position.y = terrainHeight(walker.position.x, walker.position.z);
    walker.rotation.y = walkLook;
    if (moving) { walkStep += dt * 8; for (const leg of walker.userData.legs) leg.rotation.x = Math.sin(walkStep) * .45; }
    else for (const leg of walker.userData.legs) leg.rotation.x = lerp(leg.rotation.x, 0, .15);
  }

  if (raceActive) {
    const elapsed = (now - raceStartTime) / 1000;
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed - minutes * 60;
    $('raceTime').textContent = `${String(minutes).padStart(2, '0')}:${seconds.toFixed(1).padStart(4, '0')}`;

    if (raceType !== 'time') {
      rival.visible = raceType === 'sprint';
      rivalSpeed = lerp(rivalSpeed, 55 + Math.min(12, elapsed * .12), .018);
      if (raceType === 'sprint') {
        rivalRouteT = clamp(rivalRouteT + rivalSpeed * dt / routeCurve.getLength(), 0, 1);
        const rivalPoint = routePoint(rivalRouteT);
        rival.position.copy(rivalPoint); rival.position.y += .05;
        rival.rotation.y = Math.atan2(routeTangent(rivalRouteT).x, routeTangent(rivalRouteT).z);
      }
    } else rival.visible = false;

    const nextCheckpoint = checkpointTs[checkpointIndex];
    if (nextCheckpoint && playerRouteT >= nextCheckpoint) {
      checkpointIndex++;
      $('raceProgress').textContent = raceType === 'drift'
        ? `DRIFT SCORE ${String(Math.round(driftScore)).padStart(3, '0')} / 1,200`
        : `CHECKPOINT ${String(Math.min(checkpointIndex + 1, 4)).padStart(2, '0')} / 04`;
      showToast('CHECKPOINT', `${checkpointIndex} of 4 reached.`);
    }

    if (raceType === 'drift') {
      $('raceProgress').textContent = `DRIFT SCORE ${String(Math.round(driftScore)).padStart(3, '0')} / 1,200`;
      if (driftScore >= 1200 && playerRouteT >= .98) finishRace(true);
      else if (playerRouteT >= .98) finishRace(false);
    } else if (raceType === 'time') {
      if (elapsed <= 75 && playerRouteT >= .98) finishRace(true);
      else if (elapsed > 75 && playerRouteT < .98) finishRace(false);
      else $('raceProgress').textContent = `TIME TARGET 01:15 · ${$('raceTime').textContent}`;
    } else {
      if (rivalRouteT >= .98) finishRace(false);
      else if (playerRouteT >= .98) finishRace(true);
    }
  } else {
    rival.position.y = terrainHeight(rival.position.x, rival.position.z) + .05;
  }

  if (fuel <= 0) showToast?.('OUT OF FUEL', 'Walk to a stop or switch to free roam.');
  for (const trafficCar of traffic) {
    trafficCar.userData.trafficT = (trafficCar.userData.trafficT + trafficCar.userData.trafficDirection * trafficCar.userData.trafficSpeed * dt / routeCurve.getLength() + 1) % 1;
    const trafficPoint = routePoint(trafficCar.userData.trafficT);
    trafficCar.position.copy(trafficPoint);
    trafficCar.position.y += .05;
    trafficCar.rotation.y = Math.atan2(routeTangent(trafficCar.userData.trafficT).x, routeTangent(trafficCar.userData.trafficT).z);
  }
  if (rain.visible) {
    const attr = rain.geometry.attributes.position;
    for (let i = 1; i < attr.array.length; i += 3) {
      attr.array[i] -= 35 * dt;
      if (attr.array[i] < 2) attr.array[i] = 110;
    }
    attr.needsUpdate = true;
    rain.position.copy(player.position);
  }
  updateHUD();
  drawMap();
  const nearbyProperty = getNearbyProperty();
  const prompt = $('interactionPrompt');
  if (nearbyProperty && mode === 'walk') {
    prompt.classList.remove('hidden');
    $('interactionLabel').textContent = nearbyProperty === 'house' ? 'ENTER SAFEHOUSE' : nearbyProperty === 'garage' ? 'OPEN GARAGE' : 'ENTER DEALERSHIP';
  } else prompt.classList.add('hidden');
  setEngineAudio();

  if (mode === 'drive') {
    const behind = new THREE.Vector3(-Math.sin(playerYaw) * 10.5, 5.8, -Math.cos(playerYaw) * 10.5);
    camera.position.lerp(player.position.clone().add(behind), .08);
    const lookAhead = player.position.clone().add(new THREE.Vector3(Math.sin(playerYaw) * 16, 2.2, Math.cos(playerYaw) * 16));
    camera.lookAt(lookAhead);
  } else {
    const forward = new THREE.Vector3(Math.sin(walkLook), 0, Math.cos(walkLook));
    const target = walker.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    camera.position.lerp(target.clone().add(forward.clone().multiplyScalar(-4.5)).add(new THREE.Vector3(0, 1.1, 0)), .12);
    camera.lookAt(target.clone().add(forward.multiplyScalar(5)));
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setSize(innerWidth, innerHeight);
});

showToast('EXPLORE THE RIDGE', 'Turn up the mountain road to Marilaque.');
requestAnimationFrame(animate);
