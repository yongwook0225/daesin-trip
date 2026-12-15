import * as THREE from 'three';
import type { City, Spot } from '../data/types';
import { spotStreet } from '../utils/street';
import type { SkyPhase } from '../utils/timeAndSound';
import type { World } from './engine';
import { LampPool, PALETTE3D, addAtmosphere } from './kit';
import { Crowd } from './people';
import { buildStreet } from './streetWorld';

/** 스팟의 랜드마크가 가장 잘 보이는 자리에서 바라본 풍경 */
export function createPreview({ city, spot, sky }: { city: City; spot: Spot; sky: SkyPhase }): World {
  const palette = PALETTE3D[sky];
  const map = spotStreet(spot, city);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
  const air = addAtmosphere(scene, palette, 40);
  const street = buildStreet(map, city, palette, city.spots.indexOf(spot) + 1);
  street.markers.forEach((m) => (m.visible = false));
  scene.add(street.group);
  const crowd = new Crowd(map, 12, 9, city.currency.code === 'THB');
  scene.add(crowd.group);
  const lamps = new LampPool(scene, street.kit.lamps, palette.lit);

  const { half, length } = map;
  const zone = map.zone!;
  const mid = zone.z - zone.depth / 2;
  const view: { eye: [number, number, number]; look: [number, number, number] } =
    zone.scene === 'canal'
      ? { eye: [half - 1, 2.6, mid + 4], look: [-half - 9, 5.2, zone.z - zone.depth] }
      : zone.scene === 'chedi'
        ? { eye: [half - 1.5, 2.2, mid + 11], look: [-half - 13, 6.5, mid - 2] }
        : zone.at === 'left'
          ? { eye: [half - 0.8, 2.4, zone.z + 2], look: [-half - 8, 2.8, mid - 3] }
          : zone.at === 'hall'
            ? { eye: [half - 3, 3.2, 1], look: [-half, 3, -18] }
            : zone.at === 'end'
              ? { eye: [half * 0.35, 1.9, -length + 12], look: [0, zone.scene === 'prang' ? 17 : 21, zone.z - zone.depth + 12] }
              : { eye: [half * 0.4, 2.3, zone.z + 12], look: [0, 4.4, mid] };
  const focus = new THREE.Vector3(...view.look);
  const ground = new THREE.Vector3(view.eye[0], 0, view.eye[2] - 10);

  return {
    scene,
    camera,
    update(dt, time) {
      camera.position.set(view.eye[0] + Math.sin(time * 0.22) * Math.min(1.6, half * 0.22), view.eye[1] + Math.sin(time * 0.31) * 0.2, view.eye[2]);
      // 세로로 긴 창에서는 화각을 넓혀 탑 끝까지 담는다.
      camera.fov = camera.aspect < 1 ? 64 : 52;
      camera.updateProjectionMatrix();
      camera.lookAt(focus);
      street.animate.forEach((fn) => fn(time));
      crowd.update(dt, camera.position);
      air.follow(camera, ground);
      lamps.update(ground, dt);
    },
  };
}
