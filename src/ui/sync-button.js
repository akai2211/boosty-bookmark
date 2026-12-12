// Короткий клик обновляет последние посты, удержание запускает полную загрузку.
export function setupSyncButton(button, onQuick, onFull) {
  let timer = null;
  let held = false;

  const cancelHold = () => {
    clearTimeout(timer);
    timer = null;
    button.classList.remove('lf-sync-holding');
  };

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || timer !== null) return;
    held = false;
    button.classList.add('lf-sync-holding');
    timer = setTimeout(() => {
      timer = null;
      button.classList.remove('lf-sync-holding');
      if (!button.isConnected) return;
      held = true;
      onFull();
    }, 3000);
  });
  button.addEventListener('pointerup', cancelHold);
  const cancelPointer = () => {
    cancelHold();
    held = false;
  };
  button.addEventListener('pointercancel', cancelPointer);
  button.addEventListener('pointerleave', cancelPointer);
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', () => {
    if (held) {
      held = false;
      return;
    }
    onQuick();
  });
}
