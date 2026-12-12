// JSZip 3.10.1 dist/jszip.min.js, официальный upstream:
// https://github.com/Stuk/jszip/blob/v3.10.1/dist/jszip.min.js
// SHA256: acc7e41455a80765b5fd9c7ee1b8078a6d160bbbca455aeae854de65c947d59e
// Генерация в новый файл: node scripts/patch-jszip.cjs < upstream-jszip.min.js > jszip-patched.tmp.js
// После успешного завершения отдельно сравнить и заменить целевой jszip.min.js.
// Вход должен быть исходным файлом, не результатом предыдущей генерации.
// Вместо выполнения строки polyfill отклоняет не-функции; планировщик не меняется.
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');

const input = readFileSync(0);
const expected = 'acc7e41455a80765b5fd9c7ee1b8078a6d160bbbca455aeae854de65c947d59e';
if (createHash('sha256').update(input).digest('hex') !== expected) {
  throw new Error('Неверный SHA256 исходного JSZip 3.10.1');
}
const source = input.toString('utf8');
const before = '"function"!=typeof e&&(e=new Function(""+e));';
const after = 'if("function"!=typeof e)throw new TypeError("Callback must be a function");';
if (source.split(before).length !== 2) throw new Error('Фрагмент polyfill не найден или неоднозначен');
process.stdout.write(source.replace(before, after));
