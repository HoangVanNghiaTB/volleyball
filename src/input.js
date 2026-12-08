// Đọc bàn phím và chuột. Dùng event.code nên không phụ thuộc bộ gõ tiếng Việt.

export function createInput(element) {
  const held = new Set();
  const pressed = new Set(); // phím vừa bấm, chưa được logic game đọc
  const pointer = { x: 0, y: 0.25 }; // tọa độ chuẩn hóa -1..1, y hướng lên

  // Ctrl dùng để chạy nhanh nên chặn Ctrl+S, Ctrl+D... của trình duyệt.
  // Riêng Ctrl+W chỉ chặn được khi toàn màn hình (khóa bàn phím).
  const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyC', 'KeyV', 'KeyQ', 'KeyT', 'KeyM', 'KeyF', 'KeyG', 'KeyR'];
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return; // đang gõ mã phòng
    if (event.code === 'Space' || (event.ctrlKey && GAME_KEYS.includes(event.code))) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  // Chuyển cửa sổ thì nhả hết phím, tránh nhân vật chạy mãi
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
  element.addEventListener('pointermove', (event) => {
    const box = element.getBoundingClientRect();
    pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = -((event.clientY - box.top) / box.height) * 2 + 1;
  });
  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    pressed.add(`Mouse${event.button}`);
    held.add(`Mouse${event.button}`);
  });
  window.addEventListener('pointerup', (event) => held.delete(`Mouse${event.button}`));
  window.addEventListener('pointercancel', () => held.delete('Mouse0'));
  let wheel = 0;
  element.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheel += Math.sign(event.deltaY);
  }, { passive: false });
  element.addEventListener('contextmenu', (event) => event.preventDefault());

  const isHeld = (...codes) => codes.some((code) => held.has(code));

  return {
    pointer,
    // Bỏ các lần bấm cũ khi chuyển màn hình
    clear: () => pressed.clear(),
    // Số nấc con lăn từ lần đọc trước (dương = lăn xuống)
    takeWheel: () => {
      const steps = wheel;
      wheel = 0;
      return steps;
    },
    // Trả về true đúng một lần cho mỗi lần bấm
    consume: (code) => pressed.delete(code),
    isHeld,
    // Hướng đi theo màn hình: right = sang phải, forward = lên trên
    axes: () => ({
      right: (isHeld('KeyD') ? 1 : 0) - (isHeld('KeyA') ? 1 : 0),
      forward: (isHeld('KeyW') ? 1 : 0) - (isHeld('KeyS') ? 1 : 0),
    }),
    sprint: () => isHeld('ControlLeft', 'ControlRight'),
    strafe: () => isHeld('ShiftLeft', 'ShiftRight'),
  };
}
