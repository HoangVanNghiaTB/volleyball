// Các màn hình phủ: chính, luyện tập, cách chơi, tạm dừng, kết thúc.
// Nút bấm khai báo bằng data-action, lựa chọn bằng data-setting + data-value.

import { BOT_LEVELS } from '../config.js';
import { DRILLS } from '../training/drills.js';

export function createMenu(root, settings, { onAction, onSetting }) {
  const screens = [...root.querySelectorAll('[data-screen]')];

  const levels = root.querySelector('[data-list="level"]');
  for (const [value, { name }] of Object.entries(BOT_LEVELS)) {
    levels.insertAdjacentHTML('beforeend', `<button data-setting="level" data-value="${value}">${name}</button>`);
  }
  const drills = root.querySelector('[data-list="drills"]');
  for (const [type, { title }] of Object.entries(DRILLS)) {
    drills.insertAdjacentHTML('beforeend', `<button data-action="drill" data-value="${type}">${title}</button>`);
  }

  // Tô đậm lựa chọn đang dùng
  function refresh() {
    for (const button of root.querySelectorAll('[data-setting]')) {
      const current = String(settings[button.dataset.setting]);
      button.classList.toggle('selected', button.dataset.value === current);
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    button.blur(); // tránh phím Space bấm lại nút
    const { setting, value, action } = button.dataset;
    if (setting) {
      // "true"/"false" và số đổi về đúng kiểu; còn lại giữ nguyên chữ
      settings[setting] = value === 'true' ? true : value === 'false' ? false
        : Number.isNaN(Number(value)) ? value : Number(value);
      refresh();
      onSetting(setting);
    } else {
      onAction(action, value);
    }
  });

  refresh();

  return {
    // name = null: ẩn hết
    show(name) {
      root.hidden = !name;
      for (const screen of screens) screen.hidden = screen.dataset.screen !== name;
    },
    setResult(title, detail) {
      root.querySelector('[data-text="result"]').textContent = title;
      root.querySelector('[data-text="detail"]').textContent = detail;
    },
    refresh,
  };
}
