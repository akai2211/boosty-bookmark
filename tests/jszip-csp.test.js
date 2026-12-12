import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = readFileSync('jszip.min.js', 'utf8');

function loadBrowser() {
  const context = { setTimeout, clearTimeout, Uint8Array, ArrayBuffer, Promise };
  context.self = context;
  runInNewContext(source, context);
  return context;
}

describe('JSZip и CSP', () => {
  it('не содержит eval или конструктор Function', () => {
    expect(source).not.toMatch(/\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(/);
  });

  it('планирует функции асинхронно и отклоняет строковый код', async () => {
    const browser = loadBrowser();
    const calls = [];
    browser.setImmediate((value) => calls.push(value), 'значение');
    const cancelled = browser.setImmediate(() => calls.push('отмена'));
    browser.clearImmediate(cancelled);
    expect(calls).toEqual([]);
    expect(() => browser.setImmediate('1+1')).toThrow(/Callback must be a function/);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(calls).toEqual(['значение']);
  });

  it('асинхронно создаёт и читает DEFLATE ZIP с кириллицей и проверкой CRC', async () => {
    const JSZip = loadBrowser().JSZip;
    const zip = new JSZip();
    const text = 'Привет, мир! '.repeat(100);
    zip.file('папка/заметка.txt', text);
    let completed = false;
    const pending = zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }).then(bytes => {
      completed = true;
      return bytes;
    });
    expect(completed).toBe(false);
    const bytes = await pending;
    const parsed = await JSZip.loadAsync(bytes, { checkCRC32: true });
    expect(await parsed.file('папка/заметка.txt').async('string')).toBe(text);
    expect(parsed.file('папка/заметка.txt')._data.compression.magic).toBe('\x08\x00');
    const corrupt = bytes.slice();
    const view = new DataView(corrupt.buffer, corrupt.byteOffset, corrupt.byteLength);
    let central = -1;
    for (let i = 0; i < corrupt.length - 4; i++) {
      if (view.getUint32(i, true) === 0x02014b50 && view.getUint16(i + 10, true) === 8) { central = i; break; }
    }
    expect(central).toBeGreaterThan(-1);
    corrupt[central + 16] ^= 0xff;
    await expect(JSZip.loadAsync(corrupt, { checkCRC32: true })).rejects.toThrow(/CRC32/);
  });
});
