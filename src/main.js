import * as THREE from 'three';
import './style.css';
import { FIXED_STEP, COLORS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { loadSettings, saveSettings } from './settings.js';
import { predictLanding } from './physics/ball.js';
import { toss, feed, setUp } from './physics/feeds.js';
import { reach, blockReach } from './player/contact.js';
import { createGame, stepGame, TEAMS } from './rules/game.js';
import { createBot } from './ai/bot.js';
import { createDrill, stepDrill } from './training/drills.js';
import { createScene } from './render/scene.js';
import { createCourt } from './render/court.js';
import { createCamera } from './render/camera.js';
import { createCharacter } from './render/character.js';
import { createAim } from './render/aim.js';
import { createBallView } from './render/ball.js';
import { createReachRing } from './render/reach.js';
import { createZone } from './render/zone.js';
import { createMessage } from './ui/message.js';
import { describeContact } from './ui/feedback.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);

const scene = createScene();
scene.add(createCourt());
const view = createCamera();
const input = createInput(renderer.domElement);
const aim = createAim();
const characters = TEAMS.map((team) => createCharacter(team === 1 ? COLORS.teamA : COLORS.teamB));
const ballView = createBallView();
const reachRing = createReachRing();
const zone = createZone();
scene.add(...characters.map((c) => c.group), aim.marker, ballView.group, reachRing.mesh, zone.mesh);

const settings = loadSettings();
const audio = createAudio();
audio.setMuted(!settings.sound);
const message = createMessage(document.querySelector('#message'));
const hud = createHud(document.body);
const staminaBar = document.querySelector('#stamina-fill');
const topBar = document.querySelector('#top');
const corner = document.querySelector('#corner');

let screen = 'main'; // main | training | help | pause | over | null (đang chơi)
let game;
let drill = null; // khác null khi luyện tập
let bots = [];
let prediction = null;
let previous; // vị trí ở bước trước, để nội suy hình ảnh

const snapshot = () => ({
  players: game.players.map(({ x, y, z }) => ({ x, y, z })),
  ball: { x: game.ball.x, y: game.ball.y, z: game.ball.z },
});

const menu = createMenu(document.querySelector('#menu'), settings, {
  onSetting() {
    saveSettings(settings);
    audio.setMuted(!settings.sound);
  },
  onAction(action, value) {
    audio.unlock();
    if (action === 'play') startMatch();
    else if (action === 'drill') startDrill(value);
    else if (action === 'resume') open(null);
    else if (action === 'restart') drill ? startDrill(drill.type) : startMatch();
    else if (action === 'quit') showMainMenu();
    else open(action === 'back' ? 'main' : action);
  },
});

function open(name) {
  screen = name;
  menu.show(name);
  const playing = name === null || name === 'pause' || name === 'over';
  topBar.hidden = !playing;
  corner.hidden = !playing;
  input.clear();
}

function reset() {
  characters.forEach((character, id) => {
    character.group.visible = id < game.players.length;
  });
  ballView.group.visible = false;
  prediction = null;
  previous = snapshot();
  message.clear();
}

function startMatch() {
  drill = null;
  game = createGame({ setsToWin: settings.setsToWin });
  // Đồng đội luôn ở mức vừa; độ khó áp dụng cho đối thủ
  bots = game.players.map((player, id) =>
    id === 0 ? null : createBot(id, player.team === 1 ? 'normal' : settings.level, Math.random, { humanMate: id === 1 }));
  reset();
  open(null);
}

function startDrill(type) {
  drill = createDrill(type);
  game = drill.game;
  reset();
  open(null);
}

// Phía sau menu là sân với đội hình chờ phát
function showMainMenu() {
  drill = null;
  game = createGame();
  reset();
  open('main');
}
showMainMenu();

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  view.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// Chuyển sang cửa sổ khác thì tự tạm dừng
window.addEventListener('blur', () => {
  if (screen === null) open('pause');
});

function readCommand() {
  const move = view.toWorld(input.axes());
  return {
    moveX: move.x,
    moveZ: move.z,
    sprint: input.sprint(),
    jump: input.consume('Space'),
    action: input.consume('Mouse0') ? 'hit'
      : input.consume('Mouse2') ? 'special'
      : input.consume('KeyE') ? 'set' : null,
    aimX: aim.point.x,
    aimZ: aim.point.z,
  };
}

function playBallSound(event) {
  if (event.type === 'floor') audio.play('floor');
  else if (event.type === 'net' || event.type === 'antenna') audio.play('net');
}

function handle(events) {
  for (const event of events) {
    if (event.type === 'launch') {
      prediction = predictLanding(game.ball);
    } else if (event.type === 'contact') {
      if (event.hit) audio.play(event.action === 'spike' || event.action === 'block' ? 'spike' : 'hit');
      if (event.id === 0) message.show(describeContact(event));
    } else if (event.type === 'point') {
      const who = event.winner === 1 ? 'Điểm cho bạn' : 'Điểm cho đối thủ';
      const set = event.setWinner ? ' · Hết set' : '';
      message.show(`${who} — ${event.reason}${set}`, 2000);
      audio.play('whistle');
      audio.play(event.winner === 1 ? 'good' : 'bad');
      prediction = null;
    } else if (event.type === 'serve') {
      prediction = null;
      previous = snapshot(); // đội hình xếp lại tức thì, không trượt
    } else if (event.type === 'attempt') {
      previous = snapshot();
      message.clear();
    } else if (event.type === 'drill') {
      message.show(event.success ? 'Đạt!' : 'Chưa đạt');
      audio.play(event.success ? 'good' : 'bad');
    } else if (event.type === 'ball') {
      playBallSound(event.event);
      if (event.event.type !== 'floor') continue;
      prediction = null;
      if (drill?.type === 'free') message.show(event.event.inBounds ? 'Trong sân' : 'Ngoài sân');
    }
  }
}

// Phím ngoài điều khiển nhân vật
function handleKeys() {
  const wheel = input.takeWheel();
  if (input.consume('KeyM')) {
    settings.sound = !settings.sound;
    saveSettings(settings);
    audio.setMuted(!settings.sound);
    menu.refresh();
    message.show(settings.sound ? 'Bật tiếng' : 'Tắt tiếng');
  }
  if (input.consume('Escape')) {
    if (screen === null) return open('pause');
    if (screen === 'pause') return open(null);
    if (screen === 'training' || screen === 'help') return open('main');
  }
  if (screen !== null) return;
  if (input.consume('KeyC')) view.next();
  if (wheel) view.zoomBy(wheel);

  const player = game.players[0];
  const feeds = {
    KeyF: () => toss(game.ball, player, aim.point),
    KeyG: () => feed(game.ball, player.team),
    KeyR: () => setUp(game.ball, player),
  };
  for (const [code, action] of Object.entries(feeds)) {
    if (!input.consume(code) || drill?.type !== 'free') continue;
    action();
    previous = snapshot();
    prediction = predictLanding(game.ball);
    message.clear();
  }
}

function step() {
  previous = snapshot();
  const wasAirborne = game.players[0].y > 0;
  if (drill) {
    handle(stepDrill(drill, readCommand(), FIXED_STEP));
  } else {
    const commands = game.players.map((_, id) => (id === 0 ? readCommand() : bots[id](game)));
    handle(stepGame(game, commands, FIXED_STEP));
  }
  const airborne = game.players[0].y > 0;
  if (airborne !== wasAirborne) audio.play(airborne ? 'jump' : 'land');

  if (!drill && game.phase === 'over') {
    const { match } = game;
    const score = match.setsToWin > 1
      ? `Set ${match.sets[1]} – ${match.sets[-1]}`
      : `Tỉ số ${match.score[1]} – ${match.score[-1]}`;
    menu.setResult(match.winner === 1 ? 'Bạn thắng!' : 'Đối thủ thắng', score);
    open('over');
  }
}

// Logic chạy bước cố định; hình ảnh nội suy giữa hai bước gần nhất
let accumulator = 0;
let lastTime;
const ballPosition = new THREE.Vector3();
const { lerp } = THREE.MathUtils;

renderer.setAnimationLoop((time) => {
  const running = screen === null;
  const frame = Math.min(0.1, (time - (lastTime ?? time)) / 1000);
  lastTime = time;
  handleKeys();

  if (running) {
    accumulator += frame;
    while (accumulator >= FIXED_STEP && screen === null) {
      step();
      accumulator -= FIXED_STEP;
    }
  }

  const alpha = Math.min(1, accumulator / FIXED_STEP);
  const blend = (from, to, vector) =>
    vector.set(lerp(from.x, to.x, alpha), lerp(from.y, to.y, alpha), lerp(from.z, to.z, alpha));
  // Khi tạm dừng thì tư thế đứng yên
  const animationTime = screen === 'pause' ? 0 : frame;

  game.players.forEach((player, id) => {
    const { group, animate } = characters[id];
    blend(previous.players[id], player, group.position);
    group.rotation.y = player.facing;
    let serve = null;
    if (id === game.serverId) {
      if (game.phase === 'serve') serve = 'hold';
      else if (game.phase === 'rally' && game.serve && !game.serve.hit && game.serve.style === 'overhand') serve = 'toss';
    }
    animate(player, animationTime, serve);
  });

  const { ball } = game;
  const showBall = !game.practice || game.phase === 'serve' || ball.active || ball.grounded;
  if (showBall) ballView.update(ball, blend(previous.ball, ball, ballPosition), prediction, animationTime);
  zone.update(drill?.zone);

  // Vòng dưới chân người chơi sáng lên khi bóng đang trong tầm đánh
  const player = game.players[0];
  const types = player.y > 0 ? ['spike'] : ['receive', 'set'];
  const inReach =
    ball.active && !ball.grounded &&
    (types.some((type) => reach(player, ball, type) !== null) || blockReach(player, ball) !== null);
  reachRing.update(characters[0].group.position, inReach);

  view.update(characters[0].group.position, frame, showBall && ball.active ? ballPosition : null);
  aim.update(input.pointer, view.camera);
  staminaBar.style.width = `${player.stamina * 100}%`;
  hud.update(game, drill, settings.hints);
  renderer.render(scene, view.camera);
});

// Cho phép xem trạng thái khi chạy thử
if (import.meta.env.DEV) {
  window.game = {
    aim,
    get state() { return game; },
    get drill() { return drill; },
    get screen() { return screen; },
    get player() { return game.players[0]; },
    get ball() { return game.ball; },
    camera: view.camera,
  };
}
