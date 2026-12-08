// Phía người chơi của một ván online: giữ kết nối, thông tin phòng,
// và hàng đợi trạng thái để hình chuyển động đều dù gói tin đến không đều.

import { connect } from './client.js';
import { localState, localEvent, worldCommand } from './view.js';

const STATE_TICKS = 2; // máy chủ gửi 2 bước một lần
const MAX_WAIT = 3; // đợi quá số gói này thì tua cho kịp

export function createSession(handlers, open = connect) {
  let you = 0;
  let teams = [];
  let queue = [];
  let age = 0; // số bước kể từ trạng thái đang hiện
  const session = { room: null, playing: false };

  const view = (message) => ({
    state: localState(message.state, you),
    events: message.events.map((event) => localEvent(event, teams, you)),
  });

  const link = open({
    room(message) {
      session.room = message;
      handlers.room(message);
    },
    start(message) {
      you = message.you;
      teams = message.state.players.map((p) => p.team);
      queue = [];
      age = 0;
      session.playing = true;
      handlers.start(view(message).state);
    },
    state(message) {
      if (!session.playing) return;
      queue.push(message);
      // Tab bị ẩn lâu: bỏ bớt, trạng thái mới nhất mới quan trọng
      if (queue.length > 90) queue.shift();
    },
    error: (message) => handlers.error(message.message),
    closed: () => {
      session.playing = false;
      handlers.closed();
    },
  });

  return Object.assign(session, {
    create: (options) => link.send({ t: 'create', ...options }),
    join: (code) => link.send({ t: 'join', code }),
    slot: (slot) => link.send({ t: 'slot', slot }),
    bot: (slot, on) => link.send({ t: 'bot', slot, on }),
    start: () => link.send({ t: 'start' }),

    command(command) {
      link.send({ t: 'input', c: worldCommand(command, teams[you]) });
    },

    // Gọi mỗi bước 1/60 giây. Trả về { state, events } khi tới lúc đổi trạng thái
    advance() {
      age += 1;
      if (age < STATE_TICKS || !queue.length) return null;
      age = 0;
      const events = [];
      let latest;
      do {
        latest = view(queue.shift());
        events.push(...latest.events);
      } while (queue.length > MAX_WAIT);
      if (latest.state.phase === 'over') session.playing = false;
      return { state: latest.state, events };
    },

    // Vị trí giữa trạng thái trước và trạng thái đang hiện (0..1)
    blend: (fraction) => Math.min(1, (age + fraction) / STATE_TICKS),

    close() {
      session.playing = false;
      link.close();
    },
  });
}
