// Hiệu ứng ngắn: vòng nổ khi chạm bóng, vòng xoáy quanh bóng xoáy, bụi chân
import * as THREE from 'three';
import { BALL } from '../config.js';

const material = (color) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide });

export function createEffects() {
  const group = new THREE.Group();
  const live = []; // { mesh, age, life, grow, opacity, rise, face }

  const ringGeometry = new THREE.RingGeometry(0.8, 1, 32);
  const sparkGeometry = new THREE.RingGeometry(1.15, 1.5, 12, 1, 0, Math.PI / 5);
  const puffGeometry = new THREE.SphereGeometry(1, 8, 6);

  function add(geometry, color, position, options) {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.copy(position);
    group.add(mesh);
    live.push({ mesh, age: 0, life: 0.25, grow: [0.1, 0.4], opacity: 0.9, rise: 0, face: false, ...options });
    return mesh;
  }

  // Vòng xoáy: hai cung quay quanh bóng
  const swirl = new THREE.Group();
  const arc = new THREE.RingGeometry(BALL.radius * 1.5, BALL.radius * 2.1, 20, 1, 0, Math.PI * 0.7);
  for (const [color, turn] of [[0xffffff, 0], [0xffd54a, Math.PI]]) {
    const mesh = new THREE.Mesh(arc, material(color));
    mesh.rotation.z = turn;
    swirl.add(mesh);
  }
  swirl.visible = false;
  group.add(swirl);
  let angle = 0;

  const point = new THREE.Vector3();

  return {
    group,
    // strong: cú đập, phát, chắn
    hit(at, strong = false) {
      point.set(at.x, at.y, at.z);
      add(ringGeometry, 0xffffff, point, { grow: [0.12, strong ? 0.75 : 0.4], face: true });
      if (!strong) return;
      for (let i = 0; i < 6; i++) {
        const spark = add(sparkGeometry, 0xffd54a, point, { grow: [0.15, 0.5], life: 0.22, face: true });
        spark.userData.turn = (i / 6) * Math.PI * 2;
      }
    },
    dust(position, size = 1) {
      for (let i = 0; i < 3; i++) {
        point.set(position.x + (Math.random() - 0.5) * 0.4, 0.08, position.z + (Math.random() - 0.5) * 0.4);
        add(puffGeometry, 0xe8e2d0, point, {
          grow: [0.05 * size, 0.14 * size], life: 0.4, opacity: 0.6, rise: 0.35,
        });
      }
    },
    clear() {
      for (const { mesh } of live) {
        group.remove(mesh);
        mesh.material.dispose();
      }
      live.length = 0;
      swirl.visible = false;
    },
    // spinning: vị trí bóng đang xoáy hoặc null
    update(dt, camera, spinning) {
      for (let i = live.length - 1; i >= 0; i--) {
        const item = live[i];
        item.age += dt;
        const t = item.age / item.life;
        if (t >= 1) {
          group.remove(item.mesh);
          item.mesh.material.dispose();
          live.splice(i, 1);
          continue;
        }
        item.mesh.scale.setScalar(THREE.MathUtils.lerp(item.grow[0], item.grow[1], t));
        item.mesh.material.opacity = item.opacity * (1 - t);
        item.mesh.position.y += item.rise * dt;
        if (item.face) {
          item.mesh.quaternion.copy(camera.quaternion);
          item.mesh.rotateZ(item.mesh.userData.turn ?? 0);
        }
      }
      swirl.visible = Boolean(spinning);
      if (spinning) {
        angle += dt * 18;
        swirl.position.copy(spinning);
        swirl.quaternion.copy(camera.quaternion);
        swirl.rotateZ(angle);
      }
    },
  };
}
