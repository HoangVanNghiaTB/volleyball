// Kết nối tới máy chủ game. handlers: { room, start, state, error, closed }
export function connect(handlers) {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${scheme}://${location.host}/ws`);
  const queue = []; // lệnh gửi trước khi kết nối xong
  let closedByUs = false;

  const send = (message) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    else if (socket.readyState === WebSocket.CONNECTING) queue.push(message);
  };

  socket.addEventListener('open', () => queue.splice(0).forEach(send));
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    handlers[message.t]?.(message);
  });
  socket.addEventListener('close', () => {
    if (!closedByUs) handlers.closed();
  });

  return {
    send,
    get open() {
      return socket.readyState <= WebSocket.OPEN;
    },
    close() {
      closedByUs = true;
      socket.close();
    },
  };
}
