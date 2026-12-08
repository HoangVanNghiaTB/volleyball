import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/render/camera.js';
import { COURT } from '../src/config.js';

const at = (x, z, y = 0) => new THREE.Vector3(x, y, z);

// Chạy đủ lâu cho camera tới nơi
function settle(player, options) {
  const view = createCamera();
  view.resize(1600, 900);
  for (let i = 0; i < 240; i++) view.update(player, 1 / 60, options);
  return view.camera;
}

test('lúc đánh qua lại bóng ở đâu trên sân camera cũng thấy', () => {
  const half = COURT.width / 2;
  const end = COURT.length / 2;
  for (const player of [at(0, 0.6), at(-half, end), at(half, end / 2)]) {
    for (const x of [-half, 0, half]) {
      for (const z of [-end, -1, 1, end]) {
        for (const y of [0.3, 2, 4]) {
          const ball = at(x, z, y);
          const seen = ball.clone().project(settle(player, { ball }));
          const where = `người (${player.x}, ${player.z}) bóng (${x}, ${y}, ${z})`;
          assert.ok(Math.abs(seen.x) <= 1 && Math.abs(seen.y) <= 1 && seen.z < 1, where);
        }
      }
    }
  }
});

test('camera quay theo bóng; lúc phát thì không', () => {
  const player = at(0, COURT.length / 2);
  const facing = (options) => settle(player, options).getWorldDirection(new THREE.Vector3()).x;
  const left = at(-3, -3, 2);
  const right = at(3, -3, 2);
  assert.ok(facing({ ball: left }) < -0.05);
  assert.ok(facing({ ball: right }) > 0.05);
  assert.ok(Math.abs(facing({ ball: right, serving: true, tossing: true })) < 1e-6);
});
