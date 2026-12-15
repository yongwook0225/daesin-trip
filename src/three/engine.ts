import * as THREE from 'three';
import { disposeTree } from './kit';

/** 무대에 올릴 수 있는 장면 하나 */
export interface World {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (dt: number, time: number) => void;
  /** 입력을 연결한다. 반환값은 연결을 끊는 함수다. */
  attach?: (stage: HTMLElement) => () => void;
  dispose?: () => void;
}

let shared: THREE.WebGLRenderer | null = null;

/**
 * 화면이 바뀔 때마다 WebGL 컨텍스트를 새로 만들면 브라우저 한도에 걸리므로 렌더러 하나를 돌려 쓴다.
 * WebGL을 쓸 수 없으면 null을 돌려준다.
 */
function renderer(): THREE.WebGLRenderer | null {
  if (shared) return shared;
  try {
    shared = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  configure(shared);
  shared.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
  return shared;
}

function configure(r: THREE.WebGLRenderer) {
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.12;
}

export function disposeWorld(world: World) {
  world.dispose?.();
  disposeTree(world.scene);
}

/** 장면을 container에 띄우고 매 프레임 그린다. WebGL이 없으면 false. */
export function mount(container: HTMLElement, world: World): (() => void) | false {
  const r = renderer();
  if (!r) return false;
  container.prepend(r.domElement);

  let ratio = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    r.setPixelRatio(ratio);
    r.setSize(w, h, false);
    world.camera.aspect = w / h;
    world.camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const detach = world.attach?.(container);

  let frame = 0;
  let previous = performance.now();
  let time = 0;
  let slow = 0;
  const tick = (now: number) => {
    const raw = (now - previous) / 1000;
    const dt = Math.min(0.05, raw);
    previous = now;
    time += dt;
    world.update(dt, time);
    r.render(world.scene, world.camera);
    // 계속 느리면 해상도부터 낮춘다.
    slow = raw > 0.03 && raw < 0.5 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 45 && ratio > 0.75) {
      ratio = Math.max(0.75, ratio * 0.75);
      slow = 0;
      resize();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    detach?.();
    if (r.domElement.parentElement === container) r.domElement.remove();
    disposeWorld(world);
    r.renderLists.dispose();
  };
}

let stills: THREE.WebGLRenderer | null = null;
const cache = new Map<string, string>();

/** 장면을 한 장의 그림으로 굽는다. 여행기 표지처럼 멈춰 있는 그림에 쓴다. */
export function still(id: string, make: () => World, width = 1200, height = 640): string | null {
  const found = cache.get(id);
  if (found) return found;
  try {
    if (!stills) {
      stills = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      configure(stills);
      stills.setPixelRatio(1);
    }
  } catch {
    return null;
  }
  const world = make();
  stills.setSize(width, height, false);
  world.camera.aspect = width / height;
  world.camera.updateProjectionMatrix();
  world.update(0.016, 3);
  stills.render(world.scene, world.camera);
  const url = stills.domElement.toDataURL('image/jpeg', 0.88);
  disposeWorld(world);
  cache.set(id, url);
  return url;
}
