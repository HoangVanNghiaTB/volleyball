import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./node_modules/three/package.json', import.meta.url)));

// mode "cdn": không nhúng Three.js vào bản build mà tải từ CDN, giữ code đọc được
export default ({ mode }) => ({
  // Đường dẫn tương đối để thư mục dist chạy được ở bất kỳ địa chỉ nào
  base: './',
  build: mode === 'cdn'
    ? {
        outDir: 'dist-web',
        minify: false,
        modulePreload: false,
        rollupOptions: {
          external: ['three'],
          output: { paths: { three: `https://cdn.jsdelivr.net/npm/three@${version}/build/three.module.min.js` } },
        },
      }
    : {},
});
