import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * High-quality stylized 3D player character with smooth squash-and-stretch,
 * jump/run/fall animations, and responsive desktop + mobile controls.
 */
export class PlayerController {
  constructor(scene, canvas, audioManager) {
    this.scene = scene;
    this.canvas = canvas;
    this.audio = audioManager;

    this.position = new THREE.Vector3(0, GAME_CONFIG.TILE_TOP_Y, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);

    this.isGrounded = true;
    this.isDead = false;
    this.inputEnabled = false;
    this.jumpBufferTimer = 0;
    this.jumpHoldTimer = 0;
    this.isHoldingJump = false;
    this.idleAnimTime = 0;
    this.walkAnimTime = 0;
    this.aimDir = 0;
    this.aimRememberTimer = 0;

    // Squash & stretch animation state
    this.scaleVec = new THREE.Vector3(1, 1, 1);
    this.targetScaleVec = new THREE.Vector3(1, 1, 1);

    // Input state (keyboard + independent mobile D-pad)
    this.keys = { up: false, down: false, left: false, right: false, jumpHeld: false };
    this.mobileInput = { up: false, down: false, left: false, right: false };
    this.dpadPointers = new Map();
    this.dpadCleanups = [];
    this.pointerActive = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.pointerLastX = 0;
    this.pointerStartTime = 0;
    this.pointerSwiped = false;
    this.pointerHoldTriggered = false;
    this.pointerJumpHeld = false;
    this.pendingJumpDir = null;

    this.meshRoot = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.meshRoot.add(this.bodyGroup);

    this._buildCharacterModel();
    this.scene.add(this.meshRoot);
    this._bindInputs();
  }

  _buildCharacterModel() {
    // Cute colorful explorer inspired by the reference video:
    // Glossy emerald-teal rounded helmet/head, golden headband with glowing studs,
    // energetic yellow-amber body, cute backpack, sprout antenna, and chunky boots.
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.15,
    });
    const capTopMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.3,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.28,
      roughness: 0.3,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.2,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    // Grounded subtle shadow/glow ring beneath feet
    const hoverRingGeo = new THREE.RingGeometry(0.28, 0.44, 24);
    hoverRingGeo.rotateX(-Math.PI / 2);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    this.hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
    this.hoverRing.position.y = 0.03;
    this.meshRoot.add(this.hoverRing);

    // Legs / Boots
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.16, 4, 8);
    this.leftLeg = new THREE.Mesh(legGeo, shoeMat);
    this.leftLeg.position.set(-0.18, 0.19, 0);
    this.leftLeg.castShadow = true;
    this.bodyGroup.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, shoeMat);
    this.rightLeg.position.set(0.18, 0.19, 0);
    this.rightLeg.castShadow = true;
    this.bodyGroup.add(this.rightLeg);

    // Cute rounded torso
    const torsoGeo = new THREE.CapsuleGeometry(0.3, 0.22, 6, 12);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 0.48;
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    // Glowing backpack/jet-pack accent on back (+Z faces camera!)
    const packGeo = new THREE.BoxGeometry(0.36, 0.3, 0.16);
    const pack = new THREE.Mesh(packGeo, capTopMat);
    pack.position.set(0, 0.5, 0.26);
    pack.castShadow = true;
    this.bodyGroup.add(pack);

    // Big cute rounded head
    const headGeo = new THREE.SphereGeometry(0.46, 20, 16);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.02;
    head.scale.set(1.06, 0.96, 1.04);
    head.castShadow = true;
    this.bodyGroup.add(head);

    // Top orange/gold helmet cap
    const capGeo = new THREE.SphereGeometry(0.47, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const cap = new THREE.Mesh(capGeo, capTopMat);
    cap.position.y = 1.04;
    cap.scale.set(1.07, 0.98, 1.05);
    this.bodyGroup.add(cap);

    // Golden headband ring + glowing studs visible from behind
    const bandGeo = new THREE.TorusGeometry(0.485, 0.04, 8, 24);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = 1.1;
    this.bodyGroup.add(band);

    const studGeo = new THREE.SphereGeometry(0.042, 8, 8);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, eyeMat);
      stud.position.set(Math.cos(a) * 0.49, 1.1, Math.sin(a) * 0.49);
      this.bodyGroup.add(stud);
    }

    // Cute leaf/antenna sprout on top of helmet
    this.sproutGroup = new THREE.Group();
    this.sproutGroup.position.set(0, 1.48, 0);
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.18, 6);
    const stem = new THREE.Mesh(stemGeo, bandMat);
    stem.position.y = 0.08;
    this.sproutGroup.add(stem);

    const leafGeo = new THREE.ConeGeometry(0.09, 0.22, 6);
    leafGeo.rotateZ(-0.95);
    const leaf = new THREE.Mesh(leafGeo, headMat);
    leaf.position.set(0.11, 0.16, 0);
    this.sproutGroup.add(leaf);
    this.bodyGroup.add(this.sproutGroup);

    // Front cute eyes (visible when spinning or in menu camera)
    const eyeGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const pupilGeo = new THREE.SphereGeometry(0.042, 8, 8);
    [-0.16, 0.16].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 0.98, -0.43);
      this.bodyGroup.add(eye);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(ex, 0.98, -0.48);
      this.bodyGroup.add(pupil);
    });
  }

  _bindInputs() {
    this._onKeyDown = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keys.left = true;
        this.aimDir = -1;
        this.aimRememberTimer = 0.35;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = true;
        this.aimDir = 1;
        this.aimRememberTimer = 0.35;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (this.inputEnabled) e.preventDefault();
        this.keys.up = true;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (this.inputEnabled) e.preventDefault();
        this.keys.down = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!this.inputEnabled || this.isDead || e.repeat) return;
        this.keys.jumpHeld = true;
        this.requestJump();
      }
    };

    this._onKeyUp = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keys.left = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = false;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.keys.up = false;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.keys.down = false;
      } else if (e.code === 'Space') {
        this.keys.jumpHeld = false;
      }
    };

    // Mobile on-screen directional D-pad controls
    this._bindMobileDpad();

    // Clear all held inputs if window loses focus
    this._onWindowBlur = () => {
      this._releaseAllMovementInputs();
    };
    window.addEventListener('blur', this._onWindowBlur);

    // Unified Pointer Events for Mouse Drag/Click & Mobile Swipe/Tap (zero accidental scrolling!)
    this._onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.audio.unlock();
      if (!this.inputEnabled || this.isDead) return;
      this.pointerActive = true;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.pointerLastX = e.clientX;
      this.pointerStartTime = performance.now();
      this.pointerSwiped = false;
      this.pointerHoldTriggered = false;
      this.pointerJumpHeld = false;
    };

    this._onPointerMove = (e) => {
      if (!this.pointerActive || !this.inputEnabled || this.isDead) return;
      const dxFrame = e.clientX - this.pointerLastX;
      this.pointerLastX = e.clientX;

      const totalDx = e.clientX - this.pointerStartX;
      const totalDy = e.clientY - this.pointerStartY;

      // Grounded horizontal swipe -> immediately jump diagonally left/right onto adjacent tile
      if (
        this.isGrounded &&
        !this.pointerSwiped &&
        !this.pointerHoldTriggered &&
        Math.abs(totalDx) >= 24 &&
        Math.abs(totalDx) > Math.abs(totalDy) * 0.85
      ) {
        this.pointerSwiped = true;
        this.executeJump(Math.sign(totalDx));
        return;
      }

      // Airborne horizontal drag -> smooth mid-air steering
      if (!this.isGrounded) {
        const steerScale = 22.0 / Math.max(320, window.innerWidth);
        this.velocity.x = THREE.MathUtils.clamp(
          this.velocity.x + dxFrame * steerScale * GAME_CONFIG.LATERAL_JUMP_SPEED,
          -GAME_CONFIG.LATERAL_JUMP_SPEED * 1.35,
          GAME_CONFIG.LATERAL_JUMP_SPEED * 1.35
        );
      }
    };

    this._onPointerUp = (e) => {
      if (!this.pointerActive) return;
      this.pointerActive = false;
      this.pointerJumpHeld = false;
      if (!this.inputEnabled || this.isDead) return;

      const elapsed = performance.now() - this.pointerStartTime;
      const totalDx = e.clientX - this.pointerStartX;
      const totalDy = e.clientY - this.pointerStartY;
      const dist = Math.hypot(totalDx, totalDy);

      // Quick tap / click (without swipe or hold-jump already fired) -> standard jump!
      if (!this.pointerSwiped && !this.pointerHoldTriggered && dist < 24 && elapsed < 280) {
        this.requestJump();
      }
    };

    this._onTouchPrevent = (e) => {
      if (e.target === this.canvas) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('touchstart', this._onTouchPrevent, { passive: false });
    this.canvas.addEventListener('touchmove', this._onTouchPrevent, { passive: false });
  }

  _syncMobileInputState() {
    this.mobileInput.up = false;
    this.mobileInput.down = false;
    this.mobileInput.left = false;
    this.mobileInput.right = false;
    this.dpadPointers.forEach(({ dir }) => {
      if (dir in this.mobileInput) {
        this.mobileInput[dir] = true;
      }
    });
  }

  _releaseAllMovementInputs() {
    this.keys.up = false;
    this.keys.down = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.jumpHeld = false;
    this.dpadPointers.forEach(({ btn }) => btn.classList.remove('is-pressed'));
    this.dpadPointers.clear();
    this._syncMobileInputState();
  }

  _bindMobileDpad() {
    const dirs = ['up', 'down', 'left', 'right'];
    dirs.forEach((dir) => {
      const btn = document.getElementById(`btn-dir-${dir}`);
      if (!btn) return;

      const onPointerDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (!this.inputEnabled || this.isDead) return;
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if synthetic event without active pointerId
        }
        this.dpadPointers.set(e.pointerId, { dir, btn });
        btn.classList.add('is-pressed');
        this._syncMobileInputState();
        if (dir === 'left') {
          this.aimDir = -1;
          this.aimRememberTimer = 0.35;
        } else if (dir === 'right') {
          this.aimDir = 1;
          this.aimRememberTimer = 0.35;
        }
      };

      const onPointerUp = (e) => {
        e.stopPropagation();
        if (this.dpadPointers.has(e.pointerId)) {
          this.dpadPointers.delete(e.pointerId);
          btn.classList.remove('is-pressed');
          this._syncMobileInputState();
        }
      };

      const onTouchPrevent = (e) => {
        e.preventDefault();
        e.stopPropagation();
      };

      btn.addEventListener('pointerdown', onPointerDown);
      btn.addEventListener('pointerup', onPointerUp);
      btn.addEventListener('pointercancel', onPointerUp);
      btn.addEventListener('lostpointercapture', onPointerUp);
      btn.addEventListener('touchstart', onTouchPrevent, { passive: false });
      btn.addEventListener('touchmove', onTouchPrevent, { passive: false });

      this.dpadCleanups.push(() => {
        btn.removeEventListener('pointerdown', onPointerDown);
        btn.removeEventListener('pointerup', onPointerUp);
        btn.removeEventListener('pointercancel', onPointerUp);
        btn.removeEventListener('lostpointercapture', onPointerUp);
        btn.removeEventListener('touchstart', onTouchPrevent);
        btn.removeEventListener('touchmove', onTouchPrevent);
      });
    });
  }

  reset() {
    this.position.set(0, GAME_CONFIG.TILE_TOP_Y, 0);
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.isDead = false;
    this.jumpBufferTimer = 0;
    this.jumpHoldTimer = 0;
    this.isHoldingJump = false;
    this.idleAnimTime = 0;
    this.walkAnimTime = 0;
    this.aimDir = 0;
    this.aimRememberTimer = 0;
    this.pendingJumpDir = null;
    this._releaseAllMovementInputs();
    this.pointerActive = false;
    this.pointerSwiped = false;
    this.pointerHoldTriggered = false;
    this.pointerJumpHeld = false;
    this.scaleVec.set(1, 1, 1);
    this.targetScaleVec.set(1, 1, 1);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.bodyGroup.scale.set(1, 1, 1);
    this.bodyGroup.position.set(0, 0, 0);
    this.leftLeg.rotation.x = 0;
    this.rightLeg.rotation.x = 0;
    this.meshRoot.position.copy(this.position);
    this.hoverRing.visible = true;
  }

  setInputEnabled(enabled) {
    this.inputEnabled = Boolean(enabled);
    if (!this.inputEnabled) {
      this.clearPendingInputs();
    }
  }

  _getCombinedMoveAxes() {
    const up = this.keys.up || this.mobileInput.up;
    const down = this.keys.down || this.mobileInput.down;
    const left = this.keys.left || this.mobileInput.left;
    const right = this.keys.right || this.mobileInput.right;
    return {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      z: (down ? 1 : 0) - (up ? 1 : 0),
      up,
      down,
      left,
      right,
    };
  }

  _getDesiredDirection() {
    const { x } = this._getCombinedMoveAxes();
    if (x !== 0) return x;
    if (this.aimRememberTimer > 0) return this.aimDir;
    return 0;
  }

  requestJump(explicitDir = null) {
    if (!this.inputEnabled || this.isDead) return;
    const dir = explicitDir !== null ? explicitDir : this._getDesiredDirection();

    if (this.isGrounded) {
      this.executeJump(dir);
      return;
    }

    // Prevent mid-air double jumps; only allow tiny landing buffer right above a tile
    if (this.velocity.y < 0 && this.position.y <= GAME_CONFIG.TILE_TOP_Y + 0.48) {
      this.jumpBufferTimer = GAME_CONFIG.JUMP_BUFFER_TIME;
      this.pendingJumpDir = dir;
    }
  }

  executeJump(dirX = 0) {
    if (!this.isGrounded || this.isDead) return;
    this.isGrounded = false;
    this.jumpBufferTimer = 0;
    this.pendingJumpDir = null;
    this.jumpHoldTimer = 0;
    this.isHoldingJump = this.keys.jumpHeld || this.pointerJumpHeld;
    this.aimRememberTimer = 0;

    const { down } = this._getCombinedMoveAxes();
    const forwardSpeed = down
      ? GAME_CONFIG.SHORT_JUMP_FORWARD_SPEED
      : GAME_CONFIG.BASE_JUMP_FORWARD_SPEED;

    this.velocity.y = GAME_CONFIG.JUMP_VELOCITY;
    this.velocity.z = -forwardSpeed;
    this.velocity.x = dirX * GAME_CONFIG.LATERAL_JUMP_SPEED;

    this.scaleVec.set(0.84, 1.24, 0.84);
    this.audio.playJump();
  }

  onLand(isPerfect, combo) {
    this.isGrounded = true;
    this.isHoldingJump = false;
    this.jumpHoldTimer = 0;
    this.velocity.set(0, 0, 0);
    this.position.y = GAME_CONFIG.TILE_TOP_Y;
    this.scaleVec.set(1.24, 0.76, 1.24);
    this.audio.playLand(isPerfect, combo);

    if (this.jumpBufferTimer > 0) {
      const dir = this.pendingJumpDir !== null ? this.pendingJumpDir : this._getDesiredDirection();
      this.executeJump(dir);
    }
  }

  clearPendingInputs() {
    this.jumpBufferTimer = 0;
    this.pendingJumpDir = null;
    this.isHoldingJump = false;
    this.pointerActive = false;
    this.pointerJumpHeld = false;
    this.aimDir = 0;
    this.aimRememberTimer = 0;
    this._releaseAllMovementInputs();
  }

  updateMenuIdle(elapsedTime) {
    this.position.set(0, GAME_CONFIG.TILE_TOP_Y, 0);
    this.meshRoot.position.set(0, Math.abs(Math.sin(elapsedTime * 3.8)) * 0.32, 0);
    this.bodyGroup.rotation.set(0, Math.sin(elapsedTime * 1.2) * 0.25, 0);
    this.sproutGroup.rotation.z = Math.sin(elapsedTime * 6) * 0.16;
    this.leftLeg.rotation.x = Math.sin(elapsedTime * 3.8) * 0.35;
    this.rightLeg.rotation.x = -Math.sin(elapsedTime * 3.8) * 0.35;
    this.hoverRing.scale.setScalar(1 + Math.sin(elapsedTime * 4) * 0.08);
  }

  updateCountdownReady(elapsedTime) {
    this.position.set(0, GAME_CONFIG.TILE_TOP_Y, 0);
    this.meshRoot.position.set(0, Math.abs(Math.sin(elapsedTime * 5.2)) * 0.14, 0);
    this.bodyGroup.rotation.set(-0.08, 0, 0);
    this.sproutGroup.rotation.z = Math.sin(elapsedTime * 7) * 0.12;
    this.leftLeg.rotation.x = 0;
    this.rightLeg.rotation.x = 0;
    this.hoverRing.visible = true;
    this.hoverRing.scale.setScalar(1 + Math.sin(elapsedTime * 6) * 0.1);
  }

  update(dt, _score) {
    if (this.isDead) {
      // Smooth fall above the abyssal floor without ever clipping underneath it
      const stopY = GAME_CONFIG.FLOOR_Y + 0.35;
      if (this.position.y > stopY) {
        this.velocity.y += GAME_CONFIG.GRAVITY * 0.75 * dt;
        this.velocity.x *= Math.exp(-4 * dt);
        this.velocity.z *= Math.exp(-4 * dt);
        this.position.addScaledVector(this.velocity, dt);
        if (this.position.y < stopY) {
          this.position.y = stopY;
        }
      }
      this.meshRoot.position.copy(this.position);
      this.bodyGroup.rotation.x += dt * 4.5;
      this.bodyGroup.rotation.z += dt * 3.0;
      const shrink = Math.max(0.05, this.bodyGroup.scale.x - dt * 1.45);
      this.bodyGroup.scale.setScalar(shrink);
      this.hoverRing.visible = false;
      return;
    }

    if (this.aimRememberTimer > 0) {
      this.aimRememberTimer = Math.max(0, this.aimRememberTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Hold-to-long-jump for touch / mouse press-and-hold
    if (
      this.pointerActive &&
      this.isGrounded &&
      !this.pointerSwiped &&
      !this.pointerHoldTriggered &&
      performance.now() - this.pointerStartTime >= 140
    ) {
      this.pointerHoldTriggered = true;
      this.pointerJumpHeld = true;
      this.executeJump(this._getDesiredDirection());
    }

    this.idleAnimTime += dt;

    if (this.isGrounded) {
      const { x: moveX, z: moveZ } = this._getCombinedMoveAxes();
      const hasMoveInput = moveX !== 0 || moveZ !== 0;

      if (hasMoveInput) {
        const len = Math.hypot(moveX, moveZ);
        const targetVx = (moveX / len) * GAME_CONFIG.MOVE_ON_TILE_SPEED;
        const targetVz = (moveZ / len) * GAME_CONFIG.MOVE_ON_TILE_SPEED;
        const accelFactor = Math.min(1, dt * GAME_CONFIG.MOVE_ON_TILE_ACCEL);
        this.velocity.x += (targetVx - this.velocity.x) * accelFactor;
        this.velocity.z += (targetVz - this.velocity.z) * accelFactor;
      } else {
        const stopDecay = Math.exp(-28 * dt);
        this.velocity.x *= stopDecay;
        this.velocity.z *= stopDecay;
        if (Math.abs(this.velocity.x) < 0.02) this.velocity.x = 0;
        if (Math.abs(this.velocity.z) < 0.02) this.velocity.z = 0;
      }

      this.position.x = THREE.MathUtils.clamp(
        this.position.x + this.velocity.x * dt,
        -GAME_CONFIG.MAX_X,
        GAME_CONFIG.MAX_X
      );
      this.position.z += this.velocity.z * dt;
      this.position.y = GAME_CONFIG.TILE_TOP_Y;

      this.meshRoot.position.copy(this.position);
      this.scaleVec.lerp(this.targetScaleVec, Math.min(1, dt * 14));
      this.bodyGroup.scale.copy(this.scaleVec);

      // Smooth walking stride when moving manually, or smooth idle breathing when stationary
      const groundSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (groundSpeed > 0.15) {
        this.walkAnimTime += dt * groundSpeed * 2.6;
        const stride = Math.sin(this.walkAnimTime);
        this.leftLeg.rotation.x = stride * 0.55;
        this.rightLeg.rotation.x = -stride * 0.55;
        this.bodyGroup.position.y = Math.abs(stride) * 0.07;

        const targetYaw = -Math.atan2(this.velocity.x, Math.max(0.5, -this.velocity.z)) * 0.55;
        const targetRoll = THREE.MathUtils.clamp(-this.velocity.x * 0.04, -0.22, 0.22);
        this.bodyGroup.rotation.y += (targetYaw - this.bodyGroup.rotation.y) * Math.min(1, dt * 14);
        this.bodyGroup.rotation.z += (targetRoll - this.bodyGroup.rotation.z) * Math.min(1, dt * 14);
        this.bodyGroup.rotation.x += (-0.08 - this.bodyGroup.rotation.x) * Math.min(1, dt * 12);
        this.sproutGroup.rotation.z = Math.sin(this.walkAnimTime * 1.1) * 0.15 + targetRoll * 0.5;
        this.hoverRing.scale.setScalar(0.96 + Math.abs(stride) * 0.1);
      } else {
        const bob = Math.sin(this.idleAnimTime * 3.6) * 0.045;
        this.bodyGroup.position.y = Math.max(0, bob);
        this.leftLeg.rotation.x += (0 - this.leftLeg.rotation.x) * Math.min(1, dt * 14);
        this.rightLeg.rotation.x += (0 - this.rightLeg.rotation.x) * Math.min(1, dt * 14);
        this.bodyGroup.rotation.y += (0 - this.bodyGroup.rotation.y) * Math.min(1, dt * 12);
        this.bodyGroup.rotation.z += (0 - this.bodyGroup.rotation.z) * Math.min(1, dt * 12);
        this.bodyGroup.rotation.x += (0 - this.bodyGroup.rotation.x) * Math.min(1, dt * 12);
        this.sproutGroup.rotation.z = Math.sin(this.idleAnimTime * 4.5) * 0.12;
        this.hoverRing.scale.setScalar(0.98 + Math.sin(this.idleAnimTime * 4) * 0.07);
      }

      this.hoverRing.visible = true;
      return;
    }

    // Airborne trajectory & realistic variable jump physics
    const holdingJump =
      this.isHoldingJump &&
      (this.keys.jumpHeld || this.pointerJumpHeld) &&
      this.velocity.y > 0 &&
      this.jumpHoldTimer < GAME_CONFIG.MAX_JUMP_HOLD_TIME;

    if (holdingJump) {
      this.jumpHoldTimer += dt;
      this.velocity.y += GAME_CONFIG.GRAVITY * GAME_CONFIG.JUMP_HOLD_GRAVITY_SCALE * dt;
      const longSpeed =
        GAME_CONFIG.BASE_JUMP_FORWARD_SPEED + GAME_CONFIG.LONG_JUMP_FORWARD_BOOST;
      this.velocity.z += (-longSpeed - this.velocity.z) * Math.min(1, dt * 10);
    } else {
      this.isHoldingJump = false;
      this.velocity.y += GAME_CONFIG.GRAVITY * dt;
    }

    // Mid-air directional adjustments from keyboard or mobile D-pad
    const { x: airSteerX, up: airUp, down: airDown } = this._getCombinedMoveAxes();
    if (airUp && !holdingJump) {
      const forwardBoostSpeed =
        GAME_CONFIG.BASE_JUMP_FORWARD_SPEED + GAME_CONFIG.LONG_JUMP_FORWARD_BOOST;
      this.velocity.z += (-forwardBoostSpeed - this.velocity.z) * Math.min(1, dt * 8);
    } else if (airDown) {
      this.velocity.z +=
        (-GAME_CONFIG.SHORT_JUMP_FORWARD_SPEED - this.velocity.z) * Math.min(1, dt * 12);
    }

    if (airSteerX !== 0) {
      const targetVx = airSteerX * GAME_CONFIG.LATERAL_JUMP_SPEED;
      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, dt * GAME_CONFIG.AIR_STEER_ACCEL);
    }

    // Integrate ballistic motion
    this.position.x = THREE.MathUtils.clamp(
      this.position.x + this.velocity.x * dt,
      -GAME_CONFIG.MAX_X,
      GAME_CONFIG.MAX_X
    );
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Character mesh transform & airborne jump animations
    this.meshRoot.position.copy(this.position);
    this.scaleVec.lerp(this.targetScaleVec, Math.min(1, dt * 13));
    this.bodyGroup.scale.copy(this.scaleVec);

    const targetRoll = THREE.MathUtils.clamp(-this.velocity.x * 0.06, -0.35, 0.35);
    const targetYaw = THREE.MathUtils.clamp(-this.velocity.x * 0.05, -0.34, 0.34);
    this.bodyGroup.rotation.z += (targetRoll - this.bodyGroup.rotation.z) * Math.min(1, dt * 14);
    this.bodyGroup.rotation.y += (targetYaw - this.bodyGroup.rotation.y) * Math.min(1, dt * 14);
    this.bodyGroup.rotation.x = THREE.MathUtils.clamp(this.velocity.y * 0.025, -0.25, 0.22);
    this.bodyGroup.position.y = 0;
    this.leftLeg.rotation.x = -0.35;
    this.rightLeg.rotation.x = 0.25;
    this.hoverRing.visible = false;
    this.sproutGroup.rotation.z = Math.sin(this.idleAnimTime * 7.5) * 0.16 - targetRoll * 0.6;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onWindowBlur);
    this.dpadCleanups.forEach((fn) => fn());
    this.dpadCleanups = [];
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('touchstart', this._onTouchPrevent);
    this.canvas.removeEventListener('touchmove', this._onTouchPrevent);
  }
}
