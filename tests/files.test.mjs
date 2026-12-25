import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
const src = read('sw.js');
const FILES = new Function(src.slice(src.indexOf('const names ='), src.indexOf('const url =')) + 'return FILES;')();

test('every file kept for offline use is really there, and none is left out', () => {
  for (const f of FILES) assert.ok(existsSync(new URL(f, root)), f + ' is in FILES in sw.js but does not exist');
  for (const [dir, ext] of [['js', '.js'], ['css', '.css'], ['data', '.js'], ['fonts', '.woff2']])
    for (const f of readdirSync(new URL(dir, root))) if (f.endsWith(ext)) assert.ok(FILES.includes(`${dir}/${f}`), `add ${dir}/${f} to FILES in sw.js`);
});

test('everything index.html points at is really there', () => {
  for (const [, f] of read('index.html').matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(existsSync(new URL(f, root)), f);
});
