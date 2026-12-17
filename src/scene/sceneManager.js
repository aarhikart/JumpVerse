import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Manages the Three.js WebGLRenderer, responsive PerspectiveCamera,
 * fantasy twilight sky dome, luminous moon, reflective floor, hills, trees, ferns, and fireflies.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(GAME_CONFIG.COLORS.fogColor, 0.0155);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
    this.cameraTarget = new THREE.Vector3(0, 0.9, -6);
    this.cameraLookAhead = new THREE.Vector3(0, 0.9, -6);

    // Track current aspect for responsive framing
    this.isPortrait = false;
    this.decorRows = [];
    this.horizonGroup = new THREE.Group();
    this.fireflies = null;
    this.fireflyBasePositions = null;

    this._setupLighting();
    this._setupSkyAndMoon();
    this._setupReflectiveFloor();
    this._setupHorizonHills();
    this._setupDecorPool();
    this._setupFireflies();
    this.handleResize();
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x2e1065, 1.15);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xc4b5fd, 1.65);
    this.dirLight.position.set(6, 16, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 55;
    const d = 14;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.001;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Rim light from the moon direction
    this.moonLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    this.moonLight.position.set(0, 10, -40);
    this.scene.add(this.moonLight);
  }

  _setupSkyAndMoon() {
    // Gradient twilight sky dome with subtle stars
    const skyGeo = new THREE.SphereGeometry(140, 28, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(GAME_CONFIG.COLORS.skyTop) },
        uMidColor: { value: new THREE.Color(GAME_CONFIG.COLORS.skyMid) },
        uHorizonColor: { value: new THREE.Color(GAME_CONFIG.COLORS.skyHorizon) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, -0.2, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.36, h));
          col = mix(col, uTopColor, smoothstep(0.32, 0.92, h));

          // Crisp circular twinkling stars in upper sky
          vec3 scaled = dir * 82.0;
          vec3 starCell = floor(scaled);
          vec3 starLocal = fract(scaled) - 0.5;
          float s = hash(starCell);
          if (s > 0.986 && h > 0.06) {
            float dotMask = smoothstep(0.28, 0.06, length(starLocal));
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.5 + s * 100.0);
            col += vec3(0.8, 0.9, 1.0) * dotMask * twinkle * smoothstep(0.06, 0.28, h);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyMaterial = skyMat;
    this.scene.add(this.skyDome);

    // Luminous Moon + Soft Glow Halos anchored in the horizon group
    const moonGeo = new THREE.CircleGeometry(10.5, 48);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      fog: false,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(0, 17, -92);
    this.horizonGroup.add(moon);

    // Additive radial glow texture for moon halo
    const haloTex = this._createGlowTexture('rgba(125,211,252,0.75)', 'rgba(139,92,246,0.22)');
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const moonHalo = new THREE.Sprite(haloMat);
    moonHalo.position.set(0, 17, -93);
    moonHalo.scale.set(52, 52, 1);
    this.horizonGroup.add(moonHalo);

    this.scene.add(this.horizonGroup);
  }

  _createGlowTexture(innerColor, midColor) {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, innerColor);
    grad.addColorStop(0.62, midColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _setupReflectiveFloor() {
    // Deep reflective pathway bed beneath the floating tiles
    const floorGeo = new THREE.PlaneGeometry(42, 160);
    const floorMat = new THREE.MeshStandardMaterial({
      color: GAME_CONFIG.COLORS.floorColor,
      emissive: 0x0f1747,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.68,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, GAME_CONFIG.FLOOR_Y, -50);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Subtle side banks (sloped fantasy hills flanking the glowing abyss)
    const bankGeo = new THREE.CylinderGeometry(7.5, 11.5, 160, 16, 1, false, 0, Math.PI);
    bankGeo.rotateX(Math.PI / 2);
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0x13113a,
      emissive: 0x140d3a,
      emissiveIntensity: 0.35,
      roughness: 0.85,
      metalness: 0.1,
    });

    this.leftBank = new THREE.Mesh(bankGeo, bankMat);
    this.leftBank.position.set(-12.5, GAME_CONFIG.FLOOR_Y - 0.55, -50);
    this.leftBank.receiveShadow = true;
    this.scene.add(this.leftBank);

    this.rightBank = new THREE.Mesh(bankGeo, bankMat);
    this.rightBank.position.set(12.5, GAME_CONFIG.FLOOR_Y - 0.55, -50);
    this.rightBank.receiveShadow = true;
    this.scene.add(this.rightBank);

    // Subtle glowing lane guide aura lines on the abyss floor
    const laneAuraGeo = new THREE.PlaneGeometry(7.8, 160);
    const laneAuraMat = new THREE.MeshBasicMaterial({
      color: 0x1e40af,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.laneAura = new THREE.Mesh(laneAuraGeo, laneAuraMat);
    this.laneAura.rotation.x = -Math.PI / 2;
    this.laneAura.position.set(0, GAME_CONFIG.FLOOR_Y + 0.03, -50);
    this.scene.add(this.laneAura);
  }

  _setupHorizonHills() {
    // Stylized distant mountain peaks in deep purple/indigo silhouettes
    const peakMat = new THREE.MeshBasicMaterial({
      color: 0x221652,
      fog: true,
    });
    const peakConfigs = [
      { x: -38, y: 1, z: -85, r: 18, h: 22 },
      { x: -20, y: 0, z: -88, r: 14, h: 16 },
      { x: 22, y: 0, z: -88, r: 15, h: 18 },
      { x: 40, y: 1, z: -84, r: 19, h: 24 },
      { x: -55, y: 2, z: -78, r: 22, h: 26 },
      { x: 56, y: 2, z: -78, r: 22, h: 26 },
    ];
    peakConfigs.forEach((cfg) => {
      const geo = new THREE.ConeGeometry(cfg.r, cfg.h, 5);
      const mesh = new THREE.Mesh(geo, peakMat);
      mesh.position.set(cfg.x, cfg.y + cfg.h * 0.3, cfg.z);
      mesh.rotation.y = cfg.x * 0.1;
      this.horizonGroup.add(mesh);
    });
  }

  _setupDecorPool() {
    // Shared materials & geometries for high performance (zero draw bloat)
    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.75,
    });
    this.capCyanMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    this.capPurpleMat = new THREE.MeshStandardMaterial({
      color: 0x6d28d9,
      emissive: 0xa855f7,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    this.fernMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.8,
      roughness: 0.18,
      metalness: 0.3,
    });

    this.trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.8, 7);
    this.capGeo = new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    this.fernBladeGeo = new THREE.ConeGeometry(0.32, 1.55, 5);
    this.crystalGeo = new THREE.OctahedronGeometry(0.45, 0);

    for (let i = 0; i < GAME_CONFIG.DECOR_ROWS_POOL; i++) {
      const rowGroup = new THREE.Group();
      const z = 12 - i * GAME_CONFIG.DECOR_STEP_Z;
      rowGroup.position.set(0, 0, z);

      this._populateDecorSide(rowGroup, -1, i);
      this._populateDecorSide(rowGroup, 1, i + 7);

      this.scene.add(rowGroup);
      this.decorRows.push(rowGroup);
    }
  }

  _populateDecorSide(parent, side, seed) {
    const baseX = side * (7.2 + ((seed * 17) % 10) * 0.42);
    const isPurple = seed % 2 === 0;

    // Stylized fantasy mushroom-canopy tree every second row
    if (seed % 2 === 0) {
      const tree = new THREE.Group();
      const scale = 0.85 + ((seed * 13) % 10) * 0.06;
      tree.position.set(baseX + side * 1.4, -0.3, ((seed % 3) - 1) * 1.1);
      tree.scale.setScalar(scale);

      const trunk = new THREE.Mesh(this.trunkGeo, this.trunkMat);
      trunk.position.y = 1.8;
      trunk.rotation.z = side * -0.1;
      tree.add(trunk);

      const mainCap = new THREE.Mesh(
        this.capGeo,
        isPurple ? this.capPurpleMat : this.capCyanMat
      );
      mainCap.position.set(side * 0.18, 3.35, 0);
      mainCap.scale.set(1.15, 0.58, 1.15);
      tree.add(mainCap);

      // Secondary smaller canopy mushroom
      const subCap = new THREE.Mesh(
        this.capGeo,
        isPurple ? this.capCyanMat : this.capPurpleMat
      );
      subCap.position.set(-side * 1.1, 2.35, 0.6);
      subCap.scale.set(0.62, 0.36, 0.62);
      tree.add(subCap);

      parent.add(tree);
    }

    // Glowing fern cluster along the bank edge
    const fernGroup = new THREE.Group();
    fernGroup.position.set(side * (5.7 + ((seed * 7) % 5) * 0.35), -0.85, (seed % 2) * 1.8);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(this.fernBladeGeo, this.fernMat);
      const angle = (b / 4) * Math.PI * 2 + seed * 0.5;
      blade.position.set(Math.cos(angle) * 0.25, 0.45, Math.sin(angle) * 0.25);
      blade.rotation.z = Math.cos(angle) * 0.55;
      blade.rotation.x = Math.sin(angle) * 0.55;
      fernGroup.add(blade);
    }
    parent.add(fernGroup);

    // Occasional glowing crystal shard
    if (seed % 3 === 1) {
      const crystal = new THREE.Mesh(this.crystalGeo, this.crystalMat);
      crystal.position.set(side * 6.4, -0.55, -1.2);
      crystal.scale.set(0.7, 1.7, 0.7);
      crystal.rotation.z = side * 0.22;
      parent.add(crystal);
    }
  }

  _setupFireflies() {
    const count = GAME_CONFIG.FIREFLY_COUNT;
    const positions = new Float32Array(count * 3);
    this.fireflyBasePositions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 26;
      const y = 0.2 + Math.random() * 6.5;
      const z = -Math.random() * 75 + 6;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.fireflyBasePositions[i * 3] = x;
      this.fireflyBasePositions[i * 3 + 1] = y;
      this.fireflyBasePositions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this._createGlowTexture('rgba(165,243,252,0.9)', 'rgba(192,132,252,0.3)');
    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    });
    this.fireflies = new THREE.Points(geo, mat);
    this.scene.add(this.fireflies);
  }

  handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.isPortrait = height > width;

    // Adaptive pixel ratio capped at 2 for crisp visuals without killing mobile GPU
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    // Widen FOV slightly on narrow portrait screens so all 3 lanes stay clearly visible
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov = this.isPortrait ? 66 : 56;
    this.camera.updateProjectionMatrix();
  }

  updateEnvironment(playerPos, elapsedTime, dt, isMenuMode = false) {
    // Update sky shader time & follow player Z
    this.skyMaterial.uniforms.uTime.value = elapsedTime;
    this.skyDome.position.set(0, 0, playerPos.z);
    this.horizonGroup.position.set(0, 0, playerPos.z);

    // Slide infinite floor & side banks seamlessly with player
    this.floorMesh.position.z = playerPos.z - 50;
    this.leftBank.position.z = playerPos.z - 50;
    this.rightBank.position.z = playerPos.z - 50;
    this.laneAura.position.z = playerPos.z - 50;

    // Update shadow-casting directional light to follow player
    this.dirLight.position.set(playerPos.x + 6, 16, playerPos.z + 10);
    this.dirLight.target.position.set(playerPos.x, 0, playerPos.z - 6);

    // Recycle decoration rows behind camera
    const maxRecycleZ = playerPos.z + 14;
    const span = GAME_CONFIG.DECOR_ROWS_POOL * GAME_CONFIG.DECOR_STEP_Z;
    for (let i = 0; i < this.decorRows.length; i++) {
      const row = this.decorRows[i];
      if (row.position.z > maxRecycleZ) {
        row.position.z -= span;
      }
    }

    // Animate & wrap fireflies relative to player Z
    const posAttr = this.fireflies.geometry.getAttribute('position');
    const arr = posAttr.array;
    for (let i = 0; i < GAME_CONFIG.FIREFLY_COUNT; i++) {
      const idx = i * 3;
      if (arr[idx + 2] > playerPos.z + 8) {
        arr[idx + 2] -= 80;
      }
      arr[idx] = this.fireflyBasePositions[idx] + Math.sin(elapsedTime * 0.9 + i) * 0.55;
      arr[idx + 1] =
        this.fireflyBasePositions[idx + 1] + Math.cos(elapsedTime * 1.3 + i * 0.7) * 0.35;
    }
    posAttr.needsUpdate = true;

    // Smooth camera follow
    if (isMenuMode) {
      const swayX = Math.sin(elapsedTime * 0.55) * 0.85;
      this.camera.position.set(swayX, 3.6, playerPos.z + 6.8);
      this.camera.lookAt(0, 1.35, playerPos.z - 14);
    } else {
      const camHeight = this.isPortrait ? 4.4 : 3.8;
      const camBack = this.isPortrait ? 7.6 : 6.4;
      const targetCamX = playerPos.x * 0.55;
      const targetCamY = Math.max(1.4, playerPos.y * 0.35 + camHeight);
      const targetCamZ = playerPos.z + camBack;

      const lerpFactor = 1 - Math.exp(-9.5 * dt);
      this.camera.position.x += (targetCamX - this.camera.position.x) * lerpFactor;
      this.camera.position.y += (targetCamY - this.camera.position.y) * lerpFactor;
      this.camera.position.z = targetCamZ;

      this.cameraLookAhead.set(
        playerPos.x * 0.38,
        Math.max(-0.5, playerPos.y * 0.25 + 1.05),
        playerPos.z - 10.5
      );
      this.camera.lookAt(this.cameraLookAhead);
    }
  }

  snapCameraToPlayer(playerPos) {
    const camHeight = this.isPortrait ? 4.4 : 3.8;
    const camBack = this.isPortrait ? 7.6 : 6.4;
    this.camera.position.set(playerPos.x * 0.55, camHeight, playerPos.z + camBack);
    this.camera.lookAt(playerPos.x * 0.38, 1.05, playerPos.z - 10.5);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
