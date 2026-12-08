// Gộp bản build thành một file HTML duy nhất: <thư mục>/bong-chuyen.html
import { readFileSync, writeFileSync } from 'node:fs';

const folder = process.argv[2] ?? 'dist';
const dist = new URL(`../${folder}/`, import.meta.url);
const read = (path) => readFileSync(new URL(path, dist), 'utf8');
let html = read('index.html');

const script = html.match(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/);
const style = html.match(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/);
if (!script || !style) throw new Error(`Không tìm thấy file script hoặc style trong ${folder}/index.html`);

// Script gộp phải nằm cuối body vì không còn được hoãn tự động như file module
const code = read(script[1]).replaceAll('</script', '<\\/script');
html = html.replace(script[0], () => '').replace(style[0], () => `<style>${read(style[1])}</style>`);
html = html.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);

writeFileSync(new URL('bong-chuyen.html', dist), html);
console.log(`${folder}/bong-chuyen.html: ${(html.length / 1024).toFixed(0)} KB`);
