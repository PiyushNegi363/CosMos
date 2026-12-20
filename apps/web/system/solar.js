import * as THREE from 'three';
import '../homepage/errorHandler.js';

class SolarSystem {
    constructor() {
        this.labelsVisible = true;
        this.isRotating = true;
        this.realisticLighting = true;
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
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 10000);
        this.camera.position.set(0, 85, 240);
        this.camera.lookAt(0, 0, 0);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        document.getElementById('container').appendChild(this.renderer.domElement);

        this.textureLoader = new THREE.TextureLoader();
        this.textureLoader.setCrossOrigin('Anonymous');

        this.mrdoobBase = 'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/';
        this.threexBase = 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images/';
        this.textures = {};

        this.planetsData = this.getPlanetsData();
        this.planets = [];
        this.moons = [];
        this.asteroids = [];

        this.init().then(() => {
            const loadingEl = document.getElementById('loading');
            if (loadingEl) loadingEl.style.display = 'none';
            this.animate();
        });

        this.setupControls();
        this.setupUI();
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

        this.createAsteroidBelt();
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

        // Procedural fallbacks if offline
        if (!this.textures['mercury']) this.textures['mercury'] = this.createProceduralTexture('#8c8c8c', false);
        if (!this.textures['saturn']) this.textures['saturn'] = this.createProceduralTexture('#e3d8b0', true);
        if (!this.textures['uranus']) this.textures['uranus'] = this.createProceduralTexture('#a6d1e6', true);
        if (!this.textures['neptune']) this.textures['neptune'] = this.createProceduralTexture('#3d5aa8', true);
        if (!this.textures['saturnRing']) this.textures['saturnRing'] = this.createRingTexture('#e3d8b0');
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

    createRingTexture(color) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 1;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 256, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.12, color);
        grad.addColorStop(0.45, color);
        grad.addColorStop(0.56, 'rgba(0,0,0,0.08)'); // Cassini Division
        grad.addColorStop(0.62, color);
        grad.addColorStop(0.92, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 1);
        return new THREE.CanvasTexture(canvas);
    }

    getPlanetsData() {
        return [
            { name: 'Sun', radius: 15, distance: 0, speed: 0, rotationSpeed: 0.002, color: 0xffaa33, obliquity: 7.25, inclination: 0, eccentricity: 0 },
            { name: 'Mercury', radius: 0.85, distance: 25, speed: 0.015, rotationSpeed: 0.001, obliquity: 0.03, inclination: 7.0, color: 0x8c8c8c, textureKey: 'mercury', eccentricity: 0.205, realDistance: '57.9M km', orbitalDays: '88 Days', diameter: '4,879 km', moons: 0 },
            { name: 'Venus', radius: 1.45, distance: 35, speed: 0.01, rotationSpeed: -0.0008, obliquity: 177.4, inclination: 3.39, color: 0xffcc99, textureKey: 'venusColor', eccentricity: 0.007, realDistance: '108.2M km', orbitalDays: '225 Days', diameter: '12,104 km', moons: 0 },
            { name: 'Earth', radius: 1.55, distance: 50, speed: 0.008, rotationSpeed: 0.012, obliquity: 23.44, inclination: 0.0, color: 0x2233ff, textureKey: 'earthColor', eccentricity: 0.017, realDistance: '149.6M km', orbitalDays: '365.25 Days', diameter: '12,756 km', moons: 1 },
            { name: 'Mars', radius: 1.0, distance: 65, speed: 0.006, rotationSpeed: 0.011, obliquity: 25.19, inclination: 1.85, color: 0xff4400, textureKey: 'marsColor', eccentricity: 0.093, realDistance: '227.9M km', orbitalDays: '687 Days', diameter: '6,792 km', moons: 2 },
            { name: 'Jupiter', radius: 6.0, distance: 102, speed: 0.0022, rotationSpeed: 0.024, obliquity: 3.13, inclination: 1.30, color: 0xd8ca9d, textureKey: 'jupiter', eccentricity: 0.049, realDistance: '778.6M km', orbitalDays: '4,333 Days', diameter: '142,984 km', moons: 115 },
            { name: 'Saturn', radius: 5.0, distance: 142, speed: 0.0014, rotationSpeed: 0.021, obliquity: 26.73, inclination: 2.49, color: 0xe3d8b0, textureKey: 'saturn', hasRings: true, eccentricity: 0.057, realDistance: '1,433.5M km', orbitalDays: '10,759 Days', diameter: '120,536 km', moons: 293 },
            { name: 'Uranus', radius: 3.0, distance: 182, speed: 0.0009, rotationSpeed: -0.016, obliquity: 97.77, inclination: 0.77, color: 0xa6d1e6, textureKey: 'uranus', hasFaintRings: true, eccentricity: 0.046, realDistance: '2,872.5M km', orbitalDays: '30,687 Days', diameter: '51,118 km', moons: 29 },
            { name: 'Neptune', radius: 2.85, distance: 214, speed: 0.0007, rotationSpeed: 0.017, obliquity: 28.32, inclination: 1.77, color: 0x3d5aa8, textureKey: 'neptune', eccentricity: 0.010, realDistance: '4,495.1M km', orbitalDays: '60,190 Days', diameter: '49,528 km', moons: 16 }
        ];
    }

    setupLighting() {
        while (this.scene.children.find((c) => c.isLight)) {
            this.scene.remove(this.scene.children.find((c) => c.isLight));
        }

        this.sunLight = new THREE.PointLight(0xfff5e4, this.realisticLighting ? 3.2 : 1.6, 1200);
        this.sunLight.position.set(0, 0, 0);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.bias = -0.001;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.scene.add(this.sunLight);

        const ambientColor = this.realisticLighting ? 0x101016 : 0x555555;
        this.scene.add(new THREE.AmbientLight(ambientColor));

        if (!this.realisticLighting) {
            const dirLight = new THREE.DirectionalLight(0xffffff, 0.5);
            dirLight.position.set(50, 50, 50);
            this.scene.add(dirLight);
        }
    }

    createStarfield() {
        const geo = new THREE.BufferGeometry();
        const mat = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.7,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.8
        });

        const verts = [];
        const colors = [];
        const colorObj = new THREE.Color();

        for (let i = 0; i < 20000; i++) {
            const x = (Math.random() - 0.5) * 4000;
            const y = (Math.random() - 0.5) * 4000;
            const z = (Math.random() - 0.5) * 4000;

            if (Math.hypot(x, y, z) < 250) continue;

            if (Math.random() > 0.78 && Math.abs(y) < 500) {
                verts.push(x, y * 0.22, z);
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
        this.sunUniforms = { uTime: { value: 0 } };
        const sunMat = new THREE.ShaderMaterial({
            uniforms: this.sunUniforms,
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

                void main() {
                    vec3 p = vLocalPos * 6.5 + vec3(uTime * 0.08, uTime * 0.04, -uTime * 0.05);
                    float gran = fbm(p);
                    float spots = smoothstep(0.66, 0.8, fbm(vLocalPos * 3.2 - uTime * 0.02));
                    float mu = max(0.0, dot(vNormal, vViewDir));
                    float limbDark = pow(mu, 0.45);

                    vec3 hot = vec3(1.0, 0.94, 0.72);
                    vec3 mid = vec3(0.95, 0.58, 0.14);
                    vec3 cool = vec3(0.55, 0.15, 0.03);

                    vec3 col = mix(cool, mid, smoothstep(0.22, 0.6, gran));
                    col = mix(col, hot, smoothstep(0.58, 0.85, gran));
                    col = mix(col, cool * 0.45, spots * 0.55);
                    col *= mix(0.45, 1.18, limbDark);

                    gl_FragColor = vec4(col, 1.0);
                }
            `
        });

        this.sun = new THREE.Mesh(new THREE.SphereGeometry(data.radius, 64, 64), sunMat);
        this.sun.name = data.name;
        this.scene.add(this.sun);

        // Soft Solar Corona
        const coronaMat = new THREE.ShaderMaterial({
            uniforms: {
                time: { value: 0 },
                color: { value: new THREE.Color(0xf59e0b) }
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
                uniform float time;
                uniform vec3 color;
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    float rim = pow(max(0.0, 0.65 - dot(vNormal, vViewDir)), 2.8);
                    float pulse = sin(time * 2.0) * 0.06 + 0.94;
                    gl_FragColor = vec4(color, rim * pulse * 0.85);
                }
            `,
            side: THREE.BackSide,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false
        });
        this.coronaMaterial = coronaMat;
        this.sun.add(new THREE.Mesh(new THREE.SphereGeometry(data.radius * 1.32, 32, 32), coronaMat));
    }

    createPlanet(data) {
        const systemGroup = new THREE.Group();
        systemGroup.rotation.z = THREE.MathUtils.degToRad(data.obliquity || 0);

        const geo = new THREE.SphereGeometry(data.radius, 64, 64);
        const tex = this.textures[data.textureKey];

        let matOptions = {
            map: tex || null,
            color: tex ? 0xffffff : data.color,
            shininess: 6
        };

        if (data.name === 'Mercury' && tex) {
            matOptions.bumpMap = tex;
            matOptions.bumpScale = 0.05;
        } else if (data.name === 'Earth' && this.textures['earthNormal']) {
            matOptions = {
                map: this.textures['earthColor'],
                normalMap: this.textures['earthNormal'],
                specularMap: this.textures['earthSpecular'],
                specular: new THREE.Color(0x334455),
                shininess: 18
            };
        } else if (data.name === 'Mars' && this.textures['marsNormal']) {
            matOptions.normalMap = this.textures['marsNormal'];
            matOptions.shininess = 2;
        }

        const mat = new THREE.MeshPhongMaterial(matOptions);
        const planet = new THREE.Mesh(geo, mat);
        planet.name = data.name;
        planet.castShadow = true;
        planet.receiveShadow = true;
        systemGroup.add(planet);

        if (data.name === 'Earth') {
            if (this.textures['earthClouds']) {
                const cloudGeo = new THREE.SphereGeometry(data.radius * 1.012, 32, 32);
                const cloudMat = new THREE.MeshLambertMaterial({
                    map: this.textures['earthClouds'],
                    transparent: true,
                    opacity: 0.75,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false
                });
                const clouds = new THREE.Mesh(cloudGeo, cloudMat);
                planet.add(clouds);
                planet.userData.clouds = clouds;
            }

            const atmosGeo = new THREE.SphereGeometry(data.radius * 1.055, 32, 32);
            const atmosMat = new THREE.ShaderMaterial({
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
                        float intensity = pow(max(0.0, 0.58 - dot(vNormal, vViewDir)), 3.5);
                        gl_FragColor = vec4(0.35, 0.65, 1.0, 1.0) * intensity;
                    }
                `,
                side: THREE.BackSide,
                blending: THREE.AdditiveBlending,
                transparent: true,
                depthWrite: false
            });
            planet.add(new THREE.Mesh(atmosGeo, atmosMat));
            this.createMoon(systemGroup, data.radius);
        }

        if (data.hasRings) {
            this.createPlanetRings(systemGroup, data.radius, true);
        }
        if (data.hasFaintRings) {
            this.createPlanetRings(systemGroup, data.radius, false);
        }

        this.createOrbitPath(data);
        systemGroup.position.x = data.distance;
        this.scene.add(systemGroup);

        this.planets.push({
            group: systemGroup,
            mesh: planet,
            data: data,
            angle: Math.random() * Math.PI * 2,
            incRad: THREE.MathUtils.degToRad(data.inclination || 0)
        });
    }

    createOrbitPath(data) {
        const points = [];
        const segments = 160;
        const inc = THREE.MathUtils.degToRad(data.inclination || 0);
        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            const a = data.distance;
            const e = data.eccentricity;
            const r = (a * (1 - e * e)) / (1 + e * Math.cos(angle));
            const x = r * Math.cos(angle);
            const z = r * Math.sin(angle);
            const y = z * Math.sin(inc);
            const zInclined = z * Math.cos(inc);
            points.push(new THREE.Vector3(x, y, zInclined));
        }

        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineBasicMaterial({
            color: 0x52525b,
            transparent: true,
            opacity: 0.25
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
            opacity: isSaturn ? 0.92 : 0.18,
            alphaTest: 0.04
        });

        const rings = new THREE.Mesh(geo, mat);
        rings.rotation.x = -Math.PI / 2;
        rings.castShadow = true;
        rings.receiveShadow = true;
        parentGroup.add(rings);
    }

    createMoon(parentGroup, planetRadius) {
        const geo = new THREE.SphereGeometry(planetRadius * 0.27, 32, 32);
        const mat = new THREE.MeshLambertMaterial({
            map: this.textures['moon'] || null,
            color: this.textures['moon'] ? 0xffffff : 0xaaaaaa
        });
        const moon = new THREE.Mesh(geo, mat);
        moon.castShadow = true;
        moon.receiveShadow = true;
        parentGroup.add(moon);

        this.moons.push({
            mesh: moon,
            distance: planetRadius * 2.9,
            angle: Math.random() * Math.PI * 2,
            speed: 0.03
        });
    }

    createAsteroidBelt() {
        // Located accurately between Mars (65) and Jupiter (102)
        const innerRadius = 76;
        const outerRadius = 89;

        const asteroidGeo1 = new THREE.DodecahedronGeometry(0.28, 1);
        const asteroidGeo2 = new THREE.IcosahedronGeometry(0.34, 0);
        const mat = new THREE.MeshLambertMaterial({ color: 0x71717a });

        for (let i = 0; i < 800; i++) {
            const geo = Math.random() > 0.5 ? asteroidGeo1 : asteroidGeo2;
            const asteroid = new THREE.Mesh(geo, mat);
            asteroid.scale.setScalar(Math.random() * 0.75 + 0.2);
            asteroid.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);

            const angle = Math.random() * Math.PI * 2;
            const dist = innerRadius + Math.random() * (outerRadius - innerRadius);
            const h = (Math.random() - 0.5) * 6;

            asteroid.position.set(Math.cos(angle) * dist, h, Math.sin(angle) * dist);
            this.scene.add(asteroid);

            this.asteroids.push({
                mesh: asteroid,
                angle: angle,
                distance: dist,
                height: h,
                speed: 0.0018 + Math.random() * 0.0012,
                rotSpeed: new THREE.Vector3(Math.random() * 0.04, Math.random() * 0.04, Math.random() * 0.04)
            });
        }
    }

    setupControls() {
        this.isDragging = false;
        this.prevMouse = { x: 0, y: 0 };
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.renderer.domElement.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.prevMouse = { x: e.clientX, y: e.clientY };
        });
        this.renderer.domElement.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const dx = e.clientX - this.prevMouse.x;
            const dy = e.clientY - this.prevMouse.y;

            if (e.buttons === 1) {
                const sph = new THREE.Spherical().setFromVector3(this.camera.position);
                sph.theta -= dx * 0.01;
                sph.phi -= dy * 0.01;
                sph.phi = Math.max(0.1, Math.min(Math.PI - 0.1, sph.phi));
                this.camera.position.setFromSpherical(sph);
                this.camera.lookAt(0, 0, 0);
            } else if (e.buttons === 2) {
                this.camera.position.x -= dx * 0.5;
                this.camera.position.y += dy * 0.5;
                this.camera.lookAt(0, 0, 0);
            }
            this.prevMouse = { x: e.clientX, y: e.clientY };
        });
        this.renderer.domElement.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        this.renderer.domElement.addEventListener('wheel', (e) => {
            e.preventDefault();
            const factor = e.deltaY > 0 ? 1.1 : 0.9;
            const len = this.camera.position.length();
            const newLen = Math.min(Math.max(len * factor, 30), 800);
            this.camera.position.normalize().multiplyScalar(newLen);
            this.camera.lookAt(0, 0, 0);
        });
        this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
        this.renderer.domElement.addEventListener('click', (e) => {
            this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.scene.children, true);
            if (intersects.length > 0) {
                const obj = intersects[0].object;
                if (obj.name && obj.name !== 'Sun' && !obj.userData.isOrbit) {
                    this.showPlanetInfo(obj.name);
                }
            }
        });
    }

    setupUI() {
        document.getElementById('hudToggle')?.addEventListener('click', () => {
            document.body.classList.toggle('hud-collapsed');
        });
        document.getElementById('resetView')?.addEventListener('click', () => {
            this.camera.position.set(0, 85, 240);
            this.camera.lookAt(0, 0, 0);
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
            if (!this.labelsVisible) {
                document.querySelectorAll('.planet-label').forEach((el) => el.remove());
            }
            e.target.textContent = this.labelsVisible ? 'Hide Labels' : 'Show Labels';
        });
        document.getElementById('toggleRotation')?.addEventListener('click', (e) => {
            this.isRotating = !this.isRotating;
            e.target.textContent = this.isRotating ? 'Pause Rotation' : 'Resume Rotation';
        });
        document.getElementById('toggleLighting')?.addEventListener('click', (e) => {
            this.realisticLighting = !this.realisticLighting;
            this.setupLighting();
            e.target.textContent = this.realisticLighting ? 'Simple Lighting' : 'Realistic Lighting';
        });
    }

    showPlanetInfo(planetName) {
        const infoDiv = document.getElementById('selectedPlanet');
        const data = this.planetsData.find((p) => p.name === planetName);
        if (data && infoDiv) {
            let html = `<span class="inspector-kicker">Selected Body</span>`;
            html += `<h3>${planetName}</h3>`;
            html += `<p>Diameter <strong>${data.diameter}</strong></p>`;
            html += `<p>Distance <strong>${data.realDistance}</strong></p>`;
            html += `<p>Period <strong>${data.orbitalDays}</strong></p>`;
            html += `<p>Axial Tilt <strong>${data.obliquity}°</strong></p>`;
            html += `<p>Moons (IAU) <strong>${data.moons}</strong></p>`;
            infoDiv.innerHTML = html;
            infoDiv.classList.add('visible');
            setTimeout(() => infoDiv.classList.remove('visible'), 6000);
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());
        const elapsed = this.clock.getElapsedTime();

        if (this.sunUniforms) {
            this.sunUniforms.uTime.value = elapsed;
        }
        if (this.coronaMaterial) {
            this.coronaMaterial.uniforms.time.value = elapsed;
        }
        if (this.stars) {
            this.stars.rotation.y += 0.00008;
        }

        if (this.isRotating) {
            if (this.sun) this.sun.rotation.y += 0.0015;

            this.planets.forEach((p) => {
                p.angle += p.data.speed;
                const a = p.data.distance;
                const e = p.data.eccentricity;
                const r = (a * (1 - e * e)) / (1 + e * Math.cos(p.angle));
                const x = r * Math.cos(p.angle);
                const z = r * Math.sin(p.angle);
                const y = z * Math.sin(p.incRad);
                const zInclined = z * Math.cos(p.incRad);

                p.group.position.set(x, y, zInclined);
                p.mesh.rotation.y += p.data.rotationSpeed;

                if (p.mesh.userData.clouds) {
                    p.mesh.userData.clouds.rotation.y += 0.0012;
                }
            });

            this.moons.forEach((m) => {
                m.angle += m.speed;
                m.mesh.position.set(Math.cos(m.angle) * m.distance, 0, Math.sin(m.angle) * m.distance);
                m.mesh.rotation.y += 0.04;
            });

            this.asteroids.forEach((a) => {
                a.angle += a.speed;
                a.mesh.position.set(Math.cos(a.angle) * a.distance, a.height + Math.sin(a.angle * 5), Math.sin(a.angle) * a.distance);
                a.mesh.rotation.x += a.rotSpeed.x;
                a.mesh.rotation.y += a.rotSpeed.y;
                a.mesh.rotation.z += a.rotSpeed.z;
            });
        }

        if (this.labelsVisible) {
            this.updateLabels();
        }

        this.renderer.render(this.scene, this.camera);
    }

    updateLabels() {
        document.querySelectorAll('.planet-label').forEach((el) => el.remove());
        this.planets.forEach((p) => {
            const pos = p.group.position.clone().project(this.camera);
            if (pos.z < 1) {
                const x = (pos.x * 0.5 + 0.5) * window.innerWidth;
                const y = (-pos.y * 0.5 + 0.5) * window.innerHeight;
                const label = document.createElement('div');
                label.className = 'planet-label';
                label.textContent = p.data.name;
                label.style.left = `${x}px`;
                label.style.top = `${y}px`;
                document.getElementById('container').appendChild(label);
            }
        });
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new SolarSystem();
});
