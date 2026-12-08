// Các màn hình phủ: chính, luyện tập, cách chơi, tạm dừng, kết thúc, online.
// Nút bấm khai báo bằng data-action, lựa chọn bằng data-setting + data-value.

import { BOT_LEVELS, MODES } from '../config.js';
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

  const text = (name) => root.querySelector(`[data-text="${name}"]`);
  const code = root.querySelector('#code');
  code.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') onAction('join');
  });

  refresh();

  return {
    get code() {
      return code.value.trim().toUpperCase();
    },
    setStatus(message) {
      text('net').textContent = message;
    },
    // room: thông điệp 'room' của máy chủ
    setLobby(room) {
      text('code').textContent = room.code;
      const { teams } = MODES[room.mode];
      const mode = teams.length === 2 ? '1 đấu 1' : '2 đấu 2';
      text('about').textContent = `${mode} · bot ${BOT_LEVELS[room.level].name.toLowerCase()} · gửi mã này cho bạn bè`;
      root.querySelector('[data-list="slots"]').replaceChildren(...room.slots.map((slot, id) => {
        const button = document.createElement('button');
        const who = id === room.you ? 'Bạn' : slot.human ? 'Người chơi' : 'Bot (bấm để ngồi)';
        button.textContent = `Đội ${slot.team === 1 ? 1 : 2} · ${who}`;
        button.dataset.action = 'slot';
        button.dataset.value = id;
        button.disabled = slot.human || room.playing;
        button.classList.toggle('selected', id === room.you);
        return button;
      }));
      root.querySelector('[data-action="start"]').hidden = !room.host || room.playing;
      text('wait').hidden = room.host && !room.playing;
      text('wait').textContent = room.playing ? 'Trận đang diễn ra…' : 'Chờ chủ phòng bắt đầu…';
    },
    setNetResult(title, detail) {
      text('netresult').textContent = title;
      text('netdetail').textContent = detail;
    },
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
