import { describe, it, expect, vi } from 'vitest';
import { renderAboutContent } from '../src/ui/sidebar.js';
import { aboutContentTemplate, usdtModalTemplate } from '../src/ui/templates.js';
import { getUsdtAddress } from '../src/utils.js';

describe('Безопасный DOM раздела и окна поддержки', () => {
  it('передаёт версию только как текст и создаёт SVG', () => {
    const version = '\"><img src=x onerror=alert(1)>';
    const root = document.createElement('div');
    root.append(aboutContentTemplate(version));
    expect(root.textContent).toContain(version);
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('svg').namespaceURI).toBe('http://www.w3.org/2000/svg');
  });
  it('обрабатывает открытие, защиту, копирование и закрытие', async () => {
    document.body.replaceChildren();
    const sidebar = document.createElement('div');
    sidebar.id = 'lf-sidebar';
    const body = document.createElement('div');
    body.id = 'lf-body-content';
    sidebar.append(body);
    document.body.append(sidebar);
    Object.defineProperty(body, 'innerHTML', { set() { throw new Error('HTML запрещён'); } });
    const copy = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
    renderAboutContent();
    body.querySelector('#lf-support-usdt').click();
    const modal = sidebar.querySelector('#lf-usdt-modal');
    const address = modal.querySelector('#lf-modal-address');
    const qr = modal.querySelector('img');
    const src = qr.getAttribute('src');
    address.textContent = 'подмена';
    qr.setAttribute('src', 'https://example.com/fake');
    modal.querySelector('#lf-modal-copy-btn').click();
    expect(copy).toHaveBeenCalledWith(getUsdtAddress());
    await Promise.resolve();
    expect(address.textContent).toBe(getUsdtAddress());
    expect(qr.getAttribute('src')).toBe(src);
    modal.querySelector('#lf-modal-inline-copy-btn').click();
    address.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    modal.querySelector('.lf-modal-qr-container').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(copy).toHaveBeenCalledTimes(4);
    modal.querySelector('#lf-modal-close-btn').click();
    await new Promise(resolve => setTimeout(resolve, 220));
    expect(sidebar.querySelector('#lf-usdt-modal')).toBeNull();
  });
  it('создаёт реквизиты, QR и элементы управления', () => {
    const root = document.createElement('div');
    root.append(usdtModalTemplate());
    expect(root.querySelector('#lf-modal-address').textContent).toBe(getUsdtAddress());
    expect(root.querySelector('.lf-modal-qr-container img').getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    for (const id of ['lf-modal-close-btn', 'lf-modal-copy-btn', 'lf-modal-inline-copy-btn']) expect(root.querySelector(`#${id}`)).not.toBeNull();
  });
});
