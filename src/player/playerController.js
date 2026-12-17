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
    this.velocity = new THREE.Vector3(0, 0, -GAME_CONFIG.BASE_FORWARD_SPEED);

    this.isGrounded = true;
    this.isDead = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.runAnimTime = 0;

    // Squash & stretch animation state
    this.scaleVec = new THREE.Vector3(1, 1, 1);
    this.targetScaleVec = new THREE.Vector3(1, 1, 1);

    // Input state
    this.keys = { left: false, right: false };
    this.swipeVelocityBoost = 0;
    this.pointerActive = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.pointerLastX = 0;
    this.pointerMovedDist = 0;
    this.pointerStartTime = 0;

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
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = true;
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.requestJump();
      }
    };

    this._onKeyUp = (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keys.left = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keys.right = false;
      }
    };

    // Unified Pointer Events for Mouse Drag/Click & Mobile Swipe/Tap (zero accidental scrolling!)
    this._onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.audio.unlock();
      this.pointerActive = true;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      this.pointerLastX = e.clientX;
      this.pointerMovedDist = 0;
      this.pointerStartTime = performance.now();
    };

    this._onPointerMove = (e) => {
      if (!this.pointerActive || this.isDead) return;
      const dx = e.clientX - this.pointerLastX;
      this.pointerLastX = e.clientX;
      this.pointerMovedDist += Math.abs(dx) + Math.abs(e.clientY - this.pointerStartY) * 0.1;

      // Responsive 1:1 steering scaled cleanly by screen width
      const sensitivity = 7.8 / Math.max(320, window.innerWidth);
      this.position.x = THREE.MathUtils.clamp(
        this.position.x + dx * sensitivity,
        -GAME_CONFIG.MAX_X,
        GAME_CONFIG.MAX_X
      );
      this.velocity.x = dx * sensitivity * 28;
    };

    this._onPointerUp = (e) => {
      if (!this.pointerActive) return;
      this.pointerActive = false;
      const elapsed = performance.now() - this.pointerStartTime;
      const totalDx = e.clientX - this.pointerStartX;
      const totalDy = e.clientY - this.pointerStartY;
      const dist = Math.hypot(totalDx, totalDy);

      // Tap / Click = Jump!
      if (dist < 16 && elapsed < 260) {
        this.requestJump();
      } else if (Math.abs(totalDx) > 36 && elapsed < 220 && Math.abs(totalDx) > Math.abs(totalDy)) {
        // Quick flick swipe adds smooth momentum nudge
        this.swipeVelocityBoost = Math.sign(totalDx) * 4.5;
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

  reset() {
    this.position.set(0, GAME_CONFIG.TILE_TOP_Y, 0);
    this.velocity.set(0, 0, -GAME_CONFIG.BASE_FORWARD_SPEED);
    this.isGrounded = true;
    this.isDead = false;
    this.coyoteTimer = GAME_CONFIG.COYOTE_TIME;
    this.jumpBufferTimer = 0;
    this.runAnimTime = 0;
    this.swipeVelocityBoost = 0;
    this.keys.left = false;
    this.keys.right = false;
    this.pointerActive = false;
    this.scaleVec.set(1, 1, 1);
    this.targetScaleVec.set(1, 1, 1);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.bodyGroup.scale.set(1, 1, 1);
    this.bodyGroup.position.set(0, 0, 0);
    this.meshRoot.position.copy(this.position);
    this.hoverRing.visible = true;
  }

  requestJump() {
    if (this.isDead) return;
    this.jumpBufferTimer = GAME_CONFIG.JUMP_BUFFER_TIME;
  }

  executeJump() {
    this.velocity.y = GAME_CONFIG.JUMP_VELOCITY;
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.scaleVec.set(0.84, 1.24, 0.84);
    this.audio.playJump();
  }

  onLand(isPerfect, combo) {
    this.isGrounded = true;
    this.velocity.y = 0;
    this.position.y = GAME_CONFIG.TILE_TOP_Y;
    this.coyoteTimer = GAME_CONFIG.COYOTE_TIME;
    this.scaleVec.set(1.24, 0.76, 1.24);
    this.audio.playLand(isPerfect, combo);

    if (this.jumpBufferTimer > 0) {
      this.executeJump();
    }
  }

  clearPendingInputs() {
    this.jumpBufferTimer = 0;
    this.swipeVelocityBoost = 0;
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

  update(dt, score) {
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

    // Progressive forward speed based on score
    const forwardSpeed = Math.min(
      GAME_CONFIG.MAX_FORWARD_SPEED,
      GAME_CONFIG.BASE_FORWARD_SPEED + score * GAME_CONFIG.SPEED_INCREMENT_PER_SCORE
    );
    this.velocity.z = -forwardSpeed;

    // Lateral keyboard + swipe velocity
    let moveDir = 0;
    if (this.keys.left) moveDir -= 1;
    if (this.keys.right) moveDir += 1;

    if (moveDir !== 0) {
      const targetVx = moveDir * GAME_CONFIG.LATERAL_SPEED;
      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, dt * 18);
    } else if (!this.pointerActive) {
      this.velocity.x += (this.swipeVelocityBoost - this.velocity.x) * Math.min(1, dt * 14);
      this.swipeVelocityBoost *= Math.exp(-8 * dt);
    }

    // Timers for forgiving jump feel
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }
    if (this.isGrounded) {
      this.coyoteTimer = GAME_CONFIG.COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
      this.executeJump();
    }

    // Integrate motion
    this.velocity.y += GAME_CONFIG.GRAVITY * dt;
    this.position.x = THREE.MathUtils.clamp(
      this.position.x + this.velocity.x * dt,
      -GAME_CONFIG.MAX_X,
      GAME_CONFIG.MAX_X
    );
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Character mesh transform & spring animations
    this.meshRoot.position.copy(this.position);

    this.scaleVec.lerp(this.targetScaleVec, Math.min(1, dt * 13));
    this.bodyGroup.scale.copy(this.scaleVec);

    // Bank/lean laterally when steering
    const targetRoll = THREE.MathUtils.clamp(-this.velocity.x * 0.036, -0.35, 0.35);
    const targetYaw = THREE.MathUtils.clamp(-this.velocity.x * 0.028, -0.3, 0.3);
    this.bodyGroup.rotation.z += (targetRoll - this.bodyGroup.rotation.z) * Math.min(1, dt * 14);
    this.bodyGroup.rotation.y += (targetYaw - this.bodyGroup.rotation.y) * Math.min(1, dt * 14);

    // Energetic bouncy run/hop leg cycle
    this.runAnimTime += dt * (this.isGrounded ? forwardSpeed * 1.45 : 6.0);
    if (this.isGrounded) {
      const stride = Math.sin(this.runAnimTime);
      this.leftLeg.rotation.x = stride * 0.65;
      this.rightLeg.rotation.x = -stride * 0.65;
      this.bodyGroup.position.y = Math.abs(stride) * 0.09;
      this.bodyGroup.rotation.x = -0.1;
      this.hoverRing.visible = true;
      this.hoverRing.scale.setScalar(0.95 + Math.abs(stride) * 0.12);
    } else {
      this.leftLeg.rotation.x = -0.35;
      this.rightLeg.rotation.x = 0.25;
      this.bodyGroup.position.y = 0;
      this.bodyGroup.rotation.x = THREE.MathUtils.clamp(this.velocity.y * 0.025, -0.25, 0.22);
      this.hoverRing.visible = false;
    }

    this.sproutGroup.rotation.z = Math.sin(this.runAnimTime * 1.1) * 0.18 - targetRoll * 0.6;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('touchstart', this._onTouchPrevent);
    this.canvas.removeEventListener('touchmove', this._onTouchPrevent);
  }
}
