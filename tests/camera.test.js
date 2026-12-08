import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/render/camera.js';
import { COURT, CAMERA } from '../src/config.js';

const at = (x, z, y = 0) => new THREE.Vector3(x, y, z);

function inFrame(camera, spot) {
  return [0, CAMERA.mates.tall].every((up) => {
    const p = spot.clone().setY(spot.y + up).applyMatrix4(camera.matrixWorldInverse);
    if (p.z > -camera.near) return false;
    p.applyMatrix4(camera.projectionMatrix);
    return Math.abs(p.x) <= 0.92 && Math.abs(p.y) <= 0.92;
  });
}

test('camera luôn thấy đồng đội ở mọi chỗ trên sân', () => {
  const half = COURT.width / 2;
  const end = COURT.length / 2;
  const spots = [];
  for (const x of [-half, 0, half]) for (const z of [0.6, end / 2, end]) spots.push([x, z]);

  for (const aspect of [1, 16 / 9]) {
    for (const [px, pz] of spots) {
      for (const [mx, mz] of spots) {
        // đứng, nhảy đập
        for (const jump of [0, 1]) {
          const view = createCamera();
          view.resize(aspect * 900, 900);
          const mate = at(mx, mz);
          const ball = at(0, 1, 3);
          view.update(at(px, pz), 1 / 60, { ball, mates: [mate] });
          if (jump) {
            view.update(at(px, pz, 1), 1 / 60, { ball, mates: [mate] });
            view.cut();
            view.update(at(px, pz, 1), 1 / 60, { ball, mates: [mate] });
          }
          assert.ok(inFrame(view.camera, mate), `người (${px}, ${pz}) đồng đội (${mx}, ${mz}) nhảy ${jump}`);
        }
      }
    }
  }
});

test('đồng đội đã trong hình thì camera giữ nguyên góc', () => {
  const player = at(0, COURT.length / 2);
  const alone = createCamera();
  const paired = createCamera();
  alone.update(player, 1 / 60);
  paired.update(player, 1 / 60, { mates: [at(1, 2)] });
  assert.ok(alone.camera.position.distanceTo(paired.camera.position) < 1e-6);
});
