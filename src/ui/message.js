// Thông báo ngắn ở đầu màn hình, tự tắt
export function createMessage(element) {
  let timer;
  const clear = () => {
    clearTimeout(timer);
    element.textContent = '';
  };
  return {
    clear,
    show(text, milliseconds = 1500) {
      clear();
      element.textContent = text;
      timer = setTimeout(clear, milliseconds);
    },
  };
}
