import * as THREE from 'three';
import { mountModelViewport, addStarfield, createSoftParticleTexture } from '../assets/js/modelViewer.js';

function buildBlackHole({ scene, camera, controls }) {
  camera.position.set(0.0, 1.45, 7.2);
  controls.target.set(0, 0, 0);
  controls.update();

  const uniforms = {
    uTime: { value: 0 },
    uCamPos: { value: camera.position.clone() },
    uCamWorld: { value: camera.matrixWorld.clone() },
    uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) },
    uAspect: { value: camera.aspect }
  };

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadMat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vNdc;
      void main() {
        vNdc = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uCamPos;
      uniform mat4 uCamWorld;
      uniform float uTanHalfFov;
      uniform float uAspect;
      varying vec2 vNdc;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise2d(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2d(p);
          p = p * 2.07 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      vec3 sampleBackgroundStars(vec3 dir) {
        vec3 cell = floor(dir * 160.0);
        float n = hash31(cell);
        vec3 col = vec3(0.018, 0.018, 0.026);
        if (n > 0.992) {
          float bright = (n - 0.992) / 0.008;
          vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.82, 0.55), hash31(cell + 7.1));
          col += tint * pow(bright, 1.5) * 1.4;
        }
        return col;
      }

      void main() {
        vec3 viewDir = normalize(vec3(vNdc.x * uAspect * uTanHalfFov, vNdc.y * uTanHalfFov, -1.0));
        vec3 rayDir = normalize((uCamWorld * vec4(viewDir, 0.0)).xyz);
        vec3 pos = uCamPos;
        vec3 vel = rayDir;

        // Slight disk tilt in world space
        float tilt = 0.14;
        mat2 tiltMat = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt));

        vec3 accum = vec3(0.0);
        float transmittance = 1.0;
        bool swallowed = false;

        const float Rs = 0.62;
        const float rInner = 1.38;
        const float rOuter = 4.35;

        for (int i = 0; i < 110; i++) {
          float r = length(pos);
          if (r < Rs * 1.15) {
            swallowed = true;
            break;
          }
          if (r > 18.0 && dot(pos, vel) > 0.0) {
            break;
          }

          // Exact GR null-geodesic bending term: a = -1.5 * Rs * |L|^2 / r^5 * pos
          vec3 L = cross(pos, vel);
          float h2 = dot(L, L);
          float dt = clamp(0.055 * r, 0.035, 0.28);

          vec3 prevPos = pos;
          vec3 accel = -1.5 * Rs * h2 / pow(r, 5.0) * pos;
          vel = normalize(vel + accel * dt);
          pos += vel * dt;

          // Transform segment into tilted disk coordinates
          vec3 p0 = prevPos;
          vec3 p1 = pos;
          p0.yz = tiltMat * p0.yz;
          p1.yz = tiltMat * p1.yz;

          // Check equatorial plane crossing or thin disk slab traversal
          if ((p0.y * p1.y <= 0.0) || abs(p1.y) < 0.045) {
            float tHit = abs(p1.y - p0.y) > 1e-5 ? clamp(-p0.y / (p1.y - p0.y), 0.0, 1.0) : 0.5;
            vec3 hit = mix(p0, p1, tHit);
            float rd = length(hit.xz);

            if (rd > rInner && rd < rOuter) {
              float normR = (rd - rInner) / (rOuter - rInner);
              float angle = atan(hit.z, hit.x + 1e-5);
              float omega = 1.6 / pow(rd, 0.85);
              float spiral = angle + omega * uTime - 3.6 * log(rd);

              vec2 polarUv = vec2(rd * 2.8, spiral * 1.3);
              float turb = fbm(polarUv);
              float rings = 0.5 + 0.5 * sin(rd * 18.0 + turb * 3.5 - uTime * 1.2);
              float density = smoothstep(0.0, 0.1, normR) * (1.0 - smoothstep(0.35, 1.0, normR));
              density *= (0.45 + 0.85 * turb * rings);

              // Relativistic Doppler beaming (prograde Keplerian flow)
              vec3 tangVel = normalize(vec3(-hit.z, 0.0, hit.x + 1e-5));
              tangVel.yz = transpose(tiltMat) * tangVel.yz;
              float beta = clamp(0.48 / sqrt(rd), 0.08, 0.45);
              float cosTheta = dot(tangVel, -vel);
              float doppler = pow(clamp(1.0 + beta * cosTheta, 0.35, 1.85), 2.4);

              // Blackbody temperature gradient: inner incandescent -> brass -> outer ember
              vec3 cHot = vec3(1.0, 0.94, 0.78);
              vec3 cMid = vec3(0.92, 0.62, 0.22);
              vec3 cCool = vec3(0.58, 0.16, 0.04);
              vec3 diskCol = mix(cHot, cMid, smoothstep(0.0, 0.35, normR));
              diskCol = mix(diskCol, cCool, smoothstep(0.35, 1.0, normR));
              diskCol *= doppler * (1.0 + 0.4 * (1.0 - normR));

              float alpha = clamp(density * 0.52, 0.0, 0.88);
              accum += transmittance * diskCol * alpha;
              transmittance *= (1.0 - alpha);
              if (transmittance < 0.02) break;
            }
          }
        }

        if (!swallowed && transmittance > 0.01) {
          accum += transmittance * sampleBackgroundStars(vel);
        }

        // Subtle ACES-like tone compression
        accum = accum / (1.0 + accum * 0.35);
        gl_FragColor = vec4(accum, 1.0);
      }
    `
  });

  const quad = new THREE.Mesh(quadGeo, quadMat);
  quad.frustumCulled = false;
  scene.add(quad);

  return (elapsed) => {
    uniforms.uTime.value = elapsed;
    camera.updateMatrixWorld();
    uniforms.uCamPos.value.copy(camera.position);
    uniforms.uCamWorld.value.copy(camera.matrixWorld);
    uniforms.uAspect.value = camera.aspect;
  };
}

function buildNebula({ scene, camera }) {
  camera.position.set(0, 1.2, 5.6);
  const stars = addStarfield(scene, 800);
  const softTex = createSoftParticleTexture();

  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);

  // Ionized emission & warm ionization-front filaments
  const count = 3200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const cOIII = new THREE.Color(0x38bdf8);   // [O III] cyan cavity
  const cHa = new THREE.Color(0xe09f3e);     // warm brass/sulfur ridge
  const cDust = new THREE.Color(0xd97706);   // amber ionization edge
  const cCore = new THREE.Color(0xfef3c7);   // hot central cluster
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const pillar = i % 4;
    const u = Math.random();
    const angle = u * Math.PI * 2 + pillar * 1.57;
    const r = Math.pow(Math.random(), 0.7) * 2.55;
    const wave = Math.sin(r * 2.2 + pillar) * 0.55;

    const x = Math.cos(angle) * r + (Math.random() - 0.5) * 0.75;
    const y = wave + (Math.random() - 0.5) * 1.05;
    const z = Math.sin(angle) * r + (Math.random() - 0.5) * 0.75;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const dist = Math.hypot(x, y, z);
    if (dist < 0.7) {
      tmp.copy(cCore).lerp(cOIII, Math.random() * 0.5);
    } else if (pillar % 2 === 0) {
      tmp.copy(cHa).lerp(cDust, Math.random() * 0.6);
    } else {
      tmp.copy(cOIII).lerp(cHa, Math.random() * 0.35);
    }

    const fade = Math.max(0.18, 1.0 - dist / 3.4);
    colors[i * 3] = tmp.r * fade;
    colors[i * 3 + 1] = tmp.g * fade;
    colors[i * 3 + 2] = tmp.b * fade;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  cloudGroup.add(
    new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.44,
        map: softTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
  );

  // Dark obscuring Bok-globule dust knots
  const dustCount = 450;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.5 + Math.random() * 1.9;
    dustPos[i * 3] = Math.cos(a) * r + (Math.random() - 0.5) * 0.4;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 0.9;
    dustPos[i * 3 + 2] = Math.sin(a) * r + (Math.random() - 0.5) * 0.4;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  cloudGroup.add(
    new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0x050507,
        map: softTex,
        size: 0.55,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      })
    )
  );

  // Hot newborn OB star cluster inside the cavity
  const starGeo = new THREE.SphereGeometry(0.045, 16, 16);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(starGeo, starMat);
    s.position.set((Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.3);
    cloudGroup.add(s);
  }

  return (elapsed, delta) => {
    cloudGroup.rotation.y += delta * 0.1;
    cloudGroup.rotation.x = Math.sin(elapsed * 0.2) * 0.07;
    stars.rotation.y -= delta * 0.008;
  };
}

function buildPulsar({ scene, camera }) {
  camera.position.set(0, 1.85, 6.0);
  const stars = addStarfield(scene, 700);
  const softTex = createSoftParticleTexture();

  const spinGroup = new THREE.Group();
  spinGroup.rotation.z = 0.22;
  scene.add(spinGroup);

  const magneticGroup = new THREE.Group();
  magneticGroup.rotation.z = 0.48;
  spinGroup.add(magneticGroup);

  // Neutron star with hot magnetic polar caps shader
  const starMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormalLocal;
      void main() {
        vNormalLocal = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormalLocal;
      void main() {
        float pole = pow(abs(vNormalLocal.y), 4.0);
        vec3 crust = vec3(0.28, 0.52, 0.82);
        vec3 hotCap = vec3(0.95, 0.99, 1.0);
        gl_FragColor = vec4(mix(crust, hotCap, pole), 1.0);
      }
    `
  });
  magneticGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 48), starMat));

  // Crab-like Equatorial Synchrotron Torus
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.08, 16, 80),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  torus.rotation.x = Math.PI / 2;
  spinGroup.add(torus);

  // 3D TubeGeometry Dipolar Magnetic Field Lines
  const tubeMat = new THREE.MeshBasicMaterial({
    color: 0xe09f3e,
    transparent: true,
    opacity: 0.48
  });
  const numAzimuths = 8;
  for (let a = 0; a < numAzimuths; a++) {
    const phi = (a / numAzimuths) * Math.PI * 2;
    const pts = [];
    const rMax = 2.15;
    for (let i = 0; i <= 40; i++) {
      const theta = (i / 40) * Math.PI;
      const r = 0.36 + rMax * Math.pow(Math.sin(theta), 2);
      pts.push(
        new THREE.Vector3(
          r * Math.sin(theta) * Math.cos(phi),
          r * Math.cos(theta),
          r * Math.sin(theta) * Math.sin(phi)
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    magneticGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.014, 6, false), tubeMat));
  }

  // Relativistic Polar Radiation Cones
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x7dd3fc) } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fade = pow(vUv.y, 1.8);
        gl_FragColor = vec4(uColor, fade * 0.42);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coneGeo = new THREE.ConeGeometry(0.75, 3.8, 40, 1, true);
  const northBeam = new THREE.Mesh(coneGeo, coneMat);
  northBeam.position.y = 2.2;
  northBeam.rotation.x = Math.PI;
  magneticGroup.add(northBeam);

  const southBeam = new THREE.Mesh(coneGeo, coneMat);
  southBeam.position.y = -2.2;
  magneticGroup.add(southBeam);

  // Streaming Relativistic Plasma Knots along both jets
  const jetCount = 160;
  const jetPos = new Float32Array(jetCount * 3);
  const jetProgress = new Float32Array(jetCount);
  const jetDir = new Float32Array(jetCount);
  for (let i = 0; i < jetCount; i++) {
    jetProgress[i] = Math.random();
    jetDir[i] = i % 2 === 0 ? 1 : -1;
  }
  const jetGeo = new THREE.BufferGeometry();
  jetGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
  magneticGroup.add(
    new THREE.Points(
      jetGeo,
      new THREE.PointsMaterial({
        color: 0xe0f2fe,
        map: softTex,
        size: 0.16,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
  );

  return (_elapsed, delta) => {
    spinGroup.rotation.y += delta * 2.8;
    stars.rotation.y += delta * 0.012;

    const arr = jetGeo.attributes.position.array;
    for (let i = 0; i < jetCount; i++) {
      jetProgress[i] = (jetProgress[i] + delta * 1.15) % 1;
      const t = jetProgress[i];
      const dist = 0.42 + t * 3.3;
      const spread = t * 0.25;
      arr[i * 3] = Math.cos(i * 1.7 + t * 12) * spread;
      arr[i * 3 + 1] = jetDir[i] * dist;
      arr[i * 3 + 2] = Math.sin(i * 1.7 + t * 12) * spread;
    }
    jetGeo.attributes.position.needsUpdate = true;
  };
}

const BUILDERS = {
  'black-hole': buildBlackHole,
  nebula: buildNebula,
  pulsar: buildPulsar
};

document.querySelectorAll('.model-viewport[data-model]').forEach((el) => {
  const builder = BUILDERS[el.dataset.model];
  if (builder) {
    mountModelViewport(el, builder);
  }
});
