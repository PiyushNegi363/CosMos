import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRealisticSun } from '../assets/js/solarStar.js';
import '../homepage/errorHandler.js';

const EARTH_BASE_OMEGA = 0.06; // radians per second at 1x speed (~105s per Earth year)
const SPEED_STEPS = [1, 5, 20];

class SolarSystem {
    constructor() {
        this.labelsVisible = true;
        this.isRotating = true;
        this.realisticLighting = true;
        this.speedIdx = 0;
        this.timeScale = SPEED_STEPS[0];
        this.animationId = null;
        this.clock = new THREE.Clock();

        this.isEmbedded =
            window.self !== window.top ||
            new URLSearchParams(window.location.search).get('embed') === 'true';
        if (this.isEmbedded) {
            document.documentElement.classList.add('embedded');
            document.body.classList.add('embedded');
        }

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.2, 10000);
        this.camera.position.set(0, 125, 350);
        this.camera.lookAt(0, 0, 0);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;
        document.getElementById('container').appendChild(this.renderer.domElement);

        this.textureLoader = new THREE.TextureLoader();
        this.textureLoader.setCrossOrigin('Anonymous');

        this.mrdoobBase = 'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/';
        this.threexBase = 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/';
        this.textures = {};

        this.planetsData = this.getPlanetsData();
        this.planets = [];
        this.moons = [];
        this.belts = [];
        this.sunController = null;
        this.followPlanet = null;
        this.keysPressed = new Set();
        this._prevFollowPos = new THREE.Vector3();

        this.init().then(() => {
            const loadingEl = document.getElementById('loading');
            if (loadingEl) loadingEl.style.display = 'none';
            if (!this.isEmbedded) {
                this.applyFocusFromUrl();
                window.addEventListener('hashchange', () => this.applyFocusFromUrl());
            }
            this.clock.start();
            this.animate();
        });

        this.setupControls();
        this.setupUI();
        window.addEventListener('message', (event) => {
            if (event.origin && event.origin !== 'null' && event.origin !== window.location.origin) return;
            if (event.data?.type === 'cosmos:focusPlanet' && typeof event.data.planet === 'string') {
                this.focusPlanet(event.data.planet);
            }
        });
        window.addEventListener('resize', () => this.onWindowResize());
    }

    async init() {
        await this.loadTextures();
        this.createStarfield();
        this.setupLighting();

        this.planetsData.forEach((planetData) => {
            if (planetData.name === 'Sun') {
                this.createSun(planetData);
            } else {
                this.createPlanet(planetData);
            }
        });

        this.createBelt({
            name: 'MainAsteroidBelt',
            count: 1400,
            innerRadius: 92,
            outerRadius: 112,
            verticalSpread: 6.5,
            baseSize: 0.34,
            color: 0x78716c,
            roughness: 0.9,
            speedFactor: 0.024,
            kirkwoodGaps: [98.5, 105.2]
        });

        this.createBelt({
            name: 'KuiperBelt',
            count: 1000,
            innerRadius: 282,
            outerRadius: 325,
            verticalSpread: 16,
            baseSize: 0.38,
            color: 0x94a3b8,
            roughness: 0.82,
            speedFactor: 0.004,
            kirkwoodGaps: []
        });
    }

    async loadTextures() {
        const loadTex = (name, url) => new Promise((resolve) => {
            this.textureLoader.load(
                url,
                (tex) => {
                    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
                    this.textures[name] = tex;
                    resolve();
                },
                undefined,
                () => resolve()
            );
        });

        await Promise.all([
            loadTex('mercury', this.threexBase + 'mercurymap.jpg'),
            loadTex('venusColor', this.threexBase + 'venusmap.jpg'),
            loadTex('earthColor', this.threexBase + 'earthmap1k.jpg'),
            loadTex('earthNormal', this.mrdoobBase + 'earth_normal_2048.jpg'),
            loadTex('earthSpecular', this.mrdoobBase + 'earth_specular_2048.jpg'),
            loadTex('earthClouds', this.mrdoobBase + 'earth_clouds_1024.png'),
            loadTex('marsColor', this.threexBase + 'marsmap1k.jpg'),
            loadTex('marsNormal', this.mrdoobBase + 'mars_1k_normal.jpg'),
            loadTex('jupiter', this.threexBase + 'jupitermap.jpg'),
            loadTex('saturn', this.threexBase + 'saturnmap.jpg'),
            loadTex('saturnRing', this.threexBase + 'saturnringcolor.jpg'),
            loadTex('uranus', this.threexBase + 'uranusmap.jpg'),
            loadTex('neptune', this.threexBase + 'neptunemap.jpg'),
            loadTex('moon', this.mrdoobBase + 'moon_1024.jpg')
        ]);

        if (!this.textures['mercury']) this.textures['mercury'] = this.createProceduralTexture('#8c8c8c', false);
        if (!this.textures['saturn']) this.textures['saturn'] = this.createProceduralTexture('#e3d8b0', true);
        if (!this.textures['uranus']) this.textures['uranus'] = this.createProceduralTexture('#a6d1e6', true);
        if (!this.textures['neptune']) this.textures['neptune'] = this.createProceduralTexture('#3d5aa8', true);
        if (!this.textures['saturnRing']) this.textures['saturnRing'] = this.createRingTexture('#e3d8b0');
        this.textures['pluto'] = this.createPlutoTexture();
    }

    createProceduralTexture(baseColor, banding = false) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, 512, 256);

        if (banding) {
            for (let i = 0; i < 24; i++) {
                ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
                ctx.fillRect(0, Math.random() * 256, 512, 4 + Math.random() * 24);
            }
        } else {
            for (let i = 0; i < 900; i++) {
                ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
                ctx.beginPath();
                ctx.arc(Math.random() * 512, Math.random() * 256, Math.random() * 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    createPlutoTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#c8b49b';
        ctx.fillRect(0, 0, 512, 256);

        // Equatorial dark tholin maculae (Cthulhu Regio)
        ctx.fillStyle = 'rgba(72, 42, 34, 0.72)';
        ctx.fillRect(0, 128, 300, 46);

        // Nitrogen-ice Tombaugh Regio heart basin
        ctx.fillStyle = '#ebe1d2';
        ctx.beginPath();
        ctx.ellipse(340, 120, 62, 44, -0.2, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < 400; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,35,28,0.12)';
            ctx.beginPath();
            ctx.arc(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 8, 0, Math.PI * 2);
            ctx.fill();
        }
        return new THREE.CanvasTexture(canvas);
    }

    createRingTexture(color) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 1;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 256, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.12, color);
        grad.addColorStop(0.45, color);
        grad.addColorStop(0.56, 'rgba(0,0,0,0.08)');
        grad.addColorStop(0.62, color);
        grad.addColorStop(0.92, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 1);
        return new THREE.CanvasTexture(canvas);
    }

    getPlanetsData() {
        return [
            {
                name: 'Sun', radius: 16.0, distance: 0, periodDays: 0, rotationSpeed: 0.002,
                color: 0xffaa33, obliquity: 7.25, inclination: 0, eccentricity: 0
            },
            {
                name: 'Mercury', labelText: 'Mercury', classification: 'Terrestrial Planet',
                radius: 1.75, oblateness: 1.0, distance: 30, periodDays: 87.97, rotationSpeed: 0.0012,
                obliquity: 0.034, inclination: 7.005, ascNode: 48.331, argPeri: 29.124, eccentricity: 0.2056,
                color: 0x8c8c8c, textureKey: 'mercury', au: '0.39 AU',
                realDistance: '57.9M km', orbitalDays: '88 Days', diameter: '4,879 km', temp: '167°C', moons: 0
            },
            {
                name: 'Venus', labelText: 'Venus', classification: 'Terrestrial Planet',
                radius: 2.95, oblateness: 1.0, distance: 44, periodDays: 224.70, rotationSpeed: -0.0006,
                obliquity: 177.36, inclination: 3.395, ascNode: 76.680, argPeri: 54.884, eccentricity: 0.0067,
                color: 0xffcc99, textureKey: 'venusColor', atmosColor: 0xfde68a, atmosPower: 3.0, atmosAlpha: 0.42,
                au: '0.72 AU', realDistance: '108.2M km', orbitalDays: '225 Days', diameter: '12,104 km', temp: '464°C', moons: 0
            },
            {
                name: 'Earth', labelText: 'Earth', classification: 'Terrestrial Planet',
                radius: 3.15, oblateness: 0.9966, distance: 60, periodDays: 365.25, rotationSpeed: 0.012,
                obliquity: 23.44, inclination: 0.000, ascNode: 0.0, argPeri: 102.937, eccentricity: 0.0167,
                color: 0x2233ff, textureKey: 'earthColor', atmosColor: 0x60a5fa, atmosPower: 3.4, atmosAlpha: 0.52,
                au: '1.00 AU', realDistance: '149.6M km', orbitalDays: '365.25 Days', diameter: '12,756 km', temp: '15°C', moons: 1
            },
            {
                name: 'Mars', labelText: 'Mars', classification: 'Terrestrial Planet',
                radius: 2.15, oblateness: 0.994, distance: 78, periodDays: 686.98, rotationSpeed: 0.0115,
                obliquity: 25.19, inclination: 1.850, ascNode: 49.558, argPeri: 286.502, eccentricity: 0.0934,
                color: 0xff4400, textureKey: 'marsColor', atmosColor: 0xfb923c, atmosPower: 3.6, atmosAlpha: 0.25,
                au: '1.52 AU', realDistance: '227.9M km', orbitalDays: '687 Days', diameter: '6,792 km', temp: '-65°C', moons: 2
            },
            {
                name: 'Jupiter', labelText: 'Jupiter', classification: 'Gas Giant',
                radius: 9.80, oblateness: 0.935, distance: 132, periodDays: 4332.59, rotationSpeed: 0.028,
                obliquity: 3.13, inclination: 1.303, ascNode: 100.464, argPeri: 273.867, eccentricity: 0.0489,
                color: 0xd8ca9d, textureKey: 'jupiter', atmosColor: 0xfed7aa, atmosPower: 4.2, atmosAlpha: 0.22,
                au: '5.20 AU', realDistance: '778.6M km', orbitalDays: '4,333 Days', diameter: '142,984 km', temp: '-110°C', moons: 115
            },
            {
                name: 'Saturn', labelText: 'Saturn', classification: 'Gas Giant',
                radius: 8.20, oblateness: 0.902, distance: 178, periodDays: 10759.22, rotationSpeed: 0.025,
                obliquity: 26.73, inclination: 2.485, ascNode: 113.665, argPeri: 339.392, eccentricity: 0.0565,
                color: 0xe3d8b0, textureKey: 'saturn', hasRings: true, atmosColor: 0xfef3c7, atmosPower: 4.0, atmosAlpha: 0.2,
                au: '9.58 AU', realDistance: '1,433.5M km', orbitalDays: '10,759 Days', diameter: '120,536 km', temp: '-140°C', moons: 293
            },
            {
                name: 'Uranus', labelText: 'Uranus', classification: 'Ice Giant',
                radius: 5.20, oblateness: 0.977, distance: 224, periodDays: 30688.5, rotationSpeed: -0.016,
                obliquity: 97.77, inclination: 0.773, ascNode: 74.006, argPeri: 96.998, eccentricity: 0.0472,
                color: 0xa6d1e6, textureKey: 'uranus', hasFaintRings: true, atmosColor: 0x7dd3fc, atmosPower: 3.4, atmosAlpha: 0.3,
                au: '19.22 AU', realDistance: '2,872.5M km', orbitalDays: '30,687 Days', diameter: '51,118 km', temp: '-195°C', moons: 29
            },
            {
                name: 'Neptune', labelText: 'Neptune', classification: 'Ice Giant',
                radius: 4.95, oblateness: 0.983, distance: 264, periodDays: 60195, rotationSpeed: 0.017,
                obliquity: 28.32, inclination: 1.770, ascNode: 131.784, argPeri: 273.187, eccentricity: 0.0086,
                color: 0x3d5aa8, textureKey: 'neptune', atmosColor: 0x3b82f6, atmosPower: 3.2, atmosAlpha: 0.38,
                au: '30.05 AU', realDistance: '4,495.1M km', orbitalDays: '60,190 Days', diameter: '49,528 km', temp: '-200°C', moons: 16
            },
            {
                name: 'Pluto', labelText: 'Pluto (Dwarf)', classification: 'Dwarf Planet',
                radius: 1.15, oblateness: 1.0, distance: 302, periodDays: 90560, rotationSpeed: -0.004,
                obliquity: 122.53, inclination: 17.16, ascNode: 110.30, argPeri: 113.83, eccentricity: 0.2488,
                color: 0xc8b49b, textureKey: 'pluto', au: '39.48 AU',
                realDistance: '5,906.4M km', orbitalDays: '90,560 Days', diameter: '2,377 km', temp: '-225°C', moons: 5
            }
        ];
    }

    /**
     * Computes exact 3D heliocentric position from Mean Anomaly M using Kepler's Equation
     * (M = E - e sin E) rotated by argument of perihelion, inclination, and ascending node.
     */
    computeOrbitalPosition(data, meanAnomaly, targetVec) {
        const e = data.eccentricity || 0;
        const a = data.distance;
        let E = meanAnomaly;
        for (let k = 0; k < 4; k++) {
            const denom = 1 - e * Math.cos(E);
            E = E - (E - e * Math.sin(E) - meanAnomaly) / denom;
        }

        const xOrb = a * (Math.cos(E) - e);
        const zOrb = a * Math.sqrt(1 - e * e) * Math.sin(E);

        const w = THREE.MathUtils.degToRad(data.argPeri || 0);
        const inc = THREE.MathUtils.degToRad(data.inclination || 0);
        const node = THREE.MathUtils.degToRad(data.ascNode || 0);

        const xw = xOrb * Math.cos(w) - zOrb * Math.sin(w);
        const zw = xOrb * Math.sin(w) + zOrb * Math.cos(w);

        const xi = xw;
        const yi = zw * Math.sin(inc);
        const zi = zw * Math.cos(inc);

        const x = xi * Math.cos(node) - zi * Math.sin(node);
        const y = yi;
        const z = xi * Math.sin(node) + zi * Math.cos(node);

        targetVec.set(x, y, z);
        return targetVec;
    }

    setupLighting() {
        while (this.scene.children.find((c) => c.isLight)) {
            this.scene.remove(this.scene.children.find((c) => c.isLight));
        }

        // Non-decaying inverse point light reach ensures outer gas/ice giants remain visible
        this.sunLight = new THREE.PointLight(0xfff5e4, this.realisticLighting ? 3.2 : 1.7, 0, 0);
        this.sunLight.position.set(0, 0, 0);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.bias = -0.0008;
        this.sunLight.shadow.camera.near = 18;
        this.sunLight.shadow.camera.far = 420;
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.scene.add(this.sunLight);

        const ambientColor = this.realisticLighting ? 0x161820 : 0x55555f;
        this.scene.add(new THREE.AmbientLight(ambientColor));

        if (!this.realisticLighting) {
            const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
            dirLight.position.set(80, 90, 80);
            this.scene.add(dirLight);
        }
    }

    createStarfield() {
        const geo = new THREE.BufferGeometry();
        const mat = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.85,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.85
        });

        const verts = [];
        const colors = [];
        const colorObj = new THREE.Color();

        for (let i = 0; i < 18000; i++) {
            const x = (Math.random() - 0.5) * 4500;
            const y = (Math.random() - 0.5) * 4500;
            const z = (Math.random() - 0.5) * 4500;

            if (Math.hypot(x, y, z) < 420) continue;

            if (Math.random() > 0.78 && Math.abs(y) < 600) {
                verts.push(x, y * 0.2, z);
            } else {
                verts.push(x, y, z);
            }

            colorObj.setHSL(0.55 + (Math.random() - 0.5) * 0.45, 0.35, 0.55 + Math.random() * 0.45);
            colors.push(colorObj.r, colorObj.g, colorObj.b);
        }

        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        mat.vertexColors = true;

        this.stars = new THREE.Points(geo, mat);
        this.scene.add(this.stars);
    }

    createSun(data) {
        this.sunController = createRealisticSun(data.radius, { flareScale: 1.0, sunName: data.name });
        this.sun = this.sunController.group;
        this.scene.add(this.sun);
    }

    addAtmosphereHalo(planetMesh, radius, colorHex, power, alpha) {
        const atmosGeo = new THREE.SphereGeometry(radius * 1.06, 36, 36);
        const atmosMat = new THREE.ShaderMaterial({
            uniforms: {
                uColor: { value: new THREE.Color(colorHex) },
                uPower: { value: power },
                uAlpha: { value: alpha }
            },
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
                uniform vec3 uColor;
                uniform float uPower;
                uniform float uAlpha;
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    float rim = pow(max(0.0, 0.68 - dot(vNormal, vViewDir)), uPower);
                    gl_FragColor = vec4(uColor, rim * uAlpha);
                }
            `,
            side: THREE.BackSide,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false
        });
        const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
        atmosMesh.raycast = () => {};
        planetMesh.add(atmosMesh);
    }

    createPlanet(data) {
        const systemGroup = new THREE.Group();
        systemGroup.userData.planetName = data.name;
        systemGroup.rotation.z = THREE.MathUtils.degToRad(data.obliquity || 0);

        const geo = new THREE.SphereGeometry(data.radius, 64, 64);
        const tex = this.textures[data.textureKey];

        let matOptions = {
            map: tex || null,
            color: tex ? 0xffffff : data.color,
            shininess: 6
        };

        if ((data.name === 'Mercury' || data.name === 'Pluto') && tex) {
            matOptions.bumpMap = tex;
            matOptions.bumpScale = 0.06;
        } else if (data.name === 'Earth' && this.textures['earthNormal']) {
            matOptions = {
                map: this.textures['earthColor'],
                normalMap: this.textures['earthNormal'],
                specularMap: this.textures['earthSpecular'],
                specular: new THREE.Color(0x446688),
                shininess: 20
            };
        } else if (data.name === 'Mars' && this.textures['marsNormal']) {
            matOptions.normalMap = this.textures['marsNormal'];
            matOptions.shininess = 2;
        }

        const mat = new THREE.MeshPhongMaterial(matOptions);
        const planet = new THREE.Mesh(geo, mat);
        planet.name = data.name;
        planet.scale.y = data.oblateness || 1.0;
        planet.castShadow = true;
        planet.receiveShadow = true;
        systemGroup.add(planet);

        if (data.name === 'Earth' && this.textures['earthClouds']) {
            const cloudGeo = new THREE.SphereGeometry(data.radius * 1.015, 36, 36);
            const cloudMat = new THREE.MeshLambertMaterial({
                map: this.textures['earthClouds'],
                transparent: true,
                opacity: 0.78,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const clouds = new THREE.Mesh(cloudGeo, cloudMat);
            clouds.raycast = () => {};
            planet.add(clouds);
            planet.userData.clouds = clouds;
        }

        if (data.atmosColor) {
            this.addAtmosphereHalo(planet, data.radius, data.atmosColor, data.atmosPower, data.atmosAlpha);
        }

        // Moon Systems
        if (data.name === 'Earth') {
            this.createMoon({
                parentGroup: systemGroup,
                radius: data.radius * 0.2725,
                distance: data.radius * 2.55,
                inclinationDeg: 5.145,
                speed: 0.75,
                color: 0xffffff,
                useMoonTex: true,
                tidallyLocked: true
            });
        } else if (data.name === 'Jupiter') {
            [
                { r: 0.50, d: data.radius * 1.38, speed: 1.6, color: 0xe8c96f },
                { r: 0.43, d: data.radius * 1.72, speed: 0.8, color: 0xdbe2e8 },
                { r: 0.72, d: data.radius * 2.15, speed: 0.4, color: 0xb8b2a6 },
                { r: 0.65, d: data.radius * 2.68, speed: 0.17, color: 0x8f857a }
            ].forEach((mSpec) => {
                this.createMoon({
                    parentGroup: systemGroup,
                    radius: mSpec.r,
                    distance: mSpec.d,
                    inclinationDeg: 0.3,
                    speed: mSpec.speed,
                    color: mSpec.color,
                    useMoonTex: true,
                    tidallyLocked: true
                });
            });
        } else if (data.name === 'Saturn') {
            this.createMoon({
                parentGroup: systemGroup,
                radius: 0.68,
                distance: data.radius * 2.65,
                inclinationDeg: 0.35,
                speed: 0.24,
                color: 0xe09f3e,
                useMoonTex: false,
                tidallyLocked: true
            });
        }

        if (data.hasRings) {
            this.createPlanetRings(systemGroup, data.radius, true);
        }
        if (data.hasFaintRings) {
            this.createPlanetRings(systemGroup, data.radius, false);
        }

        this.createOrbitPath(data);

        const initialMeanAnomaly = Math.random() * Math.PI * 2;
        this.computeOrbitalPosition(data, initialMeanAnomaly, systemGroup.position);
        this.scene.add(systemGroup);

        // Persistent label node (eliminates per-frame DOM thrashing)
        const labelEl = document.createElement('div');
        labelEl.className = 'planet-label';
        labelEl.textContent = data.labelText || data.name;
        labelEl.style.display = this.labelsVisible ? 'block' : 'none';
        if (!this.isEmbedded) {
            labelEl.addEventListener('click', (e) => {
                e.stopPropagation();
                this.focusPlanet(data.name);
            });
        }
        document.getElementById('container').appendChild(labelEl);

        this.planets.push({
            group: systemGroup,
            mesh: planet,
            data: data,
            meanAnomaly: initialMeanAnomaly,
            omega: EARTH_BASE_OMEGA * (365.25 / data.periodDays),
            labelEl
        });
    }

    createOrbitPath(data) {
        const points = [];
        const segments = 200;
        const posVec = new THREE.Vector3();
        for (let i = 0; i <= segments; i++) {
            const M = (i / segments) * Math.PI * 2;
            this.computeOrbitalPosition(data, M, posVec);
            points.push(posVec.clone());
        }

        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineBasicMaterial({
            color: data.classification === 'Dwarf Planet' ? 0xe09f3e : 0x52525b,
            transparent: true,
            opacity: data.classification === 'Dwarf Planet' ? 0.22 : 0.28
        });

        const orbit = new THREE.Line(geo, mat);
        orbit.userData.isOrbit = true;
        this.scene.add(orbit);
    }

    createPlanetRings(parentGroup, radius, isSaturn) {
        const innerRadius = isSaturn ? radius * 1.28 : radius * 1.45;
        const outerRadius = isSaturn ? radius * 2.35 : radius * 1.85;
        const geo = new THREE.RingGeometry(innerRadius, outerRadius, 128);

        const pos = geo.attributes.position;
        const v3 = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
            v3.fromBufferAttribute(pos, i);
            const u = (v3.length() - innerRadius) / (outerRadius - innerRadius);
            geo.attributes.uv.setXY(i, u, 0.5);
        }

        const mat = new THREE.MeshLambertMaterial({
            map: isSaturn ? this.textures['saturnRing'] : null,
            color: isSaturn ? 0xffffff : 0xa5f3fc,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isSaturn ? 0.92 : 0.22,
            alphaTest: 0.04
        });

        const rings = new THREE.Mesh(geo, mat);
        rings.rotation.x = -Math.PI / 2;
        rings.castShadow = true;
        rings.receiveShadow = true;
        parentGroup.add(rings);
    }

    createMoon({ parentGroup, radius, distance, inclinationDeg, speed, color, useMoonTex, tidallyLocked }) {
        const orbitPlane = new THREE.Group();
        orbitPlane.rotation.z = THREE.MathUtils.degToRad(inclinationDeg || 0);
        parentGroup.add(orbitPlane);

        const geo = new THREE.SphereGeometry(radius, 24, 24);
        const mat = new THREE.MeshLambertMaterial({
            map: useMoonTex ? (this.textures['moon'] || null) : null,
            color
        });
        const moon = new THREE.Mesh(geo, mat);
        moon.castShadow = true;
        moon.receiveShadow = true;
        orbitPlane.add(moon);

        const angle = Math.random() * Math.PI * 2;
        moon.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
        if (tidallyLocked) moon.rotation.y = -angle;

        this.moons.push({
            mesh: moon,
            distance,
            angle,
            speed,
            tidallyLocked
        });
    }

    createBelt({ count, innerRadius, outerRadius, verticalSpread, baseSize, color, roughness, speedFactor, kirkwoodGaps }) {
        const geo = new THREE.DodecahedronGeometry(baseSize, 0);
        const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 });
        const instanced = new THREE.InstancedMesh(geo, mat, count);
        this.scene.add(instanced);

        const dummy = new THREE.Object3D();
        const items = [];
        for (let i = 0; i < count; i++) {
            let dist = innerRadius + Math.random() * (outerRadius - innerRadius);
            if (kirkwoodGaps.some((gap) => Math.abs(dist - gap) < 1.2)) {
                dist += (Math.random() > 0.5 ? 2.1 : -2.1);
            }
            const angle = Math.random() * Math.PI * 2;
            const y = (Math.random() - 0.5) * verticalSpread;
            const sx = 0.35 + Math.random() * 0.9;
            const sy = 0.35 + Math.random() * 0.75;
            const sz = 0.35 + Math.random() * 0.9;
            const rx = Math.random() * Math.PI;
            const ry = Math.random() * Math.PI;

            items.push({ dist, angle, y, sx, sy, sz, rx, ry });
            dummy.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
            dummy.rotation.set(rx, ry, 0);
            dummy.scale.set(sx, sy, sz);
            dummy.updateMatrix();
            instanced.setMatrixAt(i, dummy.matrix);
        }
        instanced.instanceMatrix.needsUpdate = true;

        this.belts.push({ mesh: instanced, speedFactor, items });
    }

    setupControls() {
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.06;
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = true;
        this.controls.panSpeed = 1.05;
        this.controls.rotateSpeed = 0.8;
        this.controls.zoomSpeed = 1.15;
        this.controls.enableZoom = !this.isEmbedded;
        this.controls.minDistance = 4;
        this.controls.maxDistance = 1400;
        this.controls.target.set(0, 0, 0);
        this.controls.update();

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        let downX = 0;
        let downY = 0;

        this.renderer.domElement.addEventListener('pointerdown', (e) => {
            downX = e.clientX;
            downY = e.clientY;
            if (e.button === 2) {
                this.followPlanet = null;
                this.updateInspectorToggle();
            }
        });

        this.renderer.domElement.addEventListener('click', (e) => {
            if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

            this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.scene.children, true);
            const hitName = intersects.reduce((found, hit) => {
                if (found) return found;
                let cur = hit.object;
                while (cur) {
                    if (cur.userData?.isOrbit) return null;
                    if (cur.userData?.planetName) return cur.userData.planetName;
                    if (cur.name) return cur.name;
                    cur = cur.parent;
                }
                return null;
            }, null);

            if (hitName && hitName !== 'Sun') {
                this.focusPlanet(hitName);
                if (this.isEmbedded && window.parent && window.parent !== window) {
                    window.parent.postMessage({
                        type: 'cosmos:planetClicked',
                        planet: hitName.toLowerCase()
                    }, '*');
                }
            } else if (hitName === 'Sun') {
                this.followPlanet = null;
                this.controls.target.set(0, 0, 0);
                document.getElementById('selectedPlanet')?.classList.remove('visible');
                this.updateInspectorToggle();
                if (this.isEmbedded && window.parent && window.parent !== window) {
                    window.parent.postMessage({ type: 'cosmos:planetClicked', planet: '' }, '*');
                }
            }
        });

        window.addEventListener('keydown', (e) => {
            if (this.isEmbedded || e.target?.tagName === 'INPUT') return;
            this.keysPressed.add(e.code);
        });
        window.addEventListener('keyup', (e) => {
            this.keysPressed.delete(e.code);
        });
        window.addEventListener('blur', () => {
            this.keysPressed.clear();
        });
    }

    applyFocusFromUrl() {
        const params = new URLSearchParams(window.location.search);
        const queryPlanet = (params.get('focus') || '').trim().toLowerCase();
        const hashPlanet = window.location.hash.replace(/^#/, '').trim().toLowerCase();
        const targetKey = queryPlanet || hashPlanet;
        if (!targetKey) return;
        const entry = this.planets.find((p) => p.data.name.toLowerCase() === targetKey);
        if (entry) {
            this.focusPlanet(entry.data.name);
        }
    }

    focusPlanet(planetName) {
        const key = String(planetName || '').trim().toLowerCase();
        const entry = this.planets.find((p) => p.data.name.toLowerCase() === key);
        if (!entry) return;
        const resolvedName = entry.data.name;
        this.followPlanet = entry;
        this._prevFollowPos.copy(entry.group.position);
        this.controls.target.copy(entry.group.position);

        const offsetDist = Math.max(12, entry.data.radius * 4.5);
        const dir = this.camera.position.clone().sub(entry.group.position);
        if (dir.lengthSq() < 1) dir.set(0, 0.4, 1);
        dir.normalize().multiplyScalar(offsetDist);
        this.camera.position.copy(entry.group.position).add(dir);

        if (!this.isEmbedded) {
            this.showPlanetInfo(resolvedName);
        }
    }

    applyFreeFlight(delta) {
        if (this.isEmbedded || this.keysPressed.size === 0) return;

        const fwd = new THREE.Vector3();
        this.camera.getWorldDirection(fwd);
        const right = new THREE.Vector3().crossVectors(fwd, this.camera.up).normalize();
        const up = new THREE.Vector3(0, 1, 0);

        const move = new THREE.Vector3();
        if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) move.add(fwd);
        if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) move.sub(fwd);
        if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) move.add(right);
        if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) move.sub(right);
        if (this.keysPressed.has('KeyE') || this.keysPressed.has('Space')) move.add(up);
        if (this.keysPressed.has('KeyQ') || this.keysPressed.has('KeyC')) move.sub(up);

        if (move.lengthSq() === 0) return;
        this.followPlanet = null;

        const dist = this.camera.position.distanceTo(this.controls.target);
        const boost = (this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight')) ? 2.6 : 1.0;
        const flySpeed = Math.max(22, dist * 0.72) * boost * delta;

        move.normalize().multiplyScalar(flySpeed);
        this.camera.position.add(move);
        this.controls.target.add(move);
    }

    setupUI() {
        document.getElementById('hudToggle')?.addEventListener('click', (e) => {
            const collapsed = document.body.classList.toggle('hud-collapsed');
            e.target.textContent = collapsed ? 'Show HUD' : 'HUD';
        });
        document.getElementById('resetView')?.addEventListener('click', () => {
            this.followPlanet = null;
            this.controls.target.set(0, 0, 0);
            this.camera.position.set(0, 125, 350);
            this.controls.update();
            document.getElementById('selectedPlanet')?.classList.remove('visible');
            this.updateInspectorToggle();
        });
        document.getElementById('toggleOrbits')?.addEventListener('click', (e) => {
            const orbits = this.scene.children.filter((c) => c.userData.isOrbit);
            const isVis = orbits.length && orbits[0].visible;
            orbits.forEach((o) => {
                o.visible = !isVis;
            });
            e.target.textContent = isVis ? 'Show Orbits' : 'Hide Orbits';
        });
        document.getElementById('toggleLabels')?.addEventListener('click', (e) => {
            this.labelsVisible = !this.labelsVisible;
            this.planets.forEach((p) => {
                if (p.labelEl) p.labelEl.style.display = this.labelsVisible ? 'block' : 'none';
            });
            e.target.textContent = this.labelsVisible ? 'Hide Labels' : 'Show Labels';
        });
        document.getElementById('toggleRotation')?.addEventListener('click', (e) => {
            this.isRotating = !this.isRotating;
            e.target.textContent = this.isRotating ? 'Pause Rotation' : 'Resume Rotation';
        });
        document.getElementById('cycleSpeed')?.addEventListener('click', (e) => {
            this.speedIdx = (this.speedIdx + 1) % SPEED_STEPS.length;
            this.timeScale = SPEED_STEPS[this.speedIdx];
            e.target.textContent = `Speed: ${this.timeScale}x`;
        });
        document.getElementById('toggleLighting')?.addEventListener('click', (e) => {
            this.realisticLighting = !this.realisticLighting;
            this.setupLighting();
            e.target.textContent = this.realisticLighting ? 'Simple Lighting' : 'Realistic Lighting';
        });
        document.getElementById('toggleInspector')?.addEventListener('click', () => {
            const infoDiv = document.getElementById('selectedPlanet');
            if (!infoDiv || !this.followPlanet) return;
            if (infoDiv.classList.contains('visible')) {
                infoDiv.classList.remove('visible');
            } else {
                this.showPlanetInfo(this.followPlanet.data.name);
            }
            this.updateInspectorToggle();
        });
    }

    updateInspectorToggle() {
        const btn = document.getElementById('toggleInspector');
        const infoDiv = document.getElementById('selectedPlanet');
        if (!btn) return;
        if (!this.followPlanet || this.isEmbedded) {
            btn.style.display = 'none';
            return;
        }
        btn.style.display = '';
        btn.textContent = infoDiv?.classList.contains('visible') ? 'Hide Inspector' : 'Show Inspector';
    }

    showPlanetInfo(planetName) {
        if (this.isEmbedded) return;
        const infoDiv = document.getElementById('selectedPlanet');
        const data = this.planetsData.find((p) => p.name === planetName);
        if (data && infoDiv) {
            const slug = planetName.toLowerCase();
            const hasDedicatedPage = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'].includes(slug);
            let html = `<div class="inspector-header">`;
            html += `<span class="inspector-kicker">${data.classification || 'Solar Body'}</span>`;
            html += `<button type="button" class="inspector-close" aria-label="Close inspector">×</button>`;
            html += `</div>`;
            html += `<h3>${planetName}</h3>`;
            html += `<p>Diameter <strong>${data.diameter}</strong></p>`;
            html += `<p>Semi-Major Axis <strong>${data.au} (${data.realDistance})</strong></p>`;
            html += `<p>Sidereal Period <strong>${data.orbitalDays}</strong></p>`;
            html += `<p>Eccentricity (e) <strong>${data.eccentricity}</strong></p>`;
            html += `<p>Inclination (i) <strong>${data.inclination}°</strong></p>`;
            html += `<p>Axial Tilt <strong>${data.obliquity}°</strong></p>`;
            html += `<p>Mean Temp <strong>${data.temp}</strong></p>`;
            html += `<p>Moons (IAU) <strong>${data.moons}</strong></p>`;
            html += `<div class="inspector-actions">`;
            if (hasDedicatedPage) {
                html += `<a href="${slug}.html" class="inspector-btn inspector-btn-primary">Inspect World →</a>`;
            }
            html += `<a href="../homepage/main.html#planet-slider" class="inspector-btn">Eight Worlds</a>`;
            html += `</div>`;
            infoDiv.innerHTML = html;
            infoDiv.classList.add('visible');
            this.updateInspectorToggle();
            infoDiv.querySelector('.inspector-close')?.addEventListener('click', () => {
                infoDiv.classList.remove('visible');
                this.updateInspectorToggle();
            });
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());
        if (document.hidden) {
            this.clock.getDelta();
            return;
        }

        const delta = Math.min(this.clock.getDelta(), 0.05);
        const elapsed = this.clock.elapsedTime;

        if (this.sunController) this.sunController.update(elapsed);
        if (this.stars) this.stars.rotation.y += delta * 0.0015;

        if (this.isRotating) {
            const simDelta = delta * this.timeScale;
            if (this.sun) this.sun.rotation.y += delta * 0.022;

            this.planets.forEach((p) => {
                p.meanAnomaly = (p.meanAnomaly + p.omega * simDelta) % (Math.PI * 2);
                this.computeOrbitalPosition(p.data, p.meanAnomaly, p.group.position);
                p.mesh.rotation.y += p.data.rotationSpeed * (delta * 18);

                if (p.mesh.userData.clouds) {
                    p.mesh.userData.clouds.rotation.y += 0.022 * delta;
                }
            });

            this.moons.forEach((m) => {
                m.angle += m.speed * simDelta * 0.35;
                m.mesh.position.set(Math.cos(m.angle) * m.distance, 0, Math.sin(m.angle) * m.distance);
                if (m.tidallyLocked) {
                    m.mesh.rotation.y = -m.angle;
                } else {
                    m.mesh.rotation.y += delta * 0.25;
                }
            });

            this.belts.forEach((belt) => {
                belt.mesh.rotation.y += belt.speedFactor * simDelta;
            });
        }

        if (this.followPlanet) {
            const deltaPos = this.followPlanet.group.position.clone().sub(this._prevFollowPos);
            this.camera.position.add(deltaPos);
            this.controls.target.add(deltaPos);
            this._prevFollowPos.copy(this.followPlanet.group.position);
        }

        this.applyFreeFlight(delta);
        this.controls.update();

        if (this.labelsVisible) {
            this.updateLabels();
        }

        this.renderer.render(this.scene, this.camera);
    }

    updateLabels() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const proj = new THREE.Vector3();

        this.planets.forEach((p) => {
            if (!p.labelEl) return;
            proj.copy(p.group.position).project(this.camera);
            if (proj.z > 0 && proj.z < 1) {
                const x = (proj.x * 0.5 + 0.5) * w;
                const y = (-proj.y * 0.5 + 0.5) * h;
                p.labelEl.style.display = 'block';
                p.labelEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -150%)`;
            } else {
                p.labelEl.style.display = 'none';
            }
        });
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new SolarSystem();
});
