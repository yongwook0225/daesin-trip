import * as THREE from 'three';
import type { City } from '../data/types';
import type { SkyPhase } from '../utils/timeAndSound';
import { farCity } from './buildings';
import type { World } from './engine';
import { Kit, PALETTE3D, addAtmosphere, rng } from './kit';
import { airplane, landingGear } from './landmarks';
import { Orbit } from './orbit';

const CRUISE = 170;
const CLOUD_LEVEL = 105;
const ROUTE = 5200;
const FIELD = 1500;

/** 이륙해서 구름을 뚫고 올라가 목적지 활주로에 내려앉는 비행. progress는 0~1. */
export function createFlight({ city, sky, progress }: { city: City; sky: SkyPhase; progress: () => number }): World {
  const palette = { ...PALETTE3D[sky], fogNear: 260, fogFar: 1300 };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2600);
  const air = addAtmosphere(scene, palette, 34);
  const r = rng(city.id.length * 17 + 4);

  const body = new Kit(palette);
  airplane(body, 0, -3.6, 0, Math.PI, '#ffc61a', false);
  const plane = body.build();
  scene.add(plane);
  const wheels = new Kit(palette);
  wheels.at(0, -3.6, 0, Math.PI, () => landingGear(wheels));
  const gear = wheels.build();
  plane.add(gear);
  if (palette.lit) {
    const belly = new THREE.PointLight('#dfe8ff', 500, 60, 1.5);
    belly.position.set(18, 12, 8);
    plane.add(belly);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff4a3a', toneMapped: false }));
  beacon.position.set(0, 2.2, 1);
  plane.add(beacon);
  const tips = [-1, 1].map((s) => {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? '#ff5a4a' : '#5aff9a', toneMapped: false }));
    tip.position.set(s * 14.8, 0.1, 4.6);
    plane.add(tip);
    return tip;
  });

  /* 출발 공항과 도착 공항의 땅, 그 사이는 바다 */
  const land = new THREE.Group();
  scene.add(land);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: palette.lit ? '#15294d' : '#3c86ad', roughness: 0.5 }));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);
  for (const [z, seed] of [[0, 3], [-ROUTE, 8]]) {
    const k = new Kit(palette);
    const rr = rng(seed);
    k.cyl(0, -6, 0, FIELD * 0.62, FIELD * 0.66, 6.2, palette.lit ? '#2c4238' : '#7fa869', 28);
    k.box(0, 0.2, 0, 60, 0.12, 620, '#5d636b');
    for (let i = -12; i <= 12; i++) k.box(0, 0.34, i * 24, 1.6, 0.03, 12, '#f0f1ec');
    for (const s of [-1, 1]) {
      k.box(s * 28, 0.34, 0, 0.8, 0.03, 610, '#f0f1ec');
      for (let i = -14; i <= 14; i++) k.box(s * 31, 0.2, i * 21, 0.8, 0.7, 0.8, '#ffe9a8', palette.lit ? 'glow' : 'solid');
    }
    k.box(110, 0, -40, 46, 16, 230, palette.lit ? '#5a657d' : '#dfe4e6');
    k.box(86.8, 3, -40, 0.4, 9, 220, palette.lit ? '#ffdf9e' : '#86aebf', palette.lit ? 'glow' : 'solid');
    k.cyl(90, 0, 120, 4, 6, 44, '#cfd6da', 12);
    k.cyl(90, 44, 120, 10, 7, 8, palette.lit ? '#ffe9b8' : '#7fa9bd', 12, palette.lit ? 'glow' : 'solid');
    for (let i = 0; i < 4; i++) airplane(k, 70, 0.2, -120 + i * 46, -Math.PI / 2, ['#ffc61a', '#c8321f', '#24479e', '#0b7a5c'][i]);
    farCity(k, rr, 0, 0, 260, 800, 190, 62, (x, zz) => Math.abs(x) > 140 || Math.abs(zz) > 420);
    for (let i = 0; i < 90; i++) {
      const a = rr() * Math.PI * 2;
      const d = 160 + rr() * 640;
      const [x, zz] = [Math.cos(a) * d, Math.sin(a) * d];
      if (Math.abs(x) < 70 || (x > 0 && x < 148 && zz > -175 && zz < 140)) continue; // 활주로와 터미널 자리
      k.ball(x, 3, zz, 7 + rr() * 6, palette.lit ? '#264b3b' : '#5c9457', [1, 0.7, 1], 'solid', true);
    }
    const g = k.build();
    g.position.z = z;
    land.add(g);
  }

  /* 구름바다 */
  const puff = new THREE.IcosahedronGeometry(1, 2);
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: palette.cloud, roughness: 1, emissive: palette.cloud, emissiveIntensity: sky === 'night' ? 0.15 : 0.32, transparent: true, opacity: 0.94 });
  const SPAN = 1700;
  const clouds: { mesh: THREE.InstancedMesh; offset: number }[] = [];
  for (let n = 0; n < 6; n++) {
    const mesh = new THREE.InstancedMesh(puff, cloudMaterial, 90);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 90; i += 5) {
      const x = (r() - 0.5) * 1300;
      const z = (r() - 0.5) * (SPAN / 6);
      const y = (r() - 0.5) * 34;
      const s = 14 + r() * 26;
      for (let j = 0; j < 5; j++) {
        m.compose(
          new THREE.Vector3(x + (j - 2) * s * 0.75, y + r() * s * 0.2, z + (r() - 0.5) * s * 0.8),
          new THREE.Quaternion(),
          new THREE.Vector3(s * (0.9 - Math.abs(j - 2) * 0.15), s * (0.44 - Math.abs(j - 2) * 0.07), s * 0.8),
        );
        mesh.setMatrixAt(i + j, m);
      }
    }
    mesh.frustumCulled = false;
    scene.add(mesh);
    clouds.push({ mesh, offset: (n * SPAN) / 6 });
  }

  const orbit = new Orbit({ yaw: 0.9, pitch: 0.15, distance: 42, minPitch: -0.25 }, 1.4);
  const origin = new THREE.Vector3();
  const height = (p: number) => {
    const up = THREE.MathUtils.smoothstep(p, 0.045, 0.24);
    const down = 1 - THREE.MathUtils.smoothstep(p, 0.74, 0.965);
    return Math.min(up, down);
  };
  let drift = 0;

  return {
    scene,
    camera,
    attach: orbit.attach,
    update(dt, time) {
      const p = THREE.MathUtils.clamp(progress(), 0, 1);
      const h = height(p) * CRUISE;
      const slope = (height(Math.min(1, p + 0.012)) - height(Math.max(0, p - 0.012))) / 0.024;
      const traveled = THREE.MathUtils.smoothstep(p, 0, 1) * ROUTE;
      land.position.set(0, -h - 3.9, traveled);
      land.visible = h < CRUISE * 0.97;
      sea.position.y = -h - 6;

      plane.rotation.x = THREE.MathUtils.clamp(slope * 0.032, -0.14, 0.24);
      plane.rotation.z = Math.sin(time * 0.35) * 0.05 * Math.min(1, h / 40);
      plane.position.y = Math.sin(time * 0.9) * 0.35 * Math.min(1, h / 40);
      // 바퀴는 떠오르면 접고 내리기 전에 편다.
      gear.visible = h < 55;
      gear.position.y = Math.min(2.4, Math.max(0, (h - 25) * 0.08));
      beacon.visible = time % 1.2 < 0.16;
      tips.forEach((t) => (t.visible = time % 1 < 0.75));

      drift += dt * (30 + 70 * Math.min(1, h / CRUISE));
      for (const c of clouds) {
        c.mesh.position.set(0, CLOUD_LEVEL - h, ((c.offset + drift) % SPAN) - SPAN * 0.62);
        c.mesh.visible = h > 4;
      }
      orbit.update(camera, origin, dt, time);
      camera.position.y = Math.max(-h - 1.2, camera.position.y);
      air.follow(camera, origin);
    },
  };
}
