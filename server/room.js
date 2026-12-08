// Một phòng chơi: ghế ngồi, bot do chủ phòng thêm, và trận đấu do máy chủ giữ.
// Không biết gì về mạng; index.js lo gửi nhận.

import { MODES, BOT_LEVELS, FIXED_STEP } from '../src/config.js';
import { createGame, stepGame } from '../src/rules/game.js';
import { createBot } from '../src/ai/bot.js';
import { IDLE } from '../src/net/idle.js';

const MAX_QUEUE = 8; // số lệnh tối đa chờ xử lý của một người (~0,13 s)
const SILENT_TICKS = 20; // im lặng quá lâu (ẩn tab, mạng kẹt) thì đứng yên

const number = (value, limit) =>
  (Number.isFinite(value) ? Math.max(-limit, Math.min(limit, value)) : 0);

// Không tin dữ liệu từ máy khách: chỉ nhận đúng các trường, đúng kiểu, trong giới hạn
export function cleanCommand(raw = {}) {
  return {
    moveX: number(raw.moveX, 1),
    moveZ: number(raw.moveZ, 1),
    sprint: raw.sprint === true,
    strafe: raw.strafe === true,
    faceMove: raw.faceMove === true,
    jump: raw.jump === true,
    jumpHold: raw.jumpHold === true,
    jumpSet: raw.jumpSet === true,
    variants: true,
    hang: true, // lệnh từ người thật
    action: ['hit', 'set', 'special', 'toss'].includes(raw.action) ? raw.action : null,
    charge: Math.max(0, number(raw.charge, 1)),
    aimX: number(raw.aimX, 20),
    aimZ: number(raw.aimZ, 20),
  };
}

export function createRoom({ code, mode, level, setsToWin }, random = Math.random) {
  const room = {
    code,
    mode: MODES[mode] ? mode : '2v2',
    level: BOT_LEVELS[level] ? level : 'normal',
    setsToWin: setsToWin === 2 ? 2 : 1,
    game: null,
    bots: [],
    events: [], // sự kiện chưa gửi đi
  };
  const teams = MODES[room.mode].teams;
  room.slots = teams.map(() => null); // người ngồi: { client, queue, last } hoặc null
  room.botSeats = teams.map(() => false); // ghế chủ phòng đã thêm bot
  let host = null;
  const seatOf = (client) => room.slots.findIndex((seat) => seat?.client === client);
  const botFor = (id) => {
    const team = teams[id];
    const humanMate = room.slots.some((seat, other) => seat && other !== id && teams[other] === team);
    // Đồng đội của người chơi giữ mức vừa; độ khó áp dụng cho bot đối đầu với người
    return createBot(id, humanMate ? 'normal' : room.level, random, { humanMate });
  };

  // defineProperties (không dùng Object.assign) để các getter vẫn tính lại mỗi lần đọc
  const api = {
    teams,
    seatOf,
    get playing() {
      return room.game !== null && room.game.phase !== 'over';
    },
    get empty() {
      return room.slots.every((seat) => !seat);
    },
    // Chủ phòng là người tạo; rời đi thì chuyển cho người còn lại
    get host() {
      return host;
    },
    // Đủ người hoặc bot ở mọi ghế mới bắt đầu được
    get full() {
      return teams.every((_, id) => room.slots[id] || room.botSeats[id]);
    },

    // Người đầu vào chỗ 0; người sau ưu tiên làm đối thủ. Hết ghế trống thì thế chỗ một bot.
    // Trả về chỗ ngồi hoặc -1 nếu đã đủ người
    join(client) {
      if (seatOf(client) >= 0) return seatOf(client);
      const open = teams.map((_, id) => id).filter((id) => !room.slots[id]);
      if (!open.length) return -1;
      const free = open.filter((id) => !room.botSeats[id]);
      const choices = free.length ? free : open;
      const mine = room.slots.reduce((sum, seat, id) => sum + (seat ? teams[id] : 0), 0);
      const slot = choices.find((id) => teams[id] * mine < 0) ?? choices[0];
      room.slots[slot] = { client, queue: [], last: IDLE, silent: 0 };
      room.botSeats[slot] = false;
      host ??= client;
      return slot;
    },

    // Chủ phòng thêm (on = true) hoặc bỏ bot ở một ghế không có người
    setBot(client, slot, on) {
      if (room.playing || client !== host || !(slot >= 0 && slot < teams.length) || room.slots[slot]) return false;
      room.botSeats[slot] = on === true;
      return true;
    },

    // Đang chơi thì bot vào thay người vừa rời
    leave(client) {
      const slot = seatOf(client);
      if (slot < 0) return;
      room.slots[slot] = null;
      if (host === client) host = room.slots.find(Boolean)?.client ?? null;
      if (room.playing) {
        room.botSeats[slot] = true;
        room.bots[slot] = botFor(slot);
      }
    },

    // Đổi sang ghế trống (chỉ khi chưa chơi)
    move(client, slot) {
      const from = seatOf(client);
      if (room.playing || from < 0 || !(slot >= 0 && slot < teams.length)) return false;
      if (room.slots[slot] || room.botSeats[slot]) return false;
      room.slots[slot] = room.slots[from];
      room.slots[from] = null;
      return true;
    },

    start(client) {
      if (room.playing || client !== host || !room.full) return false;
      room.game = createGame({ mode: room.mode, setsToWin: room.setsToWin });
      room.bots = teams.map((_, id) => (room.slots[id] ? null : botFor(id)));
      for (const seat of room.slots) {
        if (seat) Object.assign(seat, { queue: [], last: IDLE, silent: 0 });
      }
      room.events = [];
      return true;
    },

    input(client, raw) {
      const seat = room.slots[seatOf(client)];
      if (!seat || !room.playing) return;
      seat.queue.push(cleanCommand(raw));
      if (seat.queue.length <= MAX_QUEUE) return;
      // Dồn ứ: bỏ lệnh cũ nhưng không làm mất cú bấm
      const old = seat.queue.shift();
      const next = seat.queue[0];
      next.jump ||= old.jump;
      if (!next.action && old.action) Object.assign(next, { action: old.action, charge: old.charge });
    },

    // Chạy một bước 1/60 giây
    tick() {
      if (!room.playing) return;
      const commands = teams.map((_, id) => {
        const seat = room.slots[id];
        if (!seat) return room.bots[id](room.game);
        const next = seat.queue.shift();
        if (!next) {
          // Lệnh trễ: giữ hướng đang đi một lúc
          seat.silent += 1;
          return seat.silent > SILENT_TICKS ? IDLE : { ...seat.last, jump: false, action: null };
        }
        seat.silent = 0;
        seat.last = next;
        return next;
      });
      room.events.push(...stepGame(room.game, commands, FIXED_STEP, random));
    },

    // Trạng thái và sự kiện mới, để gửi cho mọi người
    flush() {
      const { events } = room;
      room.events = [];
      const { mode, practice, players, ball, match, phase, serverId, serve, setWinner } = room.game;
      return { state: { mode, practice, players, ball, match, phase, serverId, serve, setWinner }, events };
    },
  };
  return Object.defineProperties(room, Object.getOwnPropertyDescriptors(api));
}
