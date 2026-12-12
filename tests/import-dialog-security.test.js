import { readFileSync } from 'node:fs';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const source = readFileSync('src/ui/sidebar.js', 'utf8');
const body = source.slice(source.indexOf('function showImportChoiceDialog()'), source.indexOf('function updateHeaderTop()'));
const showDialog = new Function('t', `${body}; return showImportChoiceDialog;`)(key => key);

beforeEach(() => { document.body.replaceChildren(); });
afterEach(() => vi.restoreAllMocks());

it.each([['merge', 'merge'], ['replace', 'replace'], ['', null]])('режим %s сохраняется без innerHTML', async (mode, expected) => {
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.classList.contains('lf-import-dialog-overlay')) throw new Error('innerHTML запрещён');
    original.set.call(this, value);
  });
  const result = showDialog();
  const overlay = document.querySelector('.lf-import-dialog-overlay');
  expect(overlay.querySelector('h3').textContent).toBe('import_dialog_title');
  overlay.querySelector(`button[data-mode="${mode}"]`).click();
  expect(await result).toBe(expected);
  expect(document.querySelector('.lf-import-dialog-overlay')).toBeNull();
});

it('Escape отменяет импорт', async () => {
  const result = showDialog();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(await result).toBeNull();
  expect(document.querySelector('.lf-import-dialog-overlay')).toBeNull();
});

it('клик по фону отменяет импорт', async () => {
  const result = showDialog();
  document.querySelector('.lf-import-dialog-overlay').click();
  expect(await result).toBeNull();
});

it('текст перевода не превращается в HTML', async () => {
  const showWithMarkup = new Function('t', `${body}; return showImportChoiceDialog;`)(() => '<img src=x>');
  const result = showWithMarkup();
  const overlay = document.querySelector('.lf-import-dialog-overlay');
  expect(overlay.querySelector('img')).toBeNull();
  expect(overlay.querySelector('h3').textContent).toBe('<img src=x>');
  overlay.click();
  await result;
});
