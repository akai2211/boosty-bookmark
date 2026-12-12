import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('Firefox-манифест требует версию со встроенным согласием на передачу данных', () => {
  const manifest = JSON.parse(readFileSync('manifest.firefox.json', 'utf8'));
  expect(manifest.browser_specific_settings.gecko.strict_min_version).toBe('140.0');
});
