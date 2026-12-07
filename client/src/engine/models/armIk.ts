import * as THREE from 'three';

export class TwoBoneArmIK {
  private shoulderPos = new THREE.Vector3();
  private elbowRestPos = new THREE.Vector3();
  private handRestPos = new THREE.Vector3();
  private targetVec = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private bendDir = new THREE.Vector3();
  private elbowPos = new THREE.Vector3();
  private wristTarget = new THREE.Vector3();

  private uX = new THREE.Vector3();
  private uY = new THREE.Vector3();
  private uZ = new THREE.Vector3();
  private fX = new THREE.Vector3();
  private fY = new THREE.Vector3();
  private hX = new THREE.Vector3();
  private hY = new THREE.Vector3();
  private hZ = new THREE.Vector3();

  private basisMat = new THREE.Matrix4();
  private worldQuat = new THREE.Quaternion();
  private parentWorldQuat = new THREE.Quaternion();
  private upperWorldQuat = new THREE.Quaternion();
  private lowerWorldQuat = new THREE.Quaternion();

  solve(
    upper: THREE.Object3D,
    lower: THREE.Object3D,
    hand: THREE.Object3D,
    isRight: boolean,
    palmTargetWorld: THREE.Vector3,
    poleWorld: THREE.Vector3,
    handYWorld: THREE.Vector3,
    handZWorld: THREE.Vector3,
    palmForwardOffset = 0.088,
    palmNormalOffset = 0.018,
  ): void {
    upper.getWorldPosition(this.shoulderPos);
    lower.getWorldPosition(this.elbowRestPos);
    hand.getWorldPosition(this.handRestPos);

    const len1 = Math.max(0.05, this.shoulderPos.distanceTo(this.elbowRestPos));
    const len2 = Math.max(0.05, this.elbowRestPos.distanceTo(this.handRestPos));

    this.hY.copy(handYWorld).normalize();
    this.hZ.copy(handZWorld).addScaledVector(this.hY, -handZWorld.dot(this.hY));
    if (this.hZ.lengthSq() < 1e-6) {
      this.hZ.set(0, 1, 0);
    } else {
      this.hZ.normalize();
    }
    this.hX.crossVectors(this.hY, this.hZ).normalize();

    this.wristTarget
      .copy(palmTargetWorld)
      .addScaledVector(this.hY, -palmForwardOffset)
      .addScaledVector(this.hZ, palmNormalOffset);

    this.targetVec.subVectors(this.wristTarget, this.shoulderPos);
    const rawDist = this.targetVec.length();
    if (rawDist < 1e-4) return;

    const minReach = Math.abs(len1 - len2) + 0.025;
    const maxReach = len1 + len2 - 0.008;
    const dist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
    this.dir.copy(this.targetVec).divideScalar(rawDist);

    this.bendDir.subVectors(poleWorld, this.shoulderPos);
    this.bendDir.addScaledVector(this.dir, -this.bendDir.dot(this.dir));
    if (this.bendDir.lengthSq() < 1e-6) {
      this.bendDir.set(isRight ? 1 : -1, -1, 0.3).normalize();
      this.bendDir.addScaledVector(this.dir, -this.bendDir.dot(this.dir));
    }
    this.bendDir.normalize();

    const cosA = THREE.MathUtils.clamp(
      (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
      -1,
      1,
    );
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    this.elbowPos
      .copy(this.shoulderPos)
      .addScaledVector(this.dir, len1 * cosA)
      .addScaledVector(this.bendDir, len1 * sinA);

    this.uY.subVectors(this.elbowPos, this.shoulderPos).normalize();
    this.uX.copy(this.bendDir);
    if (!isRight) this.uX.negate();
    this.uX.addScaledVector(this.uY, -this.uX.dot(this.uY));
    if (this.uX.lengthSq() < 1e-6) {
      this.uX.set(0, 0, isRight ? 1 : -1);
    } else {
      this.uX.normalize();
    }
    this.uZ.crossVectors(this.uX, this.uY).normalize();
    this.uX.crossVectors(this.uY, this.uZ).normalize();

    this.basisMat.makeBasis(this.uX, this.uY, this.uZ);
    this.upperWorldQuat.setFromRotationMatrix(this.basisMat);

    if (upper.parent) {
      upper.parent.getWorldQuaternion(this.parentWorldQuat);
      upper.quaternion.copy(this.parentWorldQuat).invert().multiply(this.upperWorldQuat);
    } else {
      upper.quaternion.copy(this.upperWorldQuat);
    }

    this.fY.subVectors(this.wristTarget, this.elbowPos);
    if (this.fY.lengthSq() < 1e-6) {
      this.fY.copy(this.uY);
    } else {
      this.fY.normalize();
    }
    this.fX.crossVectors(this.fY, this.uZ).normalize();
    this.basisMat.makeBasis(this.fX, this.fY, this.uZ);
    this.lowerWorldQuat.setFromRotationMatrix(this.basisMat);

    lower.quaternion.copy(this.upperWorldQuat).invert().multiply(this.lowerWorldQuat);

    this.basisMat.makeBasis(this.hX, this.hY, this.hZ);
    this.worldQuat.setFromRotationMatrix(this.basisMat);
    hand.quaternion.copy(this.lowerWorldQuat).invert().multiply(this.worldQuat);
  }
}
