// Máy chủ game: phát bản build trong dist/ và giữ các phòng qua WebSocket (/ws).
//   npm run online          build rồi mở máy chủ ở cổng 3000
// Biến môi trường: PORT, HOST (mặc định 0.0.0.0 để máy khác trong mạng vào được)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { FIXED_STEP } from '../src/config.js';
import { createRoom } from './room.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};
const SEND_EVERY = 2; // gửi trạng thái 30 lần mỗi giây
const MAX_ROOMS = 50;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // bỏ I, O cho khỏi nhầm

async function serveFile(request, response) {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
  const file = join(DIST, path === sep ? 'index.html' : path);
  try {
    if (!file.startsWith(DIST)) throw new Error('ngoài thư mục');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Không tìm thấy. Đã chạy "npm run build" chưa?');
  }
}

export function startServer({ port = 3000, host = '0.0.0.0', random } = {}) {
  const rooms = new Map();
  const http = createServer((request, response) => {
    serveFile(request, response).catch(() => response.destroy());
  });
  const sockets = new WebSocketServer({ server: http, path: '/ws', maxPayload: 2048 });

  const send = (client, message) => {
    if (client.readyState === client.OPEN) client.send(JSON.stringify(message));
  };

  function newCode() {
    let code;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    while (rooms.has(code));
    return code;
  }

  // Cho mọi người trong phòng biết ai ngồi đâu
  function announce(room) {
    for (const seat of room.slots) {
      if (!seat) continue;
      send(seat.client, {
        t: 'room',
        code: room.code,
        mode: room.mode,
        level: room.level,
        you: room.seatOf(seat.client),
        host: room.host === seat.client,
        playing: room.playing,
        slots: room.slots.map((other, id) => ({ team: room.teams[id], human: Boolean(other), bot: room.botSeats[id] })),
      });
    }
  }

  function leave(client) {
    const { room } = client;
    if (!room) return;
    client.room = null;
    room.leave(client);
    if (room.empty) rooms.delete(room.code);
    else announce(room);
  }

  function enter(client, room) {
    if (room.playing) return send(client, { t: 'error', message: 'Phòng đang đấu, chờ hết trận.' });
    if (room.join(client) < 0) return send(client, { t: 'error', message: 'Phòng đã đủ người.' });
    client.room = room;
    announce(room);
  }

  const handlers = {
    create(client, message) {
      if (rooms.size >= MAX_ROOMS) return send(client, { t: 'error', message: 'Máy chủ đã hết phòng.' });
      leave(client);
      const room = createRoom({ ...message, code: newCode() }, random);
      rooms.set(room.code, room);
      enter(client, room);
    },
    join(client, message) {
      const room = rooms.get(String(message.code ?? '').trim().toUpperCase());
      if (!room) return send(client, { t: 'error', message: 'Không có phòng với mã này.' });
      if (room === client.room) return;
      leave(client);
      enter(client, room);
    },
    slot(client, message) {
      if (client.room?.move(client, message.slot)) announce(client.room);
    },
    bot(client, message) {
      if (client.room?.setBot(client, message.slot, message.on)) announce(client.room);
    },
    start(client) {
      const { room } = client;
      if (!room?.start(client)) return;
      room.ticks = 0;
      for (const seat of room.slots) {
        if (seat) send(seat.client, { t: 'start', you: room.seatOf(seat.client), ...room.flush() });
      }
      announce(room);
    },
    input(client, message) {
      client.room?.input(client, message.c);
    },
    leave,
  };

  sockets.on('connection', (client) => {
    client.alive = true;
    client.on('pong', () => (client.alive = true));
    client.on('error', () => {});
    client.on('close', () => leave(client));
    client.on('message', (data) => {
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message && Object.hasOwn(handlers, message.t)) handlers[message.t](client, message);
    });
  });

  // Mất mạng không báo đóng: hỏi thăm định kỳ rồi cắt
  const heartbeat = setInterval(() => {
    for (const client of sockets.clients) {
      if (!client.alive) client.terminate();
      else {
        client.alive = false;
        client.ping();
      }
    }
  }, 10000);

  // Hẹn giờ của hệ điều hành không đều, nên cộng dồn thời gian thật rồi chạy bước cố định
  let last = performance.now();
  let accumulator = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    accumulator = Math.min(0.25, accumulator + (now - last) / 1000);
    last = now;
    for (; accumulator >= FIXED_STEP; accumulator -= FIXED_STEP) {
      for (const room of rooms.values()) {
        if (!room.playing) continue;
        room.tick();
        room.ticks += 1;
        const over = !room.playing;
        if (!over && room.ticks % SEND_EVERY !== 0) continue;
        const message = { t: 'state', ...room.flush() };
        for (const seat of room.slots) {
          if (seat) send(seat.client, message);
        }
        if (over) announce(room);
      }
    }
  }, 5);

  const close = () => new Promise((resolve) => {
    clearInterval(loop);
    clearInterval(heartbeat);
    for (const client of sockets.clients) client.terminate();
    sockets.close();
    http.close(resolve);
  });

  return new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, () => resolve({ port: http.address().port, close, rooms }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST ?? '0.0.0.0';
  const { port } = await startServer({ port: Number(process.env.PORT ?? 3000), host });
  console.log(`Máy chủ đã chạy. Trên máy này: http://localhost:${port}`);
  if (host === '0.0.0.0') {
    for (const list of Object.values(networkInterfaces())) {
      for (const net of list) {
        if (net.family === 'IPv4' && !net.internal) console.log(`Máy khác trong cùng mạng: http://${net.address}:${port}`);
      }
    }
  }
}
