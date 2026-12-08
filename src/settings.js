// Lựa chọn của người chơi, nhớ lại ở lần mở sau nếu trình duyệt cho phép
const KEY = 'volleyball-settings';
const DEFAULTS = { mode: '2v2', venue: 'park', level: 'normal', setsToWin: 1, sound: true, hints: true, landing: true, reach: true, lastTouch: true, path: true };

export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Chế độ ẩn danh hoặc bị chặn: bỏ qua
  }
}
