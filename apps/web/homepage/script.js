import * as THREE from 'three';
import './errorHandler.js';

// ================================
// MINI PLANET SPECIMEN RENDERERS
// ================================
const miniCanvases = document.querySelectorAll('.mini-canvas');
const loader = new THREE.TextureLoader();

const planetTextures = {
  mercury: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/mercurymap.jpg',
  venus: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/venusmap.jpg',
  earth: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/earthmap1k.jpg',
  mars: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/marsmap1k.jpg',
  jupiter: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/jupitermap.jpg',
  saturn: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/saturnmap.jpg',
  uranus: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/uranusmap.jpg',
  neptune: 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/neptunemap.jpg'
};

const planetPages = {
  mercury: '../system/mercury.html',
  venus: '../system/venus.html',
  earth: '../system/earth.html',
  mars: '../system/mars.html',
  jupiter: '../system/jupiter.html',
  saturn: '../system/saturn.html',
  uranus: '../system/uranus.html',
  neptune: '../system/neptune.html'
};

const ringTextureUrl = 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/saturnringcolor.jpg';

function createPlanetaryRing(innerRadius, outerRadius, mapTex, opacity) {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, 96);
  const pos = geo.attributes.position;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    geo.attributes.uv.setXY(i, (v3.length() - innerRadius) / (outerRadius - innerRadius), 0.5);
  }
  const mat = new THREE.MeshStandardMaterial({
    map: mapTex || null,
    color: mapTex ? 0xffffff : 0xb9dce8,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    roughness: 0.85
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

miniCanvases.forEach((canvas) => {
  const planet = canvas.dataset.planet || 'earth';
  const isSaturn = planet === 'saturn';
  const isUranus = planet === 'uranus';
  const width = canvas.clientWidth || 132;
  const height = canvas.clientHeight || 132;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  camera.position.z = isSaturn ? 3.9 : (isUranus ? 3.45 : 2.8);

  const ambient = new THREE.AmbientLight(0xffffff, 0.8);
  const point = new THREE.PointLight(0xffffff, 1.5);
  point.position.set(5, 3, 5);
  scene.add(ambient, point);

  const radius = isSaturn ? 0.78 : (isUranus ? 0.82 : 1);
  const planetGroup = new THREE.Group();
  planetGroup.rotation.x = isSaturn ? 0.36 : (isUranus ? 0.25 : 0.3);
  if (isSaturn) planetGroup.rotation.z = THREE.MathUtils.degToRad(26.7);
  if (isUranus) planetGroup.rotation.z = THREE.MathUtils.degToRad(97.8);
  scene.add(planetGroup);

  const geometry = new THREE.SphereGeometry(radius, 64, 64);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: loader.load(planetTextures[planet], () => {
      renderer.render(scene, camera);
    })
  });

  const sphere = new THREE.Mesh(geometry, material);
  planetGroup.add(sphere);

  let ringMesh = null;
  if (isSaturn) {
    const ringTex = loader.load(ringTextureUrl, () => renderer.render(scene, camera));
    ringMesh = createPlanetaryRing(radius * 1.3, radius * 2.0, ringTex, 0.92);
    planetGroup.add(ringMesh);
  } else if (isUranus) {
    ringMesh = createPlanetaryRing(radius * 1.34, radius * 1.66, null, 0.48);
    planetGroup.add(ringMesh);
  }

  let isVisible = true;
  let rafId = null;

  function animate() {
    if (!isVisible) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(animate);
    sphere.rotation.y += 0.002;
    if (ringMesh) ringMesh.rotation.z += 0.0012;
    renderer.render(scene, camera);
  }

  new IntersectionObserver(
    (entries) => {
      isVisible = entries[0].isIntersecting;
      if (isVisible && rafId === null) animate();
    },
    { threshold: 0.01 }
  ).observe(canvas);

  animate();

  let resizeRaf = null;
  new ResizeObserver(() => {
    if (resizeRaf !== null) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    });
  }).observe(canvas);

  const slide = canvas.closest('.slide') || canvas;
  const orreryLink = slide.querySelector('.slide-orrery-link');
  if (orreryLink) {
    orreryLink.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }
  slide.addEventListener('click', (e) => {
    if (e.target.closest('.slide-orrery-link')) return;
    if (planetPages[planet]) window.location.href = planetPages[planet];
  });
});

window.addEventListener('message', (event) => {
  if (event.origin && event.origin !== 'null' && event.origin !== window.location.origin) return;
  const data = event.data;
  if (!data || data.type !== 'cosmos:planetClicked') return;
  const key = typeof data.planet === 'string' ? data.planet.toLowerCase() : '';
  document.querySelectorAll('.slider .slide').forEach((card) => {
    card.classList.toggle('slide-active', key !== '' && card.dataset.planet === key);
  });
});
