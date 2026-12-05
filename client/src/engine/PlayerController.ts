import * as THREE from 'three';
import {
  castRayGrid,
  GAME_CONSTANTS,
  resolveCircleGridCollision,
  type BackroomsMap,
} from '@spritebreach/shared';

export interface LocalInputSnapshot {
  moveX: number;
  moveZ: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  jump: boolean;
  slide: boolean;
  ads: boolean;
  firing: boolean;
}

export class PlayerController {
  public yaw = 0;
  public pitch = -0.06;
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public isGrounded = true;
  public isSliding = false;
  public flashlightOn = true;
  public ads = false;

  private keys = new Set<string>();
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private jumpQueued = false;
  private slideQueued = false;
  private slideUntil = 0;
  private slideCooldownUntil = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private locked = false;
  private smoothCamHeight = 1.48;

  private onInteract?: () => void;
  private onToggleScanner?: () => void;
  private onActivateSprite?: () => void;
  private onToggleFlashlight?: (on: boolean) => void;
  private onPointerLockChange?: (locked: boolean) => void;

  constructor(
    private domElement: HTMLElement,
    callbacks: {
      onInteract?: () => void;
      onToggleScanner?: () => void;
      onActivateSprite?: () => void;
      onToggleFlashlight?: (on: boolean) => void;
      onPointerLockChange?: (locked: boolean) => void;
    },
  ) {
    this.onInteract = callbacks.onInteract;
    this.onToggleScanner = callbacks.onToggleScanner;
    this.onActivateSprite = callbacks.onActivateSprite;
    this.onToggleFlashlight = callbacks.onToggleFlashlight;
    this.onPointerLockChange = callbacks.onPointerLockChange;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  requestPointerLock(): void {
    if (document.pointerLockElement !== this.domElement) {
      this.domElement.requestPointerLock?.();
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }
  }

  private handlePointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.domElement;
    if (!this.locked) {
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.keys.clear();
    }
    this.onPointerLockChange?.(this.locked);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Tab' || e.code === 'KeyI') {
      e.preventDefault();
      this.onToggleScanner?.();
      return;
    }

    if (!this.locked) return;

    this.keys.add(e.code);
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.jumpQueued = true;
    }
    if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat) {
      e.preventDefault();
      this.slideQueued = true;
    }
    if (e.code === 'KeyE' && !e.repeat) {
      this.onInteract?.();
    }
    if (e.code === 'KeyQ' && !e.repeat) {
      this.onActivateSprite?.();
    }
    if (e.code === 'KeyL' && !e.repeat) {
      this.flashlightOn = !this.flashlightOn;
      this.onToggleFlashlight?.(this.flashlightOn);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.locked) return;
    const sens = this.mouseRightDown ? 0.0014 : 0.0022;
    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -0.75, 0.72);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.locked) return;
    if (e.button === 0) this.mouseLeftDown = true;
    if (e.button === 2) this.mouseRightDown = true;
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
  };

  sampleInput(): LocalInputSnapshot {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    const jump = this.jumpQueued;
    const slide = this.slideQueued;
    this.jumpQueued = false;
    this.slideQueued = false;
    this.ads = this.mouseRightDown;

    return {
      moveX,
      moveZ,
      yaw: this.yaw,
      pitch: this.pitch,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jump,
      slide,
      ads: this.mouseRightDown,
      firing: this.mouseLeftDown && this.locked,
    };
  }

  predictStep(map: BackroomsMap, input: LocalInputSnapshot, dtSec: number, stamina: number): void {
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const fwdX = -sin;
    const fwdZ = -cos;
    const rightX = cos;
    const rightZ = -sin;

    let worldDx = rightX * input.moveX + fwdX * input.moveZ;
    let worldDz = rightZ * input.moveX + fwdZ * input.moveZ;
    const mag = Math.hypot(worldDx, worldDz);
    if (mag > 1) {
      worldDx /= mag;
      worldDz /= mag;
    }

    const now = Date.now();

    // Slide Zero Build (C / Ctrl no chão enquanto se move)
    if (
      input.slide &&
      this.isGrounded &&
      now > this.slideUntil &&
      now > this.slideCooldownUntil &&
      stamina >= 18 &&
      mag > 0.1
    ) {
      this.slideUntil = now + GAME_CONSTANTS.SLIDE_DURATION_MS;
      this.slideCooldownUntil = now + GAME_CONSTANTS.SLIDE_COOLDOWN_MS;
      this.slideDirX = worldDx;
      this.slideDirZ = worldDz;
    }

    // Pulo Zero Build (Space — pode cancelar o slide com impulso!)
    if (input.jump && this.isGrounded) {
      this.vy = GAME_CONSTANTS.JUMP_VELOCITY;
      this.isGrounded = false;
      this.slideUntil = 0;
    }

    const sliding = now < this.slideUntil && this.isGrounded;
    this.isSliding = sliding;

    let speed: number = GAME_CONSTANTS.WALK_SPEED;
    if (sliding) {
      const remainingRatio = Math.max(
        0.35,
        (this.slideUntil - now) / GAME_CONSTANTS.SLIDE_DURATION_MS,
      );
      speed = GAME_CONSTANTS.SLIDE_SPEED * remainingRatio;
      worldDx = this.slideDirX;
      worldDz = this.slideDirZ;
    } else if (input.sprint && stamina > 2 && mag > 0.1) {
      speed = GAME_CONSTANTS.SPRINT_SPEED;
    }

    // Gravidade e salto
    if (!this.isGrounded || this.vy > 0) {
      this.vy += GAME_CONSTANTS.GRAVITY * dtSec;
      this.y += this.vy * dtSec;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.isGrounded = true;
      }
    }

    const next = resolveCircleGridCollision(
      map,
      this.x + worldDx * speed * dtSec,
      this.z + worldDz * speed * dtSec,
      GAME_CONSTANTS.PLAYER_RADIUS,
    );
    this.x = next.x;
    this.z = next.z;
  }

  /**
   * Câmera 3ª pessoa over-the-shoulder Zero Build com:
   * - Abaixamento suave durante o Slide (C / Ctrl)
   * - Acompanhamento vertical no Pulo (Space)
   * - FOV dinâmico no Slide/Sprint/ADS
   * - Spring-arm triplo anti-parede
   */
  updateOverShoulderCamera(camera: THREE.PerspectiveCamera, map: BackroomsMap): void {
    const targetFov = this.ads ? 50 : this.isSliding ? 80 : 70;
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.18);
    camera.updateProjectionMatrix();

    const desiredShoulderY = (this.isSliding ? 0.92 : 1.52) + this.y;
    this.smoothCamHeight = THREE.MathUtils.lerp(this.smoothCamHeight, desiredShoulderY, 0.22);

    const rightOffset = this.ads ? 0.48 : 0.64;
    const backOffset = this.ads ? 1.65 : this.isSliding ? 3.1 : 2.75;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    const lookDir = new THREE.Vector3(-sinY * cosP, sinP, -cosY * cosP).normalize();
    const rightVec = new THREE.Vector3(cosY, 0, -sinY).normalize();

    const anchor = new THREE.Vector3(this.x, this.smoothCamHeight, this.z).addScaledVector(
      rightVec,
      rightOffset,
    );

    const shoulderCheck = castRayGrid(
      map,
      this.x,
      this.z,
      rightVec.x,
      rightVec.z,
      rightOffset + 0.25,
      0.15,
    );
    if (shoulderCheck.hit) {
      anchor.x = this.x + rightVec.x * Math.max(0, shoulderCheck.distance - 0.25);
      anchor.z = this.z + rightVec.z * Math.max(0, shoulderCheck.distance - 0.25);
    }

    const backDirX = -lookDir.x;
    const backDirZ = -lookDir.z;
    const backLen2D = Math.hypot(backDirX, backDirZ) || 1;
    const desiredBack2D = backOffset * cosP;

    const dir2x = backDirX / backLen2D;
    const dir2z = backDirZ / backLen2D;
    const sideX = -dir2z;
    const sideZ = dir2x;
    let minWallDist = desiredBack2D + 0.45;
    for (const spread of [-0.26, 0, 0.26]) {
      const r = castRayGrid(
        map,
        anchor.x + sideX * spread,
        anchor.z + sideZ * spread,
        dir2x,
        dir2z,
        desiredBack2D + 0.45,
        0.1,
      );
      if (r.hit && r.distance < minWallDist) {
        minWallDist = r.distance;
      }
    }

    const hitAny = minWallDist < desiredBack2D + 0.45;
    const safeBack = hitAny
      ? Math.max(0.55, (minWallDist - 0.38) / Math.max(0.25, cosP))
      : backOffset;

    const camPos = anchor.clone().addScaledVector(lookDir, -safeBack);
    camPos.y = THREE.MathUtils.clamp(camPos.y, 0.45, GAME_CONSTANTS.WALL_HEIGHT - 0.38);

    camera.position.copy(camPos);
    const lookTarget = anchor.clone().addScaledVector(lookDir, 18);
    camera.lookAt(lookTarget);
  }

  dispose(): void {
    this.exitPointerLock();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }
}
