import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupSyncButton } from '../src/ui/sync-button.js';

describe('Кнопка синхронизации', () => {
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

  function setup() {
    vi.useFakeTimers();
    const button = document.createElement('button');
    document.body.append(button);
    const quick = vi.fn();
    const full = vi.fn();
    setupSyncButton(button, quick, full);
    const pointer = (type, options = {}) => button.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, ...options }));
    return { button, quick, full, pointer };
  }

  it('быстрый клик запускает только обычное обновление', () => {
    const { button, quick, full, pointer } = setup();
    pointer('pointerdown');
    vi.advanceTimersByTime(200);
    pointer('pointerup');
    button.click();
    expect(quick).toHaveBeenCalledTimes(1);
    expect(full).not.toHaveBeenCalled();
  });

  it('удержание запускает полную синхронизацию один раз без обычной', () => {
    const { button, quick, full, pointer } = setup();
    pointer('pointerdown');
    expect(button.classList.contains('lf-sync-holding')).toBe(true);
    vi.advanceTimersByTime(3000);
    pointer('pointerup');
    button.click();
    expect(full).toHaveBeenCalledTimes(1);
    expect(quick).not.toHaveBeenCalled();
    expect(button.classList.contains('lf-sync-holding')).toBe(false);
  });

  it('отмена удержания не запускает синхронизацию', () => {
    const { quick, full, pointer } = setup();
    pointer('pointerdown');
    pointer('pointercancel');
    vi.advanceTimersByTime(4000);
    expect(full).not.toHaveBeenCalled();
    expect(quick).not.toHaveBeenCalled();
  });

  it('нажатие с клавиатуры запускает обычную синхронизацию', () => {
    const { button, quick, full } = setup();
    button.click();
    expect(quick).toHaveBeenCalledTimes(1);
    expect(full).not.toHaveBeenCalled();
  });

  it('после удержания и ухода указателя клавиатурное нажатие не теряется', () => {
    const { button, quick, full, pointer } = setup();
    pointer('pointerdown');
    vi.advanceTimersByTime(3000);
    pointer('pointerleave');
    button.click();
    expect(full).toHaveBeenCalledTimes(1);
    expect(quick).toHaveBeenCalledTimes(1);
  });
});
