import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function createSpaceEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050508);

  const keyCard = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffedd5 })
  );
  keyCard.position.set(10, 8, 9);
  envScene.add(keyCard);

  const warmAccent = new THREE.Mesh(
    new THREE.SphereGeometry(2.0, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xe09f3e })
  );
  warmAccent.position.set(-9, -4, 6);
  envScene.add(warmAccent);

  const coolFill = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
  );
  coolFill.position.set(-6, 7, -10);
  envScene.add(coolFill);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Mounts an interactive Three.js viewport with scroll-safe OrbitControls,
 * responsive ResizeObserver, and offscreen IntersectionObserver pausing.
 */
export function mountModelViewport(container, buildScene) {
  if (!container) return;

  const width = Math.max(container.clientWidth, 300);
  const height = Math.max(container.clientHeight, 260);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 500);
  camera.position.set(0, 2.2, 6.2);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x050507, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  scene.environment = createSpaceEnvironment(renderer);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  if (!container.parentElement?.querySelector('.aperture-tag-bl')) {
    const label = document.createElement('div');
    label.className = 'hero-viewport-label';
    label.textContent = 'Interactive 3D // Drag to Orbit';
    container.appendChild(label);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.75;

  const onFrame = buildScene({ scene, camera, renderer, controls });

  let resizeRaf = null;
  let lastW = width;
  let lastH = height;
  const resizeObserver = new ResizeObserver(() => {
    if (resizeRaf !== null) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0 && (w !== lastW || h !== lastH)) {
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
  });
  resizeObserver.observe(container);

  let isVisible = true;
  let rafId = null;
  let elapsed = 0;
  let lastTime = performance.now();

  function tick(now) {
    if (!isVisible) {
      rafId = null;
      return;
    }
    const delta = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += delta;

    if (typeof onFrame === 'function') {
      onFrame(elapsed, delta);
    }
    controls.update();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        isVisible = entry.isIntersecting;
        if (isVisible && rafId === null) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      });
    },
    { threshold: 0.05 }
  );
  intersectionObserver.observe(container);

  renderer.render(scene, camera);
  rafId = requestAnimationFrame(tick);
}

/**
 * Adds a restrained deep-space starfield around the subject.
 */
export function addStarfield(scene, count = 700, radiusMin = 24, radiusMax = 75) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = radiusMin + Math.random() * (radiusMax - radiusMin);

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    const warmth = Math.random();
    if (warmth > 0.8) {
      color.setHex(0xe09f3e);
    } else if (warmth > 0.5) {
      color.setHex(0xd4d4d8);
    } else {
      color.setHex(0x93c5fd);
    }
    const dim = 0.4 + Math.random() * 0.6;
    colors[i * 3] = color.r * dim;
    colors[i * 3 + 1] = color.g * dim;
    colors[i * 3 + 2] = color.b * dim;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.16,
    vertexColors: true,
    transparent: true,
    opacity: 0.75,
    sizeAttenuation: true
  });
  const stars = new THREE.Points(geo, mat);
  scene.add(stars);
  return stars;
}

/**
 * Generates a soft radial particle texture on an offscreen canvas.
 */
export function createSoftParticleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
