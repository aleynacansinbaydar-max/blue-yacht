import {
  Engine,
  Scene,
  Vector3,
  Color3,
  Color4,
  HemisphericLight,
  DirectionalLight,
  MeshBuilder,
  StandardMaterial,
  FreeCamera,
  Mesh,
  TransformNode,
  DynamicTexture
} from "@babylonjs/core";

import * as L from "leaflet";
import "leaflet/dist/leaflet.css";

type GameMode = "free" | "guest" | "training" | "practice" | "colreg";

interface Bay {
  name: string;
  x: number;
  z: number;
  lat: number;
  lng: number;
}

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`HTML elementi bulunamadı: ${id}`);
  return element as T;
};

const canvas = $("renderCanvas") as HTMLCanvasElement;
const engine = new Engine(canvas, true, {
  antialias: false,
  stencil: true,
  preserveDrawingBuffer: false,
  powerPreference: "high-performance"
});

const scene = new Scene(engine);
scene.clearColor = new Color4(0.48, 0.72, 0.83, 1);
scene.collisionsEnabled = false;

const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
sky.intensity = 0.95;

const sun = new DirectionalLight(
  "sun",
  new Vector3(-0.5, -1, 0.4),
  scene
);
sun.position = new Vector3(100, 150, -100);
sun.intensity = 1.1;

function mat(name: string, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = color;
  material.specularColor = new Color3(0.3, 0.3, 0.3);
  return material;
}

const seaMat = mat("sea-material", new Color3(0.025, 0.23, 0.34));
seaMat.specularColor = new Color3(0.55, 0.7, 0.8);
seaMat.specularPower = 80;

const hullMat = mat("hull-material", new Color3(0.92, 0.93, 0.88));
const deckMat = mat("deck-material", new Color3(0.55, 0.39, 0.24));
const glassMat = mat("glass-material", new Color3(0.04, 0.22, 0.3));
const darkMat = mat("dark-material", new Color3(0.035, 0.06, 0.08));
const islandMat = mat("island-material", new Color3(0.18, 0.34, 0.2));
const rockMat = mat("rock-material", new Color3(0.36, 0.34, 0.27));
const foamMat = mat("foam-material", new Color3(0.78, 0.9, 0.94));
const skinMat = mat("skin-material", new Color3(0.72, 0.49, 0.34));
const clothesA = mat("clothes-a", new Color3(0.88, 0.35, 0.16));
const clothesB = mat("clothes-b", new Color3(0.12, 0.35, 0.7));
const clothesC = mat("clothes-c", new Color3(0.15, 0.52, 0.4));

const sea = MeshBuilder.CreateGround(
  "open-water",
  { width: 2200, height: 2200, subdivisions: 2 },
  scene
);
sea.position.y = -0.5;
sea.material = seaMat;

const yacht = new TransformNode("yacht-root", scene);
yacht.position.set(18, 0, -65);

function boatPart(
  name: string,
  size: { width: number; height: number; depth: number },
  position: Vector3,
  material: StandardMaterial
): Mesh {
  const part = MeshBuilder.CreateBox(name, size, scene);
  part.parent = yacht;
  part.position.copyFrom(position);
  part.material = material;
  return part;
}

boatPart("main-hull", { width: 4.2, height: 1.1, depth: 11 }, new Vector3(0, 0.15, 0), hullMat);
boatPart("main-deck", { width: 3.8, height: 0.22, depth: 8.5 }, new Vector3(0, 0.8, -0.2), deckMat);
boatPart("aft-platform", { width: 3.7, height: 0.2, depth: 2.2 }, new Vector3(0, 0.75, -5.1), deckMat);
boatPart("cabin", { width: 2.8, height: 1.45, depth: 3.8 }, new Vector3(0, 1.55, -0.7), hullMat);
boatPart("cabin-windows", { width: 2.83, height: 0.65, depth: 3.82 }, new Vector3(0, 1.65, -0.7), glassMat);
boatPart("cabin-roof", { width: 3.1, height: 0.18, depth: 4.1 }, new Vector3(0, 2.38, -0.7), hullMat);
boatPart("front-window", { width: 2.5, height: 0.65, depth: 0.08 }, new Vector3(0, 1.7, 1.25), glassMat);
boatPart("radar-support", { width: 0.12, height: 1.4, depth: 0.12 }, new Vector3(0, 3.15, -0.7), darkMat);
boatPart("radar", { width: 1.2, height: 0.08, depth: 0.3 }, new Vector3(0, 3.9, -0.7), darkMat);

const bowTip = MeshBuilder.CreateCylinder(
  "bow-tip",
  { height: 1.1, diameterTop: 0, diameterBottom: 4.1, tessellation: 4 },
  scene
);
bowTip.parent = yacht;
bowTip.position.set(0, 0.15, 5.4);
bowTip.rotation.x = Math.PI / 2;
bowTip.rotation.y = Math.PI / 4;
bowTip.material = hullMat;

const wake: Mesh[] = [];
for (let i = 0; i < 5; i++) {
  const part = MeshBuilder.CreateBox(
    `wake-${i}`,
    { width: 1.2 + i * 0.28, height: 0.035, depth: 1.8 },
    scene
  );
  part.parent = yacht;
  part.position.set(0, 0.08, -6.5 - i * 2);
  part.material = foamMat;
  part.visibility = 0;
  wake.push(part);
}

const camera = new FreeCamera("follow-camera", new Vector3(0, 9, -22), scene);
camera.minZ = 0.1;
camera.maxZ = 3000;
camera.fov = 0.85;
camera.inputs.clear();

let cameraMode = 0;
let heading = 0;
let speed = 0;
let throttle = 0;
let rudder = 0;
let bowThruster = 0;
let joystickX = 0;
let anchored = false;
let chainLength = 30;
let gameMode: GameMode = "free";
let missionStage = 0;
let missionTarget: Bay | null = null;
let targetBay: Bay | null = null;
let alertTimer = 0;
let elapsed = 0;
let timeMode = 0;
let lastHudUpdate = 0;
let collisionCooldown = 0;

const bays: Bay[] = [
  { name: "Göcek Marina", x: 18, z: -15, lat: 36.7535, lng: 28.9418 },
  { name: "Bedri Rahmi Koyu", x: -115, z: 120, lat: 36.7335, lng: 28.9055 },
  { name: "Sarsala Koyu", x: -185, z: 245, lat: 36.6965, lng: 28.8805 },
  { name: "Yassıca Adaları", x: -35, z: 155, lat: 36.7405, lng: 28.9185 },
  { name: "Fethiye Körfezi", x: 205, z: 135, lat: 36.6215, lng: 29.1055 },
  { name: "Ece Saray Marina", x: 240, z: 190, lat: 36.6225, lng: 29.105 },
  { name: "Ölüdeniz", x: 280, z: -110, lat: 36.5485, lng: 29.115 }
];

const obstacles: { x: number; z: number; radius: number }[] = [];

function createIsland(x: number, z: number, radius: number): void {
  const base = MeshBuilder.CreateCylinder(
    "island-base",
    { height: 7, diameter: radius * 2, tessellation: 12 },
    scene
  );
  base.position.set(x, 1.2, z);
  base.material = islandMat;

  const peak = MeshBuilder.CreateSphere(
    "island-hill",
    { diameter: radius * 1.4, segments: 8 },
    scene
  );
  peak.position.set(x + radius * 0.12, 5, z - radius * 0.08);
  peak.scaling.y = 0.55;
  peak.material = rockMat;

  obstacles.push({ x, z, radius: radius * 0.83 });
}

createIsland(-90, 40, 45);
createIsland(-160, 190, 35);
createIsland(-25, 260, 50);
createIsland(120, -160, 45);
createIsland(350, 60, 55);
createIsland(390, 250, 65);
createIsland(-310, -70, 55);
createIsland(90, 340, 38);
createIsland(-260, 360, 42);

function createWorldLabel(name: string, x: number, z: number): void {
  const texture = new DynamicTexture(
    `label-texture-${name}`,
    { width: 512, height: 128 },
    scene,
    false
  );
  texture.hasAlpha = true;
  const ctx = texture.getContext();
  ctx.font = "bold 42px Arial";
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.shadowColor = "#173b45";
  ctx.shadowBlur = 8;
  ctx.fillText(name, 256, 76);
  texture.update();

  const label = MeshBuilder.CreatePlane(
    `label-${name}`,
    { width: 32, height: 8 },
    scene
  );
  const labelMat = new StandardMaterial(`label-material-${name}`, scene);
  labelMat.diffuseTexture = texture;
  labelMat.opacityTexture = texture;
  labelMat.emissiveColor = Color3.White();
  labelMat.disableLighting = true;
  label.material = labelMat;
  label.position.set(x, 15, z);
  label.billboardMode = Mesh.BILLBOARDMODE_ALL;
}

bays.forEach((bay) => createWorldLabel(bay.name, bay.x, bay.z));

const marinaX = 18;
const marinaZ = -15;

const dock = MeshBuilder.CreateBox(
  "marina-pier",
  { width: 13, height: 0.7, depth: 32 },
  scene
);
dock.position.set(marinaX, 0, marinaZ);
dock.material = deckMat;

for (let i = 0; i < 5; i++) {
  const post = MeshBuilder.CreateCylinder(
    `dock-post-${i}`,
    { height: 2.3, diameter: 0.35 },
    scene
  );
  post.position.set(marinaX - 5.5, -0.45, marinaZ - 12 + i * 6);
  post.material = darkMat;

  const post2 = post.clone(`dock-post-right-${i}`);
  if (post2) post2.position.x = marinaX + 5.5;
}

interface Person {
  root: TransformNode;
  start: Vector3;
  moving: boolean;
  progress: number;
  destination: Vector3;
}

const passengers: Person[] = [];

function createPerson(
  x: number,
  z: number,
  clothing: StandardMaterial
): Person {
  const root = new TransformNode("guest-root", scene);
  root.position.set(x, 0, z);

  const torso = MeshBuilder.CreateCylinder(
    "guest-torso",
    { height: 1.05, diameterTop: 0.34, diameterBottom: 0.48, tessellation: 8 },
    scene
  );
  torso.parent = root;
  torso.position.y = 0.85;
  torso.material = clothing;

  const head = MeshBuilder.CreateSphere(
    "guest-head",
    { diameter: 0.42, segments: 8 },
    scene
  );
  head.parent = root;
  head.position.y = 1.55;
  head.material = skinMat;

  const leftArm = MeshBuilder.CreateCylinder(
    "guest-left-arm",
    { height: 0.75, diameter: 0.14 },
    scene
  );
  leftArm.parent = root;
  leftArm.position.set(-0.3, 0.85, 0);
  leftArm.rotation.z = -0.2;
  leftArm.material = clothing;

  const rightArm = leftArm.clone("guest-right-arm");
  if (rightArm) {
    rightArm.parent = root;
    rightArm.position.x = 0.3;
    rightArm.rotation.z = 0.2;
  }

  const leftLeg = MeshBuilder.CreateCylinder(
    "guest-left-leg",
    { height: 0.65, diameter: 0.17 },
    scene
  );
  leftLeg.parent = root;
  leftLeg.position.set(-0.12, 0.28, 0);
  leftLeg.material = darkMat;

  const rightLeg = leftLeg.clone("guest-right-leg");
  if (rightLeg) {
    rightLeg.parent = root;
    rightLeg.position.x = 0.12;
  }

  return {
    root,
    start: root.position.clone(),
    moving: false,
    progress: 0,
    destination: root.position.clone()
  };
}

passengers.push(createPerson(12, -29, clothesA));
passengers.push(createPerson(18, -29, clothesB));
passengers.push(createPerson(24, -29, clothesC));

function setPersonMoving(person: Person, destination: Vector3): void {
  person.start = person.root.position.clone();
  person.destination = destination.clone();
  person.progress = 0;
  person.moving = true;
}

function updatePeople(dt: number): void {
  for (const person of passengers) {
    if (!person.moving) continue;
    person.progress += dt * 0.32;
    const t = Math.min(person.progress, 1);
    person.root.position = Vector3.Lerp(person.start, person.destination, t);
    person.root.position.y = Math.abs(Math.sin(t * Math.PI * 8)) * 0.08;
    if (t >= 1) {
      person.moving = false;
      person.root.position.y = 0;
    }
  }
}

const speedEl = $("speed");
const gearEl = $("gear");
const depthEl = $("depth");
const windEl = $("wind");
const zoneEl = $("zone");
const compassEl = $("compass");
const coordinatesEl = $("coordinates");
const alertBox = $("alertBox");
const throttleInput = $("throttle") as HTMLInputElement;
const throttleValue = $("throttleValue");
const anchorPanel = $("anchorPanel");
const chainSlider = $("chainSlider") as HTMLInputElement;
const chainValue = $("chainValue");
const anchorAdvice = $("anchorAdvice");
const missionPanel = $("missionPanel");
const missionStatus = $("missionStatus");
const missionText = $("missionText");
const mapModal = $("mapModal");
const modeModal = $("modeModal");
const minimap = $("minimap") as HTMLCanvasElement;
const miniCtx = minimap.getContext("2d");
const targetInfo = $("targetInfo");
const mapDistance = $("map-distance");

function showAlert(message: string): void {
  alertBox.textContent = message;
  alertBox.classList.remove("hidden");
  alertTimer = 3.5;
}

function closeModal(element: HTMLElement): void {
  element.classList.add("hidden");
}

function distanceTo(x: number, z: number): number {
  return Math.hypot(yacht.position.x - x, yacht.position.z - z);
}

function nearestBay(): Bay {
  return bays.reduce((best, bay) =>
    distanceTo(bay.x, bay.z) < distanceTo(best.x, best.z) ? bay : best
  );
}

function updateZone(): void {
  const bay = nearestBay();
  const distance = distanceTo(bay.x, bay.z);
  zoneEl.textContent = distance < 100 ? bay.name : "Göcek Körfezi";

  const simulatedDepth = Math.max(4, Math.min(38, 7 + distance * 0.055));
  depthEl.textContent = simulatedDepth.toFixed(1);

  const lat = 36.7535 + (yacht.position.z + 65) * 0.00008;
  const lng = 28.9418 + (yacht.position.x - 18) * 0.00008;
  coordinatesEl.textContent = `${lat.toFixed(4)}°N / ${lng.toFixed(4)}°E`;

  if (simulatedDepth < 6 && Math.abs(speed) > 1.5) {
    showAlert("DİKKAT: Sığ su bölgesine yaklaşıyorsun.");
  }
}

function updateCamera(): void {
  let offset: Vector3;

  if (cameraMode === 0) {
    offset = new Vector3(
      -Math.sin(heading) * 23,
      10,
      -Math.cos(heading) * 23
    );
  } else if (cameraMode === 1) {
    offset = new Vector3(0, 5.5, -12);
  } else {
    offset = new Vector3(0, 48, 0.01);
  }

  const desired = yacht.position.add(offset);
  camera.position = Vector3.Lerp(camera.position, desired, 0.075);
  camera.setTarget(yacht.position.add(new Vector3(0, 1, 0)));
}

function checkCollisions(): void {
  if (collisionCooldown > 0) return;

  for (const obstacle of obstacles) {
    const dx = yacht.position.x - obstacle.x;
    const dz = yacht.position.z - obstacle.z;
    const d = Math.hypot(dx, dz);

    if (d < obstacle.radius + 5) {
      speed = 0;
      throttle = 0;
      throttleInput.value = "0";
      throttleValue.textContent = "0%";
      yacht.position.x += (dx / Math.max(d, 0.1)) * 3;
      yacht.position.z += (dz / Math.max(d, 0.1)) * 3;
      collisionCooldown = 2;
      showAlert("KARA TEMASI! Manevra yaparak güvenli mesafeye çık.");
      break;
    }
  }
}

function updateMovement(dt: number): void {
  const desiredSpeed = anchored ? 0 : throttle * 0.012;
  speed += (desiredSpeed - speed) * Math.min(1, dt * 0.8);

  if (anchored) {
    speed *= 0.9;
    if (Math.abs(speed) < 0.015) speed = 0;
    return;
  }

  const steering = 0.18 + Math.min(1, Math.abs(speed) * 0.35);
  const reverse = speed < -0.05 ? -1 : 1;
  heading += rudder * steering * reverse * dt * 0.65;

  const forward = new Vector3(Math.sin(heading), 0, Math.cos(heading));
  const sideways = new Vector3(Math.cos(heading), 0, -Math.sin(heading));

  yacht.position.addInPlace(forward.scale(speed * dt * 9));
  yacht.position.addInPlace(sideways.scale(bowThruster * dt * 2.2));

  yacht.rotation.y = heading;
  yacht.rotation.z = -rudder * Math.min(0.1, Math.abs(speed) * 0.035);
  yacht.rotation.x = Math.sin(elapsed * 1.2) * Math.min(0.025, Math.abs(speed) * 0.008);

  const knots = Math.abs(speed) * 12;
  for (const part of wake) part.visibility = knots > 0.5 ? 0.8 : 0;

  checkCollisions();
  updateZone();

  if (missionTarget && missionStage === 2) {
    const d = distanceTo(missionTarget.x, missionTarget.z);
    if (d < 22 && knots < 2.5) {
      missionStage = 3;
      missionStatus.textContent = "Tamamlandı";
      missionText.textContent = "Misafirleri güvenli şekilde indirdin. Görev tamamlandı!";
      showAlert("GÖREV TAMAMLANDI!");
    }
  }
}

function updateHud(): void {
  const knots = Math.abs(speed) * 12;
  speedEl.textContent = knots.toFixed(1);
  gearEl.textContent = throttle > 2 ? "F" : throttle < -2 ? "R" : "N";
  compassEl.textContent = `${Math.round(((heading * 180 / Math.PI) + 360) % 360)}°`;
  windEl.textContent = "8 kn*";
  throttleValue.textContent = `${Math.round(throttle)}%`;
}

function drawMinimap(): void {
  if (!miniCtx) return;
  const w = minimap.width;
  const h = minimap.height;
  miniCtx.clearRect(0, 0, w, h);
  miniCtx.fillStyle = "#174c60";
  miniCtx.fillRect(0, 0, w, h);

  const scale = 0.22;
  miniCtx.fillStyle = "#426c43";

  for (const obstacle of obstacles) {
    const x = w / 2 + (obstacle.x - yacht.position.x) * scale;
    const y = h / 2 + (obstacle.z - yacht.position.z) * scale;
    miniCtx.beginPath();
    miniCtx.arc(x, y, Math.max(3, obstacle.radius * scale), 0, Math.PI * 2);
    miniCtx.fill();
  }

  miniCtx.save();
  miniCtx.translate(w / 2, h / 2);
  miniCtx.rotate(heading);
  miniCtx.fillStyle = "#fff";
  miniCtx.beginPath();
  miniCtx.moveTo(0, -9);
  miniCtx.lineTo(-5, 7);
  miniCtx.lineTo(5, 7);
  miniCtx.closePath();
  miniCtx.fill();
  miniCtx.restore();
}

let map: L.Map | null = null;
let boatMarker: L.Marker | null = null;
let targetMarker: L.Marker | null = null;
let mapReady = false;

function createMap(): void {
  if (mapReady) return;

  map = L.map("full-map", {
    zoomControl: true,
    attributionControl: true
  }).setView([36.74, 28.95], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);

  for (const bay of bays) {
    L.marker([bay.lat, bay.lng])
      .addTo(map)
      .bindPopup(`<b>${bay.name}</b><br>Simülasyon hedefi`);
  }

  boatMarker = L.circleMarker([36.7535, 28.9418], {
    radius: 8,
    color: "#ffffff",
    fillColor: "#1bb5e0",
    fillOpacity: 1
  }).addTo(map).bindPopup("Blue Horizon");

  map.on("click", (event: L.LeafletMouseEvent) => {
    const closest = bays.reduce((best, bay) => {
      const d = map!.distance(event.latlng, L.latLng(bay.lat, bay.lng));
      const bd = map!.distance(event.latlng, L.latLng(best.lat, best.lng));
      return d < bd ? bay : best;
    });
    selectDestination(closest);
  });

  mapReady = true;
  window.setTimeout(() => map?.invalidateSize(), 100);
}

function updateMap(): void {
  if (!map || !boatMarker) return;

  const lat = 36.7535 + (yacht.position.z + 65) * 0.00008;
  const lng = 28.9418 + (yacht.position.x - 18) * 0.00008;
  boatMarker.setLatLng([lat, lng]);

  if (targetBay) {
    const d = distanceTo(targetBay.x, targetBay.z);
    mapDistance.textContent = `Hedef: ${targetBay.name} · ${((d / 1852) * 1000).toFixed(0)} m`;
  } else {
    mapDistance.textContent = "Hedef seçilmedi";
  }
}

function selectDestination(bay: Bay): void {
  targetBay = bay;
  targetInfo.textContent = `Seçilen hedef: ${bay.name}`;
  if (map) {
    if (targetMarker) targetMarker.remove();
    targetMarker = L.marker([bay.lat, bay.lng]).addTo(map).bindPopup(bay.name);
    targetMarker.openPopup();
  }
  showAlert(`${bay.name} hedef olarak seçildi.`);
}

$("mapBtn").addEventListener("click", () => {
  mapModal.classList.remove("hidden");
  createMap();
  window.setTimeout(() => map?.invalidateSize(), 120);
});

$("closeMap").addEventListener("click", () => closeModal(mapModal));
$("expandMapBtn").addEventListener("click", () => {
  mapModal.classList.remove("hidden");
  createMap();
  window.setTimeout(() => map?.invalidateSize(), 120);
});

$("clearTargetBtn").addEventListener("click", () => {
  targetBay = null;
  if (targetMarker) targetMarker.remove();
  targetMarker = null;
  targetInfo.textContent = "Hedef seçilmedi.";
  showAlert("Hedef kaldırıldı.");
});

$("modeBtn").addEventListener("click", () => modeModal.classList.remove("hidden"));

$("closeMode").addEventListener("click", () => closeModal(modeModal));

function startMode(mode: GameMode): void {
  gameMode = mode;
  closeModal(modeModal);
  missionPanel.classList.remove("hidden");
  missionStage = 0;
  missionTarget = null;
  targetBay = null;

  if (mode === "free") {
    missionPanel.classList.add("hidden");
    showAlert("Serbest seyir başladı. Koyları keşfet!");
  } else if (mode === "guest") {
    missionStatus.textContent = "Misafir alımı";
    missionText.textContent = "Marinaya yaklaş. Hızı 2 knot altına indir ve misafirleri al.";
    missionStage = 1;
    showAlert("Misafir transferi: Marinadaki misafirlerin yanına yanaş.");
  } else if (mode === "training") {
    missionStatus.textContent = "Eğitim";
    missionText.textContent = "Düşük hızda dönüş, geri manevra ve yanaşma çalış.";
    showAlert("Manevra eğitimi başladı.");
  } else if (mode === "practice") {
    missionStatus.textContent = "Yanaşma";
    missionText.textContent = "Göcek iskelesine düşük hızla yanaş. Çarpışmadan dur.";
    missionTarget = bays[0];
    targetBay = bays[0];
  } else {
    missionStatus.textContent = "Trafik senaryosu";
    missionText.textContent = "Diğer tekneleri gözlemle. Güvenli geçiş ve çatışmayı önleme kurallarını uygula.";
    showAlert("COLREG senaryosu: Trafiği gözlemle ve güvenli geçiş yap.");
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode as GameMode;
    startMode(mode);
  });
});

function updateGuestMission(): void {
  if (gameMode !== "guest" || missionStage !== 1) return;

  const nearDock = distanceTo(marinaX, -29) < 18;
  const slowEnough = Math.abs(speed) * 12 < 2.5;

  if (nearDock && slowEnough) {
    missionStage = 2;
    missionStatus.textContent = "Misafirler teknede";
    missionText.textContent = "Misafirler tekneye biniyor. Şimdi Bedri Rahmi Koyu'na git.";
    passengers.forEach((person, i) => {
      setPersonMoving(person, new Vector3(
        -0.8 + i * 0.8,
        0,
        -3.5 + i * 0.5
      ));
    });
    missionTarget = bays[1];
    targetBay = bays[1];
    showAlert("Misafirler tekneye bindi. Bedri Rahmi Koyu'na ilerle.");
  }
}

$("anchorBtn").addEventListener("click", () => {
  anchorPanel.classList.toggle("hidden");
  anchorAdvice.textContent = anchored
    ? "Demir atılı. Demiri alarak seyire devam edebilirsin."
    : "Demir atmadan önce hızını düşür ve uygun derinliği kontrol et.";
});

chainSlider.addEventListener("input", () => {
  chainLength = Number(chainSlider.value);
  chainValue.textContent = `${chainLength} m`;
});

$("anchorAction").addEventListener("click", () => {
  if (!anchored && Math.abs(speed) * 12 > 1.5) {
    showAlert("Demir atmadan önce hızı 1.5 knot altına düşür.");
    return;
  }

  anchored = !anchored;
  $("anchorAction").textContent = anchored ? "Demiri Al" : "Demir At";
  anchorAdvice.textContent = anchored
    ? `Demir atıldı. Zincir uzunluğu: ${chainLength} metre.`
    : "Demir alındı. Seyire hazırsın.";
  showAlert(anchored ? "DEMİR ATILDI" : "DEMİR ALINDI");
});

$("closeAnchor").addEventListener("click", () => closeModal(anchorPanel));

$("cameraBtn").addEventListener("click", () => {
  cameraMode = (cameraMode + 1) % 3;
  showAlert(
    cameraMode === 0 ? "Takip kamerası" :
    cameraMode === 1 ? "Yakın kamera" : "Üst kamera"
  );
});

$("timeBtn").addEventListener("click", () => {
  timeMode = (timeMode + 1) % 3;
  if (timeMode === 0) {
    scene.clearColor = new Color4(0.48, 0.72, 0.83, 1);
    sky.intensity = 0.95;
    showAlert("Gündüz");
  } else if (timeMode === 1) {
    scene.clearColor = new Color4(0.95, 0.48, 0.27, 1);
    sky.intensity = 0.65;
    showAlert("Gün batımı");
  } else {
    scene.clearColor = new Color4(0.025, 0.06, 0.13, 1);
    sky.intensity = 0.25;
    showAlert("Gece");
  }
});

throttleInput.addEventListener("input", () => {
  throttle = Number(throttleInput.value);
  throttleValue.textContent = `${Math.round(throttle)}%`;
});

const keys = new Set<string>();

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);

  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

window.addEventListener("blur", () => {
  keys.clear();
  joystickX = 0;
  rudder = 0;
  bowThruster = 0;
});

function updateKeyboard(): void {
  rudder = joystickX;
  bowThruster = 0;

  if (keys.has("a") || keys.has("arrowleft")) rudder = -1;
  if (keys.has("d") || keys.has("arrowright")) rudder = 1;
  if (keys.has("q")) bowThruster = -1;
  if (keys.has("e")) bowThruster = 1;

  if (keys.has("w") || keys.has("arrowup")) {
    throttle = 65;
    throttleInput.value = "65";
  } else if (keys.has("s") || keys.has("arrowdown")) {
    throttle = -45;
    throttleInput.value = "-45";
  } else {
    throttle = Number(throttleInput.value);
  }
}

const joystickBase = $("joystick-base");
const joystickKnob = $("joystick-knob");
let joystickActive = false;

function moveJoystick(event: PointerEvent): void {
  if (!joystickActive) return;

  const rect = joystickBase.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const maxDistance = rect.width * 0.32;

  let dx = event.clientX - centerX;
  let dy = event.clientY - centerY;
  const distance = Math.hypot(dx, dy);

  if (distance > maxDistance) {
    dx = dx / distance * maxDistance;
    dy = dy / distance * maxDistance;
  }

  joystickX = Math.max(-1, Math.min(1, dx / maxDistance));
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function releaseJoystick(): void {
  joystickActive = false;
  joystickX = 0;
  joystickKnob.style.transform = "translate(0, 0)";
}

joystickBase.addEventListener("pointerdown", (event) => {
  joystickActive = true;
  joystickBase.setPointerCapture(event.pointerId);
  moveJoystick(event);
});
joystickBase.addEventListener("pointermove", moveJoystick);
joystickBase.addEventListener("pointerup", releaseJoystick);
joystickBase.addEventListener("pointercancel", releaseJoystick);

function updateMission(): void {
  updateGuestMission();

  if (gameMode === "practice" && missionTarget) {
    const d = distanceTo(missionTarget.x, missionTarget.z);
    if (d < 18 && Math.abs(speed) * 12 < 1) {
      missionStatus.textContent = "Yanaşma başarılı";
      missionText.textContent = "Tekneyi güvenli şekilde durdurdun.";
    }
  }
}

engine.runRenderLoop(() => {
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
  elapsed += dt;

  updateKeyboard();
  updateMovement(dt);
  updatePeople(dt);
  updateCamera();
  updateMission();

  collisionCooldown = Math.max(0, collisionCooldown - dt);
  alertTimer = Math.max(0, alertTimer - dt);

  if (alertTimer <= 0) alertBox.classList.add("hidden");

  if (elapsed - lastHudUpdate > 0.2) {
    updateHud();
    drawMinimap();
    updateMap();
    lastHudUpdate = elapsed;
  }

  scene.render();
});

window.addEventListener("resize", () => engine.resize());

updateHud();
updateZone();
drawMinimap();

showAlert("Blue Horizon'a hoş geldin. Kontrolleri kullanarak seyire başla.");
