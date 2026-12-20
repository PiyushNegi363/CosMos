import * as THREE from 'three';
import { mountModelViewport, addStarfield, createSoftParticleTexture } from '../assets/js/modelViewer.js';

// Deterministic 2D hash & multi-octave FBM noise for planetary terrain & hull maps
function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2d(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2d(x, y, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2d(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

function createMarsSurfaceTextures() {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = fbm2d((x / size) * 8.0, (y / size) * 8.0, 4);
      const fine = fbm2d((x / size) * 28.0 + 11.3, (y / size) * 28.0 + 4.7, 3);
      const h = THREE.MathUtils.clamp(n * 0.72 + fine * 0.28, 0, 1);

      // Iron-oxide highlands blended with dark basalt dust plains
      cImg.data[idx] = Math.round(74 + h * 112);
      cImg.data[idx + 1] = Math.round(31 + h * 54);
      cImg.data[idx + 2] = Math.round(19 + h * 31);
      cImg.data[idx + 3] = 255;

      const bVal = Math.round(h * 255);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: new THREE.CanvasTexture(colorCanvas),
    bumpMap: new THREE.CanvasTexture(bumpCanvas)
  };
}

function createSolarWingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0c162b';
  ctx.fillRect(0, 0, 256, 128);

  // Photovoltaic wafer grid & metallic silver busbars
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(224, 159, 62, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();
  return new THREE.CanvasTexture(canvas);
}

function createHullPlatingTexture() {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  cCtx.fillStyle = '#b4b8c2';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 64) {
      const shade = 165 + Math.floor(hash2d(x, y) * 35);
      cCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 8})`;
      cCtx.fillRect(x + 2, y + 2, 60, 28);
      bCtx.fillStyle = `rgb(${145 + Math.floor(hash2d(x + 3, y) * 40)},150,150)`;
      bCtx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  return {
    map: new THREE.CanvasTexture(colorCanvas),
    bumpMap: new THREE.CanvasTexture(bumpCanvas)
  };
}

function createHabitatWindowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 64);

  for (let x = 4; x < 512; x += 12) {
    const lit = hash2d(x, 7) > 0.18;
    ctx.fillStyle = lit ? (hash2d(x, 19) > 0.35 ? '#fbbf24' : '#fde68a') : '#27272e';
    ctx.fillRect(x, 16, 8, 12);
    ctx.fillRect(x, 36, 8, 12);
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds physical 3D geodesic alloy struts & node hubs for an upper hemisphere.
 */
function buildGeodesicStruts(radius, detail, strutMat, hubMat) {
  const group = new THREE.Group();
  const baseGeo = new THREE.IcosahedronGeometry(radius, detail);
  const posAttr = baseGeo.attributes.position;

  const verts = [];
  const vertMap = new Map();
  const edgeSet = new Set();
  const edges = [];

  function getVertIndex(x, y, z) {
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!vertMap.has(key)) {
      vertMap.set(key, verts.length);
      verts.push(new THREE.Vector3(x, y, z));
    }
    return vertMap.get(key);
  }

  for (let i = 0; i < posAttr.count; i += 3) {
    const a = getVertIndex(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    const b = getVertIndex(posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1));
    const c = getVertIndex(posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2));
    [[a, b], [b, c], [c, a]].forEach(([u, v]) => {
      if (verts[u].y < -0.02 || verts[v].y < -0.02) return;
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([verts[u], verts[v]]);
      }
    });
  }

  const strutGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 6);
  const strutsMesh = new THREE.InstancedMesh(strutGeo, strutMat, edges.length);
  strutsMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();

  edges.forEach(([p1, p2], idx) => {
    mid.addVectors(p1, p2).multiplyScalar(0.5);
    dir.subVectors(p2, p1);
    const len = dir.length();
    dummy.position.copy(mid);
    dummy.quaternion.setFromUnitVectors(up, dir.normalize());
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    strutsMesh.setMatrixAt(idx, dummy.matrix);
  });
  strutsMesh.instanceMatrix.needsUpdate = true;
  group.add(strutsMesh);

  const upperVerts = verts.filter((v) => v.y >= -0.02);
  const hubGeo = new THREE.SphereGeometry(0.02, 8, 8);
  const hubsMesh = new THREE.InstancedMesh(hubGeo, hubMat, upperVerts.length);
  upperVerts.forEach((v, idx) => {
    dummy.position.copy(v);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    hubsMesh.setMatrixAt(idx, dummy.matrix);
  });
  hubsMesh.instanceMatrix.needsUpdate = true;
  group.add(hubsMesh);

  baseGeo.dispose();
  return group;
}

function buildMarsDome({ scene, camera }) {
  camera.position.set(2.9, 2.25, 4.3);
  const stars = addStarfield(scene, 550);

  scene.add(new THREE.AmbientLight(0xffedd5, 0.28));
  const sun = new THREE.DirectionalLight(0xfff5e4, 2.6);
  sun.position.set(5.5, 5.5, 3.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 16;
  sun.shadow.camera.left = -3.4;
  sun.shadow.camera.right = 3.4;
  sun.shadow.camera.top = 3.4;
  sun.shadow.camera.bottom = -3.4;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const habitat = new THREE.Group();
  habitat.position.y = -0.36;
  scene.add(habitat);

  // High-resolution Martian cratered terrain disk with coupled albedo + bump textures
  const marsTex = createMarsSurfaceTextures();
  const gridGeo = new THREE.PlaneGeometry(5.6, 5.6, 96, 96);
  gridGeo.rotateX(-Math.PI / 2);
  const pos = gridGeo.attributes.position;
  const craters = [
    { x: -1.78, z: -1.25, r: 0.48, d: 0.16 },
    { x: 1.85, z: 1.25, r: 0.56, d: 0.18 },
    { x: -1.52, z: 1.55, r: 0.36, d: 0.12 },
    { x: 1.62, z: -1.52, r: 0.42, d: 0.13 },
    { x: 0.25, z: 2.05, r: 0.34, d: 0.1 }
  ];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist > 2.75) {
      const clamp = 2.75 / dist;
      pos.setX(i, x * clamp);
      pos.setZ(i, z * clamp);
      pos.setY(i, -0.2);
      continue;
    }
    let y = (fbm2d(x * 1.4 + 3.1, z * 1.4 + 7.2, 4) - 0.45) * 0.24;
    const padMask = THREE.MathUtils.smoothstep(dist, 1.15, 1.72);
    y *= padMask;
    craters.forEach((c) => {
      const cd = Math.hypot(x - c.x, z - c.z);
      if (cd < c.r) {
        const t = cd / c.r;
        y -= c.d * (1 - t * t) * padMask;
      } else if (cd < c.r * 1.38) {
        const rimT = (cd - c.r) / (c.r * 0.38);
        y += c.d * 0.34 * Math.sin(rimT * Math.PI) * padMask;
      }
    });
    pos.setY(i, y);
  }
  gridGeo.computeVertexNormals();

  const terrain = new THREE.Mesh(
    gridGeo,
    new THREE.MeshStandardMaterial({
      map: marsTex.map,
      bumpMap: marsTex.bumpMap,
      bumpScale: 0.05,
      roughness: 0.92,
      metalness: 0.04
    })
  );
  terrain.receiveShadow = true;
  habitat.add(terrain);

  // Basalt Crust Skirt + Terraced Sintered Regolith Protective Berm
  const baseSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(2.75, 2.86, 0.26, 64),
    new THREE.MeshStandardMaterial({ color: 0x35170e, roughness: 0.96 })
  );
  baseSkirt.position.y = -0.14;
  habitat.add(baseSkirt);

  const bermProfile = [
    new THREE.Vector2(1.04, 0),
    new THREE.Vector2(1.36, 0),
    new THREE.Vector2(1.24, 0.14),
    new THREE.Vector2(1.09, 0.24),
    new THREE.Vector2(1.04, 0.24)
  ];
  const sinteredBerm = new THREE.Mesh(
    new THREE.LatheGeometry(bermProfile, 48),
    new THREE.MeshStandardMaterial({
      map: marsTex.map,
      bumpMap: marsTex.bumpMap,
      bumpScale: 0.04,
      color: 0x8b6b5c,
      roughness: 0.88,
      metalness: 0.1
    })
  );
  sinteredBerm.position.y = 0.01;
  sinteredBerm.castShadow = true;
  sinteredBerm.receiveShadow = true;
  habitat.add(sinteredBerm);

  const interiorDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.04, 1.04, 0.06, 48),
    new THREE.MeshStandardMaterial({ color: 0x27272e, roughness: 0.7, metalness: 0.4 })
  );
  interiorDeck.position.y = 0.04;
  interiorDeck.receiveShadow = true;
  habitat.add(interiorDeck);

  // Physical Geodesic Alloy Struts & Clear-Coated Glazing Dome
  const strutMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.82, roughness: 0.26 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xe09f3e, metalness: 0.85, roughness: 0.25 });
  const geodesicStruts = buildGeodesicStruts(1.06, 2, strutMat, hubMat);
  geodesicStruts.position.y = 0.14;
  habitat.add(geodesicStruts);

  const domeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(1.04, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    })
  );
  domeGlass.position.y = 0.14;
  habitat.add(domeGlass);

  // Warm Interior Hydroponic Grow Light + Terraced Life-Support Rings
  const bioLight = new THREE.PointLight(0xffcf87, 1.9, 3.2);
  bioLight.position.set(0, 0.82, 0);
  habitat.add(bioLight);

  const coreTower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.19, 0.72, 20),
    new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.65, roughness: 0.35 })
  );
  coreTower.position.y = 0.42;
  coreTower.castShadow = true;
  habitat.add(coreTower);

  [0.42, 0.74].forEach((r, idx) => {
    const soilTray = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.055, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.9 })
    );
    soilTray.rotation.x = Math.PI / 2;
    soilTray.position.y = 0.14 + idx * 0.12;
    habitat.add(soilTray);

    const canopy = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.042, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x064e3b, emissiveIntensity: 0.45, roughness: 0.75 })
    );
    canopy.rotation.x = Math.PI / 2;
    canopy.position.y = 0.18 + idx * 0.12;
    habitat.add(canopy);
  });

  // Pressurized Corrugated Airlock Tunnel & Crew Module
  const tunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.72, 18),
    new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.72, roughness: 0.35 })
  );
  tunnel.rotation.z = Math.PI / 2;
  tunnel.position.set(1.28, 0.2, 0);
  tunnel.castShadow = true;
  habitat.add(tunnel);

  const crewModule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.33, 0.42, 24),
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.65, roughness: 0.35 })
  );
  crewModule.position.set(1.72, 0.23, 0);
  crewModule.castShadow = true;
  crewModule.receiveShadow = true;
  habitat.add(crewModule);

  const airlockGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.16, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  airlockGlow.position.set(2.02, 0.2, 0);
  habitat.add(airlockGlow);

  // High-Gain Antenna Dish
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.38),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f5, side: THREE.DoubleSide, metalness: 0.75, roughness: 0.25 })
  );
  dish.position.set(1.72, 0.56, 0);
  dish.rotation.x = Math.PI + 0.45;
  dish.castShadow = true;
  habitat.add(dish);

  // Sabatier ISRU LOX/CH4 Tank Farm
  [-0.2, 0.2].forEach((zOff) => {
    const tank = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.45, roughness: 0.35 })
    );
    tank.position.set(1.22, 0.19, 1.15 + zOff);
    tank.castShadow = true;
    habitat.add(tank);
  });

  // Dual-Axis Specular Solar PV Wings
  const solarMat = new THREE.MeshStandardMaterial({
    map: createSolarWingTexture(),
    roughness: 0.18,
    metalness: 0.85
  });
  [-1.46, 1.46].forEach((zPos) => {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.32, 10),
      new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.75, roughness: 0.35 })
    );
    mast.position.set(-1.05, 0.16, zPos);
    mast.castShadow = true;
    habitat.add(mast);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.025, 0.54), solarMat);
    wing.position.set(-1.05, 0.34, zPos);
    wing.rotation.x = zPos > 0 ? -0.38 : 0.38;
    wing.castShadow = true;
    habitat.add(wing);
  });

  // Miniature 6-Wheel Pressurized Rover parked outside airlock
  const rover = new THREE.Group();
  rover.position.set(1.92, 0.08, -0.78);
  rover.rotation.y = 0.55;
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.09, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xe09f3e, metalness: 0.75, roughness: 0.3 })
  );
  chassis.position.y = 0.05;
  chassis.castShadow = true;
  rover.add(chassis);
  const wheelGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x27272e, metalness: 0.6, roughness: 0.65 });
  [-0.1, 0, 0.1].forEach((wx) => {
    [-0.1, 0.1].forEach((wz) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0, wz);
      w.castShadow = true;
      rover.add(w);
    });
  });
  habitat.add(rover);

  // Fine Suspended Martian Dust Motes
  const dustCount = 240;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * 2.65;
    dustPos[i * 3] = Math.cos(angle) * rad;
    dustPos[i * 3 + 1] = 0.06 + Math.random() * 1.15;
    dustPos[i * 3 + 2] = Math.sin(angle) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.05,
      map: createSoftParticleTexture(),
      color: 0xfdba74,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  );
  habitat.add(dust);

  return (_elapsed, delta) => {
    habitat.rotation.y += delta * 0.1;
    dust.rotation.y -= delta * 0.04;
    stars.rotation.y += delta * 0.01;
  };
}

function buildCentrifugeRing(radius, tubeRadius, hullTex, winTex) {
  const ringGroup = new THREE.Group();

  // Outer Armored Torus Hull with procedural plating
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tubeRadius, 24, 72),
    new THREE.MeshStandardMaterial({
      map: hullTex.map,
      bumpMap: hullTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.34,
      metalness: 0.78
    })
  );
  torus.rotation.y = Math.PI / 2;
  torus.castShadow = true;
  torus.receiveShadow = true;
  ringGroup.add(torus);

  // Illuminated Interior Habitat & Agricultural Window Band
  const interiorBand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - tubeRadius * 0.88, radius - tubeRadius * 0.88, tubeRadius * 0.85, 64, 1, true),
    new THREE.MeshStandardMaterial({
      map: winTex,
      emissiveMap: winTex,
      emissive: 0xffd27d,
      emissiveIntensity: 0.9,
      side: THREE.DoubleSide,
      roughness: 0.4
    })
  );
  interiorBand.rotation.z = Math.PI / 2;
  ringGroup.add(interiorBand);

  // Structural Tension Spokes (8 hubs)
  const spokeGeo = new THREE.CylinderGeometry(0.02, 0.02, radius * 2, 10);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.82, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.rotation.x = (i * Math.PI) / 4;
    ringGroup.add(spoke);
  }
  return ringGroup;
}

function buildGenerationShip({ scene, camera }) {
  camera.position.set(2.55, 1.8, 5.45);
  const stars = addStarfield(scene, 650);

  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const key = new THREE.DirectionalLight(0xfffbeb, 2.5);
  key.position.set(5.5, 4.5, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);

  const ship = new THREE.Group();
  ship.rotation.z = 0.09;
  scene.add(ship);

  const hullTex = createHullPlatingTexture();
  const winTex = createHabitatWindowTexture();

  // Open 4-Rail Space-Frame Truss Spine
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.28 });
  const railOffsets = [[0.09, 0.09], [0.09, -0.09], [-0.09, 0.09], [-0.09, -0.09]];
  railOffsets.forEach(([ry, rz]) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 4.85, 8), railMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-0.08, ry, rz);
    ship.add(rail);
  });

  // Axial Bulkhead Collars & Docking Hub
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x27272e, metalness: 0.85, roughness: 0.28 });
  [-1.7, -0.82, 0, 0.82, 1.7].forEach((xPos) => {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 24), collarMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = xPos;
    ship.add(collar);
  });

  // Clustered Spherical Deuterium / He-3 Propellant Tanks with Gold MLI Bands
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.72, roughness: 0.32 });
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.92, roughness: 0.22 });
  [-1.28, -2.02].forEach((tx) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tank = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), tankMat);
      tank.position.set(tx, Math.cos(a) * 0.28, Math.sin(a) * 0.28);
      tank.castShadow = true;
      ship.add(tank);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.012, 6, 20), foilMat);
      band.position.copy(tank.position);
      ship.add(band);
    }
  });

  // Multi-Layer Spaced Whipple Debris Shield with Standoff Struts
  const shieldSpecs = [
    { x: 2.35, r1: 0.78, r2: 0.74, h: 0.09, color: 0x18181b, roughness: 0.55 },
    { x: 2.55, r1: 0.62, r2: 0.56, h: 0.09, color: 0x3f3f46, roughness: 0.42 },
    { x: 2.75, r1: 0.42, r2: 0.08, h: 0.24, color: 0xbfe3ff, roughness: 0.22 }
  ];
  shieldSpecs.forEach((layer) => {
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(layer.r2, layer.r1, layer.h, 36),
      new THREE.MeshStandardMaterial({ color: layer.color, metalness: 0.65, roughness: layer.roughness })
    );
    shield.rotation.z = -Math.PI / 2;
    shield.position.x = layer.x;
    shield.castShadow = true;
    ship.add(shield);
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), railMat);
    strut.rotation.z = Math.PI / 2;
    strut.position.set(2.52, Math.cos(a) * 0.44, Math.sin(a) * 0.44);
    ship.add(strut);
  }

  // Aft Carbon Thermal Radiator Wings
  const radMat = new THREE.MeshStandardMaterial({
    color: 0x27272e,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    metalness: 0.7,
    roughness: 0.4
  });
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((rotX) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.015), radMat);
    wing.position.set(-1.68, Math.cos(rotX) * 0.65, Math.sin(rotX) * 0.65);
    wing.rotation.x = rotX;
    ship.add(wing);
  });

  // Magnetic Confinement Nozzle Coils
  [-2.42, -2.56, -2.7].forEach((nx, idx) => {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.24 + idx * 0.07, 0.032, 12, 28),
      new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.88, roughness: 0.22 })
    );
    coil.rotation.y = Math.PI / 2;
    coil.position.x = nx;
    ship.add(coil);
  });

  // Volumetric GLSL Fusion Plume with Animated Mach Shock Diamonds
  const plumeUniforms = { uTime: { value: 0 } };
  const plumeGeo = new THREE.CylinderGeometry(0.14, 0.48, 1.55, 32, 1, true);
  plumeGeo.rotateZ(Math.PI / 2);
  const plume = new THREE.Mesh(
    plumeGeo,
    new THREE.ShaderMaterial({
      uniforms: plumeUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float axial = 1.0 - vUv.y;
          float shocks = 0.6 + 0.4 * pow(max(0.0, sin(vUv.y * 24.0 + uTime * 15.0)), 3.0);
          float fade = pow(max(0.0, axial), 1.6);
          vec3 col = mix(vec3(0.45, 0.85, 1.0), vec3(0.95, 0.98, 1.0), smoothstep(0.65, 1.0, axial));
          col = mix(vec3(0.45, 0.35, 0.95), col, smoothstep(0.05, 0.65, axial));
          gl_FragColor = vec4(col, fade * shocks * 0.72);
        }
      `
    })
  );
  plume.position.x = -3.45;
  ship.add(plume);

  // Dual Counter-Rotating Centrifuge Habitation Rings
  const ringA = buildCentrifugeRing(1.02, 0.14, hullTex, winTex);
  ringA.position.x = 0.82;
  ship.add(ringA);

  const ringB = buildCentrifugeRing(0.86, 0.12, hullTex, winTex);
  ringB.position.x = -0.82;
  ship.add(ringB);

  return (elapsed, delta) => {
    plumeUniforms.uTime.value = elapsed;
    ringA.rotation.x += delta * 0.65;
    ringB.rotation.x -= delta * 0.65;
    ship.rotation.y += delta * 0.1;
    stars.rotation.y += delta * 0.01;
  };
}

function buildDysonSwarm({ scene, camera }) {
  camera.position.set(0, 2.0, 5.85);
  const stars = addStarfield(scene, 720);

  // Animated GLSL Solar Photosphere & Convection Shader
  const starUniforms = { uTime: { value: 0 } };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3d(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      void main() {
        float gran = noise3d(vLocalPos * 7.5 + uTime * 0.14) * 0.6 + noise3d(vLocalPos * 16.0 - uTime * 0.22) * 0.4;
        float limb = pow(max(0.0, dot(vNormal, vViewDir)), 0.48);
        vec3 col = mix(vec3(0.58, 0.18, 0.03), vec3(0.96, 0.62, 0.16), smoothstep(0.24, 0.64, gran));
        col = mix(col, vec3(1.0, 0.96, 0.8), smoothstep(0.62, 0.88, gran));
        col *= mix(0.45, 1.22, limb);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.76, 48, 48), starMat));

  // Soft Fresnel Corona
  const corona = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 32, 32),
    new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = pow(max(0.0, 0.65 - dot(vNormal, vViewDir)), 2.8);
          gl_FragColor = vec4(0.94, 0.62, 0.2, rim * 0.72);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    })
  );
  scene.add(corona);

  // Magnetic Solar Prominence Loops
  const promGroup = new THREE.Group();
  const promMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  [
    { lat: 0.28, lon: 0.4, span: 0.26, h: 0.96 },
    { lat: -0.35, lon: 2.1, span: 0.3, h: 1.02 },
    { lat: 0.18, lon: 4.1, span: 0.24, h: 0.94 },
    { lat: -0.22, lon: 5.4, span: 0.28, h: 0.98 }
  ].forEach((p) => {
    const p1 = new THREE.Vector3().setFromSphericalCoords(0.74, Math.PI / 2 - p.lat, p.lon);
    const pm = new THREE.Vector3().setFromSphericalCoords(p.h, Math.PI / 2 - (p.lat + 0.08), p.lon + p.span * 0.5);
    const p2 = new THREE.Vector3().setFromSphericalCoords(0.74, Math.PI / 2 - p.lat, p.lon + p.span);
    const curve = new THREE.CatmullRomCurve3([p1, pm, p2]);
    promGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.012, 6, false), promMat));
  });
  scene.add(promGroup);

  scene.add(new THREE.PointLight(0xfffbeb, 3.0, 35));

  // 6 Inclined Keplerian Orbital Shells
  const guideMat = new THREE.MeshBasicMaterial({ color: 0x27272e, transparent: true, opacity: 0.48 });
  const inclinations = [
    [0.18, 0.08],
    [-0.58, 0.36],
    [0.82, -0.5],
    [1.28, 0.2],
    [-1.12, -0.34],
    [0.45, 1.08]
  ];
  inclinations.forEach(([rx, rz], idx) => {
    const guide = new THREE.Mesh(new THREE.TorusGeometry(1.45 + idx * 0.21, 0.006, 8, 96), guideMat);
    guide.rotation.set(rx, 0, rz);
    scene.add(guide);
  });

  // 320 Dual-Face Statite Collectors (Gold Concentrator Mirror facing Star + Dark Carbon Heatsink facing Space)
  const count = 320;
  const mirrorGeo = new THREE.CylinderGeometry(0.105, 0.085, 0.007, 6);
  mirrorGeo.rotateX(Math.PI / 2);
  mirrorGeo.translate(0, 0, 0.005);
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xe09f3e,
    emissiveIntensity: 0.14,
    metalness: 0.92,
    roughness: 0.16
  });

  const backingGeo = new THREE.BoxGeometry(0.175, 0.175, 0.008);
  backingGeo.translate(0, 0, -0.005);
  const backingMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.4,
    roughness: 0.85
  });

  const swarmMirrors = new THREE.InstancedMesh(mirrorGeo, mirrorMat, count);
  const swarmBackings = new THREE.InstancedMesh(backingGeo, backingMat, count);
  scene.add(swarmMirrors, swarmBackings);

  const orbiters = [];
  for (let i = 0; i < count; i++) {
    const shell = i % inclinations.length;
    const radius = 1.45 + shell * 0.21 + (Math.random() - 0.5) * 0.06;
    const [rx, rz] = inclinations[shell];
    orbiters.push({
      radius,
      angle: Math.random() * Math.PI * 2,
      speed: (0.46 / Math.pow(radius, 1.18)) * (shell % 2 === 0 ? 1 : -1),
      tiltEuler: new THREE.Euler(rx + (Math.random() - 0.5) * 0.14, 0, rz + (Math.random() - 0.5) * 0.14)
    });
  }

  const dummy = new THREE.Object3D();
  const posVec = new THREE.Vector3();

  return (elapsed, delta) => {
    starUniforms.uTime.value = elapsed;
    promGroup.rotation.y += delta * 0.06;
    for (let i = 0; i < count; i++) {
      const o = orbiters[i];
      o.angle += o.speed * delta;
      posVec.set(Math.cos(o.angle) * o.radius, Math.sin(o.angle) * o.radius, 0);
      posVec.applyEuler(o.tiltEuler);
      dummy.position.copy(posVec);
      dummy.lookAt(0, 0, 0);
      dummy.updateMatrix();
      swarmMirrors.setMatrixAt(i, dummy.matrix);
      swarmBackings.setMatrixAt(i, dummy.matrix);
    }
    swarmMirrors.instanceMatrix.needsUpdate = true;
    swarmBackings.instanceMatrix.needsUpdate = true;
    stars.rotation.y += delta * 0.012;
  };
}

const BUILDERS = {
  'mars-dome': buildMarsDome,
  'generation-ship': buildGenerationShip,
  'dyson-swarm': buildDysonSwarm
};

document.querySelectorAll('.model-viewport[data-model]').forEach((el) => {
  const builder = BUILDERS[el.dataset.model];
  if (builder) {
    mountModelViewport(el, builder);
  }
});
