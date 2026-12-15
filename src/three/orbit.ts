import * as THREE from 'three';

/** 끌어서 둘러보는 카메라. 손을 떼면 천천히 처음 각도로 돌아온다. */
export class Orbit {
  yaw: number;
  pitch: number;
  private idle = 9;

  constructor(private home: { yaw: number; pitch: number; distance: number; minPitch?: number }, private aspectFit = 1.5) {
    this.yaw = home.yaw;
    this.pitch = home.pitch;
  }

  update(camera: THREE.PerspectiveCamera, target: THREE.Vector3, dt: number, time: number) {
    this.idle += dt;
    if (this.idle > 3) {
      const yaw = this.home.yaw + Math.sin(time * 0.16) * 0.16;
      this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * Math.min(1, dt * 0.9);
      this.pitch += (this.home.pitch - this.pitch) * Math.min(1, dt * 0.9);
    }
    // 세로로 긴 화면에서는 물러서서 피사체가 잘리지 않게 한다.
    const distance = this.home.distance * Math.max(1, Math.min(1.7, this.aspectFit / Math.max(camera.aspect, 0.4)));
    camera.position.set(
      target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * distance,
      target.y + Math.sin(this.pitch) * distance,
      target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * distance,
    );
    camera.lookAt(target);
  }

  attach = (stage: HTMLElement) => {
    let held: number | null = null;
    let [x, y] = [0, 0];
    const down = (e: PointerEvent) => {
      if (e.target !== stage.querySelector('canvas')) return;
      held = e.pointerId;
      [x, y] = [e.clientX, e.clientY];
      stage.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== held) return;
      this.yaw -= (e.clientX - x) * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - y) * 0.004, this.home.minPitch ?? 0.03, 1.2);
      [x, y] = [e.clientX, e.clientY];
      this.idle = 0;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === held) held = null;
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    return () => {
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up);
      stage.removeEventListener('pointercancel', up);
    };
  };
}
