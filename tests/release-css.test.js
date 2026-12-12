import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Стили релизной версии', () => {
  it('сохраняет оформление кнопки очистки новинок после удаления DevTools', () => {
    const css = readFileSync('styles.css', 'utf8');
    const releaseCss = css.replace(/\/\*\s*DEV_ONLY_START\s*\*\/[\s\S]*?\/\*\s*DEV_ONLY_END\s*\*\//g, '');
    expect(releaseCss).toContain('.lf-new-tab-actions {');
    expect(releaseCss).toContain('.lf-clear-all-new-btn {');
    expect(releaseCss).toContain('.lf-clear-all-new-btn svg {');
    expect(releaseCss).toContain('.lf-clear-all-new-btn.lf-confirming {');
    expect(releaseCss).not.toContain('.lf-dev-btn {');
  });
});
