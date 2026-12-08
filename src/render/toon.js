// Kiểu vẽ hoạt hình: tô màu theo vài nấc sáng tối và viền đen quanh vật.
import * as THREE from 'three';

// Ba nấc sáng
const steps = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
steps.minFilter = THREE.NearestFilter;
steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;

export const toon = (color, options = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps, ...options });

// Viền: vẽ thêm mặt trong của vật, phồng ra theo pháp tuyến
const outlines = new Map();
export function outlineMaterial(thickness = 0.018) {
  if (!outlines.has(thickness)) {
    const material = new THREE.MeshBasicMaterial({ color: 0x15131a, side: THREE.BackSide });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n  transformed += normalize(normal) * ${thickness.toFixed(4)};`,
      );
    };
    material.customProgramCacheKey = () => `outline${thickness}`;
    outlines.set(thickness, material);
  }
  return outlines.get(thickness);
}

export function outline(mesh, thickness) {
  mesh.add(new THREE.Mesh(mesh.geometry, outlineMaterial(thickness)));
  return mesh;
}

// Ảnh vẽ bằng canvas
export function canvasTexture(width, height, draw, repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
}

export const css = (color) => `#${color.toString(16).padStart(6, '0')}`;

// Số ngẫu nhiên có hạt giống, để cảnh nền lần nào cũng giống nhau
export function seeded(seed = 1) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}
