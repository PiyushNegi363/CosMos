import * as THREE from 'three';

const NOISE_GLSL = `
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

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

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3d(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  // Cellular Worley edge distance (F2 - F1) for crisp solar convection granules
  float granuleCells(vec3 p) {
    vec3 n = floor(p);
    vec3 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 g = vec3(float(x), float(y), float(z));
          vec3 o = hash33(n + g);
          vec3 r = g + o - f;
          float d = dot(r, r);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
    }
    return sqrt(max(0.0, d2)) - sqrt(max(0.0, d1));
  }
`;

/**
 * Builds a NASA SDO-inspired animated solar photosphere (cellular convection granulation,
 * sunspot umbra/penumbra groups, magnetic faculae, physical limb darkening), H-alpha
 * chromosphere spicules, streaming K-corona halo, and eruptive moving prominence loops.
 */
export function createRealisticSun(radius, { flareScale = 1.0, sunName = 'Sun' } = {}) {
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 } };

  // 1. Solar Photosphere: cellular granulation + active magnetic belts + physical limb darkening
  const photosphereMat = new THREE.ShaderMaterial({
    uniforms,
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
      ${NOISE_GLSL}

      void main() {
        // Differential rotation shear: solar equator rotates faster than poles
        float lat2 = vLocalPos.y * vLocalPos.y;
        float diffRot = (1.0 - 0.24 * lat2) * uTime * 0.032;
        float cs = cos(diffRot);
        float sn = sin(diffRot);
        vec3 pRot = vec3(
          vLocalPos.x * cs - vLocalPos.z * sn,
          vLocalPos.y,
          vLocalPos.x * sn + vLocalPos.z * cs
        );

        float boil = uTime * 0.14;
        vec3 warp = vec3(
          fbm(pRot * 4.2 + vec3(boil * 0.4, 0.0, -boil * 0.3)),
          fbm(pRot * 4.2 + vec3(0.0, boil * 0.35, 3.7)),
          fbm(pRot * 4.2 + vec3(-boil * 0.3, 5.2, 0.0))
        );
        vec3 q = pRot + (warp - 0.5) * 0.11;

        // Two-tier Worley granulation: bright polygonal rising plasma separated by dark intergranular lanes
        float superGran = granuleCells(q * 11.5 + vec3(0.0, boil * 0.2, 0.0));
        float fineGran = granuleCells(q * 26.0 - vec3(boil * 0.25, 0.0, boil * 0.18));
        float laneMask = smoothstep(0.04, 0.38, superGran) * 0.45 + smoothstep(0.04, 0.42, fineGran) * 0.55;
        float finePores = noise3d(q * 48.0 + boil * 0.5);
        float plasmaCell = clamp(laneMask * 0.82 + finePores * 0.18, 0.0, 1.0);

        // Magnetic sunspot belts (~12 deg to ~35 deg solar latitude)
        float absLat = abs(pRot.y);
        float activeBelt = exp(-pow((absLat - 0.36) * 4.4, 2.0));
        float magField = fbm(pRot * 4.6 + warp * 0.75 + vec3(0.0, 0.0, boil * 0.08));
        float spotSignal = magField * (0.68 + 0.44 * activeBelt);

        float umbra = smoothstep(0.73, 0.81, spotSignal);
        float penumbraBase = smoothstep(0.62, 0.74, spotSignal) * (1.0 - umbra);
        float striations = 0.65 + 0.35 * noise3d(pRot * 58.0 + warp * 4.0);
        float penumbra = penumbraBase * striations;
        float plage = smoothstep(0.51, 0.63, spotSignal) * (1.0 - smoothstep(0.63, 0.72, spotSignal));

        // Physical limb darkening: I(mu) = 0.30 + 0.93*mu - 0.23*mu^2
        float mu = clamp(dot(vNormal, vViewDir), 0.0, 1.0);
        float limbDark = 0.30 + 0.93 * mu - 0.23 * mu * mu;
        float limbFactor = clamp((1.0 - mu), 0.0, 1.0);

        // Blackbody plasma gradient (~4100 K dark lanes -> 5800 K photosphere -> hot bright plage)
        vec3 intergranular = vec3(0.46, 0.11, 0.015);
        vec3 photosphere = vec3(0.96, 0.50, 0.09);
        vec3 hotGranule = vec3(1.0, 0.86, 0.48);
        vec3 brightCore = vec3(1.0, 0.98, 0.88);

        vec3 col = mix(intergranular, photosphere, smoothstep(0.16, 0.48, plasmaCell));
        col = mix(col, hotGranule, smoothstep(0.46, 0.76, plasmaCell));
        col = mix(col, brightCore, smoothstep(0.76, 0.96, plasmaCell));

        // Faculae glow brighter near the solar limb (optical depth effect)
        col = mix(col, brightCore * 1.15, plage * (0.35 + 0.65 * pow(limbFactor, 0.75)));
        col = mix(col, vec3(0.28, 0.075, 0.018), penumbra * 0.78);
        col = mix(col, vec3(0.055, 0.012, 0.004), umbra * 0.92);

        // Redden slightly near the limb for realistic solar disk gradient
        vec3 limbTint = mix(vec3(0.84, 0.24, 0.04), vec3(1.0, 1.0, 1.0), pow(mu, 0.42));
        col *= limbTint * limbDark * 1.16;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 72), photosphereMat);
  sphere.name = sunName;
  group.add(sphere);

  // 2. Animated H-Alpha Chromosphere Spicules (non-pickable)
  const chromoMat = new THREE.ShaderMaterial({
    uniforms,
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
      ${NOISE_GLSL}
      void main() {
        float rim = pow(max(0.0, 0.70 - dot(vNormal, vViewDir)), 4.2);
        float spicule = 0.65 + 0.45 * noise3d(vLocalPos * 36.0 - vLocalPos * (uTime * 0.9));
        gl_FragColor = vec4(vec3(1.0, 0.34, 0.06), rim * spicule * 0.95);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false
  });
  const chromoMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.055, 44, 44), chromoMat);
  chromoMesh.raycast = () => {};
  group.add(chromoMesh);

  // 3. Outward-Streaming Outer K-Corona Streamer Halo (non-pickable)
  const coronaMat = new THREE.ShaderMaterial({
    uniforms,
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
      ${NOISE_GLSL}
      void main() {
        float rim = pow(max(0.0, 0.62 - dot(vNormal, vViewDir)), 3.2);
        // Streamers flow radially outward along vLocalPos
        float ray = 0.50 + 0.50 * fbm(vLocalPos * 6.0 - vLocalPos * (uTime * 0.28));
        vec3 col = mix(vec3(0.96, 0.38, 0.07), vec3(1.0, 0.80, 0.38), ray);
        gl_FragColor = vec4(col, rim * ray * 0.64);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false
  });
  const coronaMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.44, 36, 36), coronaMat);
  coronaMesh.raycast = () => {};
  group.add(coronaMesh);

  // 4. Moving Volumetric GLSL Magnetic Solar Flare / Prominence Loops
  const flaresGroup = new THREE.Group();
  const flareSpecs = [
    { lat: 0.28, lon: 0.42, span: 0.25, shear: 0.09, height: 1.26, thick: 0.023, speed: 1.6, lift: 0.07, phase: 0.0 },
    { lat: 0.25, lon: 0.47, span: 0.17, shear: -0.06, height: 1.18, thick: 0.016, speed: 2.2, lift: 0.05, phase: 1.2 },
    { lat: -0.34, lon: 2.15, span: 0.29, shear: -0.10, height: 1.34, thick: 0.025, speed: 1.4, lift: 0.09, phase: 2.4 },
    { lat: -0.30, lon: 2.22, span: 0.19, shear: 0.06, height: 1.21, thick: 0.015, speed: 2.4, lift: 0.06, phase: 3.1 },
    { lat: 0.19, lon: 4.08, span: 0.23, shear: 0.07, height: 1.23, thick: 0.020, speed: 1.8, lift: 0.07, phase: 4.0 },
    { lat: -0.24, lon: 5.42, span: 0.26, shear: -0.08, height: 1.29, thick: 0.022, speed: 1.7, lift: 0.08, phase: 5.3 },
    { lat: 0.40, lon: 1.35, span: 0.19, shear: 0.06, height: 1.19, thick: 0.016, speed: 2.1, lift: 0.05, phase: 0.7 },
    { lat: -0.16, lon: 3.35, span: 0.22, shear: -0.05, height: 1.24, thick: 0.019, speed: 1.9, lift: 0.06, phase: 2.8 },
    { lat: 0.14, lon: 5.85, span: 0.20, shear: 0.07, height: 1.22, thick: 0.017, speed: 2.3, lift: 0.065, phase: 1.9 },
    { lat: -0.38, lon: 0.95, span: 0.21, shear: -0.07, height: 1.25, thick: 0.018, speed: 1.5, lift: 0.075, phase: 4.7 }
  ];

  flareSpecs.forEach((f) => {
    const theta1 = Math.PI / 2 - f.lat;
    const thetaMid1 = Math.PI / 2 - (f.lat + f.shear * 0.65);
    const thetaMid2 = Math.PI / 2 - (f.lat + f.shear);
    const theta2 = Math.PI / 2 - (f.lat + 0.02);

    const p1 = new THREE.Vector3().setFromSphericalCoords(radius * 0.96, theta1, f.lon);
    const p2 = new THREE.Vector3().setFromSphericalCoords(radius * (1.0 + (f.height - 1.0) * 0.85), thetaMid1, f.lon + f.span * 0.34);
    const p3 = new THREE.Vector3().setFromSphericalCoords(radius * f.height, thetaMid2, f.lon + f.span * 0.68);
    const p4 = new THREE.Vector3().setFromSphericalCoords(radius * 0.96, theta2, f.lon + f.span);

    const curve = new THREE.CatmullRomCurve3([p1, p2, p3, p4]);
    const tubeGeo = new THREE.TubeGeometry(curve, 44, radius * f.thick * flareScale, 10, false);

    const flareMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uSpeed: { value: f.speed },
        uLift: { value: radius * f.lift * flareScale },
        uPhase: { value: f.phase }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSpeed;
        uniform float uLift;
        uniform float uPhase;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;

        void main() {
          vUv = uv;
          float archEnv = sin(uv.x * 3.14159265);
          vec3 radial = normalize(position);
          vec3 swayAxis = normalize(cross(radial, vec3(0.0, 1.0, 0.25)) + vec3(0.001));

          // Eruptive breathing along the magnetic arch (pinned at footpoints) + Alfven sway
          float surgeWave = 0.5 + 0.5 * sin(uTime * (uSpeed * 0.72) + uPhase);
          float pulse = sin(uv.x * 6.2831853 - uTime * (uSpeed * 1.1) + uPhase);
          vec3 displaced = position
            + radial * (uLift * archEnv * (0.25 + 0.95 * surgeWave))
            + swayAxis * (uLift * 0.42 * archEnv * pulse);

          vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSpeed;
        uniform float uPhase;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;

        void main() {
          float fresnelEdge = pow(abs(dot(vNormal, vViewDir)), 1.55);
          float archFade = sin(vUv.x * 3.14159265);

          // Multi-strand magnetic flux ropes
          float strand = 0.52 + 0.48 * sin(vUv.y * 18.8495 + vUv.x * 11.0 - uTime * 1.8 + uPhase);

          // Visible plasma packets streaming from one magnetic footpoint over the apex to the other
          float flowWave1 = pow(0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * (uSpeed * 2.4) + uPhase), 3.0);
          float flowWave2 = pow(0.5 + 0.5 * cos(vUv.x * 24.0 + uTime * (uSpeed * 1.7) - uPhase), 4.0);
          float flareBurst = 0.65 + 0.45 * pow(0.5 + 0.5 * sin(uTime * (uSpeed * 0.6) + uPhase), 2.0);

          float plasmaEnergy = clamp(0.28 + flowWave1 * 0.82 + flowWave2 * 0.45, 0.0, 1.35);
          float footHeat = 1.0 - archFade;

          vec3 crimsonPlasma = vec3(0.96, 0.28, 0.04);
          vec3 amberPlasma = vec3(1.0, 0.66, 0.16);
          vec3 flareWhite = vec3(1.0, 0.94, 0.72);

          vec3 col = mix(crimsonPlasma, amberPlasma, clamp(plasmaEnergy * 0.75 + footHeat * 0.45, 0.0, 1.0));
          col = mix(col, flareWhite, clamp((flowWave1 * 0.6 + footHeat * 0.55) * flareBurst, 0.0, 1.0));

          float alpha = fresnelEdge * pow(archFade, 0.42) * strand * plasmaEnergy * flareBurst * 0.88;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    const flareMesh = new THREE.Mesh(tubeGeo, flareMat);
    flareMesh.raycast = () => {};
    flaresGroup.add(flareMesh);
  });

  group.add(flaresGroup);

  // 5. Eruptive Solar Plasma Sparks / CME Plumes rising outward from active latitudes
  const cmeCount = 72;
  const cmePos = new Float32Array(cmeCount * 3);
  const cmeSeed = new Float32Array(cmeCount);
  const cmeSpeeds = new Float32Array(cmeCount);
  for (let i = 0; i < cmeCount; i++) {
    const lat = (Math.random() - 0.5) * 0.95;
    const lon = Math.random() * Math.PI * 2;
    const theta = Math.PI / 2 - lat;
    const dir = new THREE.Vector3().setFromSphericalCoords(1, theta, lon);
    cmePos[i * 3] = dir.x;
    cmePos[i * 3 + 1] = dir.y;
    cmePos[i * 3 + 2] = dir.z;
    cmeSeed[i] = Math.random();
    cmeSpeeds[i] = 0.22 + Math.random() * 0.35;
  }

  const cmeGeo = new THREE.BufferGeometry();
  cmeGeo.setAttribute('position', new THREE.BufferAttribute(cmePos, 3));
  cmeGeo.setAttribute('aSeed', new THREE.BufferAttribute(cmeSeed, 1));
  cmeGeo.setAttribute('aSpeed', new THREE.BufferAttribute(cmeSpeeds, 1));

  const cmeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uRadius: { value: radius },
      uFlareScale: { value: flareScale }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uRadius;
      uniform float uFlareScale;
      attribute float aSeed;
      attribute float aSpeed;
      varying float vLife;

      void main() {
        float life = fract(aSeed + uTime * aSpeed);
        vLife = life;
        vec3 dir = normalize(position);
        // Subtle magnetic spiral deflection as plasma climbs into the corona
        vec3 tangent = normalize(cross(dir, vec3(0.0, 1.0, 0.1)) + vec3(0.001));
        vec3 worldPos = dir * (uRadius * (1.01 + life * 0.42 * uFlareScale))
                      + tangent * (sin(life * 5.0 + aSeed * 12.0) * uRadius * 0.055 * uFlareScale);
        vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp((1.0 - life * 0.4) * (160.0 / max(1.0, -mv.z)) * uFlareScale, 2.0, 10.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vLife;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float glow = pow(1.0 - d, 2.0);
        float fade = sin(vLife * 3.14159265);
        vec3 col = mix(vec3(1.0, 0.85, 0.45), vec3(0.98, 0.36, 0.06), vLife);
        gl_FragColor = vec4(col, glow * fade * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const cmePoints = new THREE.Points(cmeGeo, cmeMat);
  cmePoints.raycast = () => {};
  group.add(cmePoints);

  return {
    group,
    sphere,
    update(elapsed) {
      uniforms.uTime.value = elapsed;
    }
  };
}
