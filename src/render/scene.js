import * as THREE from 'three';
import { createVenue, createSky, THEMES } from './venue.js';

export function createScene() {
  const scene = new THREE.Scene();

  // Sáng đều, một nguồn chính tạo nấc sáng tối kiểu hoạt hình.
  // Bóng dưới chân là hình tròn vẽ riêng, không dùng bóng đổ thật.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9488, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(5, 12, 8);
  scene.add(sun);

  const built = new Map(); // dựng mỗi khung cảnh một lần
  let current = null;

  scene.setTheme = (name) => {
    const theme = THEMES[name] ? name : 'park';
    if (current?.name === theme) return;
    if (current) scene.remove(current.group);
    if (!built.has(theme)) built.set(theme, { name: theme, group: createVenue(theme), sky: createSky(theme) });
    current = built.get(theme);
    scene.background = current.sky;
    scene.add(current.group);
  };

  return scene;
}
