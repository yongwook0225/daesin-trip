import * as THREE from 'three';
import type { City } from '../data/types';
import { canStand, isOpen, move, nearestOpen, nearestPlace, routeTo, type Point, type StreetMap, type StreetPlace } from '../utils/street';
import type { SkyPhase } from '../utils/timeAndSound';
import type { World } from './engine';
import { LampPool, PALETTE3D, addAtmosphere } from './kit';
import { Crowd, FLOOR, Person, TRAVELER } from './people';
import { buildStreet } from './streetWorld';

const WALK = 4.6;
const RUN = 8;

export interface WalkEvents {
  onNear: (place: StreetPlace | null) => void;
  onInteract: (place: StreetPlace) => void;
  onRest: (p: Point) => void;
  onProgress: (ratio: number) => void;
  onEnd: () => void;
  onStep: () => void;
  onFirstMove: () => void;
  /** 서 있다가 걷기 시작할 때마다 */
  onWalk: () => void;
}

export interface WalkOptions {
  map: StreetMap;
  city: City;
  sky: SkyPhase;
  seed: number;
  start: Point | null;
  doneIds: string[];
  /** 항상 최신 콜백을 읽는다. */
  events: () => Partial<WalkEvents>;
}

export interface WalkWorld extends World {
  walkTo: (placeId: string) => void;
  setDone: (ids: string[]) => void;
  /** 기쁠 때 두 팔을 번쩍 든다 */
  cheer: () => void;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 3인칭으로 거리를 걷는 장면 */
export function createWalk({ map, city, sky, seed, start, doneIds, events }: WalkOptions): WalkWorld {
  const palette = PALETTE3D[sky];
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
  const air = addAtmosphere(scene, palette, 26);
  const street = buildStreet(map, city, palette, seed);
  scene.add(street.group);
  const lamps = new LampPool(scene, street.kit.lamps, palette.lit);

  const traveler = new Person(TRAVELER);
  scene.add(traveler.root);
  const crowd = new Crowd(map, Math.min(18, Math.round(map.length / (map.theme === 'alley' ? 9 : 5.5))), seed + 5, city.currency.code === 'THB');
  scene.add(crowd.group);

  // 서 있던 자리가 막혀 있으면 가장 가까운 빈자리에서 시작한다.
  let p: Point = start ? nearestOpen(map, start) : { ...map.start };
  let facing = Math.PI;
  let yaw = 0;
  let pitch = map.theme === 'alley' ? 0.16 : 0.2;
  let distance = 0;
  let path: Point[] = [];
  let near: StreetPlace | null = null;
  let moving = false;
  let moved = start !== null;
  let ended = false;
  let sinceLook = 9;
  let stepClock = 0;
  let saveClock = 0;
  let cheerClock = 0;
  let stuck = 0;
  const keys = new Set<string>();
  const stick = { x: 0, y: 0, active: false };
  const focus = new THREE.Vector3();
  const eye = new THREE.Vector3();

  // 걸어갈 곳을 바닥에 표시한다.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 28), new THREE.MeshBasicMaterial({ color: '#ffc61a', toneMapped: false, transparent: true }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);

  const setPath = (to: Point) => {
    path = routeTo(map, p, to);
    stuck = 0;
    const last = path[path.length - 1];
    if (last) ring.position.set(last.x, 0.06, last.z);
  };
  const setDone = (ids: string[]) => street.markers.forEach((m, id) => (m.visible = !ids.includes(id)));
  setDone(doneIds);

  /** 카메라가 벽을 뚫지 않는 곳인지 */
  // 넓은 길에서는 길가의 기둥도 비켜 가도록 벽에서 더 떨어진다.
  const margin = map.half > 4 ? 0.75 : 0.22;
  const cameraFits = (x: number, z: number) => (z > 0 && z < 11 && Math.abs(x) < map.half - margin) || isOpen(map, x, z, margin);

  const placeCamera = (dt: number) => {
    focus.set(p.x, map.theme === 'alley' ? 1.5 : 1.7, p.z);
    const want = map.theme === 'alley' ? 4.1 : 5.6;
    const dir = eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let free = want;
    for (let d = 0.4; d <= want; d += 0.2) {
      if (!cameraFits(focus.x + dir.x * d, focus.z + dir.z * d)) {
        free = Math.max(0.9, d - 0.3);
        break;
      }
    }
    // 가까워질 때는 바로, 멀어질 때는 천천히
    distance = distance === 0 || free < distance ? free : distance + (free - distance) * Math.min(1, dt * 3);
    // 벽에 막혀 바짝 붙으면 어깨 너머가 아니라 머리 위에서 내려다본다.
    const squeezed = 1 - Math.min(1, distance / (want * 0.75));
    focus.y += squeezed * 1.3;
    camera.position.copy(focus).addScaledVector(dir, distance);
    camera.position.y = Math.max(0.35, camera.position.y);
    camera.lookAt(focus.x - dir.x * 4, focus.y + 0.35 - dir.y * 1.2 - squeezed * 1.2, focus.z - dir.z * 4);
  };

  const update = (dt: number, time: number) => {
    let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let iy = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    if (stick.active) {
      ix = stick.x;
      iy = -stick.y;
    }
    const strength = Math.min(1, Math.hypot(ix, iy));
    let vx = 0;
    let vz = 0;
    sinceLook += dt;

    if (strength > 0.12) {
      path = [];
      const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN : WALK) * strength;
      const a = Math.atan2(ix, iy) - yaw;
      vx = Math.sin(a) * speed;
      vz = -Math.cos(a) * speed;
      // 옆으로 걸으면 시선도 천천히 따라 돈다.
      if (sinceLook > 0.8) yaw = wrap(yaw - (ix / Math.max(strength, 0.01)) * strength * dt * 1.35);
    } else if (path.length > 0) {
      const goal = path[0];
      const d = Math.hypot(goal.x - p.x, goal.z - p.z);
      if (d < 0.15) path.shift();
      else {
        const speed = Math.min(WALK * 1.35, path.length === 1 ? Math.max(1.4, d * 3.2) : 99);
        vx = ((goal.x - p.x) / d) * speed;
        vz = ((goal.z - p.z) / d) * speed;
        if (d < speed * dt) {
          vx = (goal.x - p.x) / dt;
          vz = (goal.z - p.z) / dt;
        }
        if (sinceLook > 0.8) yaw = wrap(yaw + wrap(Math.atan2(-vx, -vz) - yaw) * Math.min(1, dt * 1.7));
      }
    }

    const before = p;
    if (vx || vz) p = move(map, p, vx * dt, vz * dt);
    const speed = Math.hypot(p.x - before.x, p.z - before.z) / Math.max(dt, 0.001);
    if (path.length > 0) {
      stuck = speed < 0.3 ? stuck + dt : 0;
      if (stuck > 0.6) path = [];
    }
    if (vx || vz) facing += wrap(Math.atan2(vx, vz) - facing) * Math.min(1, dt * 11);

    const isMoving = speed > 0.3;
    if (isMoving) {
      if (!moving) events().onWalk?.();
      if (!moved) {
        moved = true;
        events().onFirstMove?.();
      }
      stepClock += dt * speed;
      if (stepClock > 1.55) {
        stepClock = 0;
        events().onStep?.();
      }
      saveClock += dt;
    }
    if ((moving && !isMoving) || saveClock > 2) {
      saveClock = 0;
      events().onRest?.(p);
    }
    moving = isMoving;
    events().onProgress?.(THREE.MathUtils.clamp((map.start.z - p.z) / (map.start.z + map.length - 2), 0, 1));

    traveler.root.position.set(p.x, FLOOR, p.z);
    traveler.root.rotation.y = facing;
    traveler.animate(dt, speed);
    if (cheerClock > 0) {
      cheerClock -= dt;
      traveler.cheer(Math.min(1, cheerClock * 4, (1.6 - cheerClock) * 6));
    }
    crowd.update(dt, traveler.root.position);

    const found = nearestPlace(map, p);
    if (found !== near) {
      near = found;
      events().onNear?.(near);
    }
    if (!ended && p.z < -map.length + 2) {
      ended = true;
      events().onEnd?.();
    }

    ring.visible = path.length > 0;
    ring.scale.setScalar(1 + Math.sin(time * 6) * 0.12);
    street.animate.forEach((fn) => fn(time));
    placeCamera(dt);
    air.follow(camera, traveler.root.position);
    lamps.update(traveler.root.position, dt);
  };

  /* ---------- 입력 ---------- */

  const ray = new THREE.Raycaster();
  const box = new THREE.Box3();
  const hit = new THREE.Vector3();

  const tap = (stage: HTMLElement, clientX: number, clientY: number) => {
    const rect = stage.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
    let best: StreetPlace | null = null;
    let bestD = Infinity;
    for (const place of map.places) {
      if (place.kind === 'waypoint') continue;
      const [a, b] = [place.x - place.side * 1.8, place.x + place.side * 6];
      box.min.set(Math.min(a, b), 0.6, place.z - place.width / 2);
      box.max.set(Math.max(a, b), 6.4, place.z + place.width / 2);
      const at = ray.ray.intersectBox(box, hit);
      const d = at ? at.distanceTo(camera.position) : Infinity;
      if (d < bestD) [best, bestD] = [place, d];
    }
    const ground = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    const groundD = ground && canStand(map, ground.x, ground.z) ? ground.distanceTo(camera.position) : Infinity;
    if (best && bestD < groundD) {
      if (best === near) events().onInteract?.(best);
      else setPath(best.stand);
    } else if (ground && groundD < 90) setPath({ x: ground.x, z: ground.z });
  };

  const attach = (stage: HTMLElement) => {
    const knob = document.createElement('div');
    const base = document.createElement('div');
    base.className = 'stick-base';
    knob.className = 'stick-knob';
    base.append(knob);
    stage.append(base);

    const pointers = new Map<number, { role: 'stick' | 'look'; x0: number; y0: number; x: number; y: number; at: number; far: boolean }>();
    const onDown = (e: PointerEvent) => {
      if (e.target !== stage.querySelector('canvas') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      stage.setPointerCapture(e.pointerId);
      const rect = stage.getBoundingClientRect();
      const touch = e.pointerType !== 'mouse';
      const left = e.clientX - rect.left < rect.width * 0.5;
      const role = touch && left && ![...pointers.values()].some((q) => q.role === 'stick') ? 'stick' : 'look';
      pointers.set(e.pointerId, { role, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, at: performance.now(), far: false });
    };
    const onMove = (e: PointerEvent) => {
      const q = pointers.get(e.pointerId);
      if (!q) return;
      const [dx, dy] = [e.clientX - q.x, e.clientY - q.y];
      q.x = e.clientX;
      q.y = e.clientY;
      if (!q.far && Math.hypot(q.x - q.x0, q.y - q.y0) < 8) return;
      q.far = true;
      if (q.role === 'look') {
        yaw = wrap(yaw - dx * 0.0052);
        pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -0.5, 1.05);
        sinceLook = 0;
        return;
      }
      const R = 52;
      const [ox, oy] = [q.x - q.x0, q.y - q.y0];
      const len = Math.max(1, Math.hypot(ox, oy) / R);
      Object.assign(stick, { x: ox / R / len, y: oy / R / len, active: true });
      const rect = stage.getBoundingClientRect();
      base.style.transform = `translate(${q.x0 - rect.left}px, ${q.y0 - rect.top}px)`;
      knob.style.transform = `translate(${(ox / len).toFixed(1)}px, ${(oy / len).toFixed(1)}px)`;
      base.dataset.on = 'true';
    };
    const onUp = (e: PointerEvent) => {
      const q = pointers.get(e.pointerId);
      if (!q) return;
      pointers.delete(e.pointerId);
      if (q.role === 'stick') {
        Object.assign(stick, { x: 0, y: 0, active: false });
        base.dataset.on = 'false';
      }
      if (!q.far && e.type === 'pointerup' && performance.now() - q.at < 450) tap(stage, e.clientX, e.clientY);
    };

    const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
    const busy = (e: KeyboardEvent) => document.querySelector('dialog[open]') !== null || ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName);
    const onKey = (e: KeyboardEvent) => {
      if (busy(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (MOVES.includes(e.code)) {
        keys.add(e.code);
        e.preventDefault();
        return;
      }
      const onButton = (e.target as HTMLElement).closest('button, a, summary') !== null;
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !onButton && near) {
        e.preventDefault();
        events().onInteract?.(near);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => void keys.delete(e.code);
    const release = () => keys.clear();

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', release);
    return () => {
      base.remove();
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
    };
  };

  return {
    scene,
    camera,
    update,
    attach,
    setDone,
    walkTo(id) {
      const place = map.places.find((q) => q.id === id);
      if (place) setPath(place.stand);
    },
    cheer: () => void (cheerClock = 1.6),
  };
}
