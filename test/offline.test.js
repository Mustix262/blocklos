import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const sw = read('sw.js');
const listed = [...sw.matchAll(/^\s+'\.\/(.*)',$/gm)].map((m) => m[1]).filter(Boolean);

test('Offline: jede Datei aus der Liste in sw.js gibt es wirklich', () => {
  assert.ok(listed.length > 10);
  for (const file of listed) assert.ok(existsSync(new URL(file, root)), `${file} fehlt – der Offline-Speicher würde nicht installiert`);
});

test('Offline: keine App-Datei fehlt in der Liste in sw.js', () => {
  const dirs = { 'js/': /\.js$/, 'games/': /\.js$/, 'fonts/': /\.woff2$/, 'icons/': /./, '': /\.(html|css|webmanifest)$/ };
  for (const [dir, pattern] of Object.entries(dirs)) {
    for (const name of readdirSync(new URL(`./${dir}`, root))) {
      if (pattern.test(name)) assert.ok(listed.includes(dir + name), `${dir + name} fehlt in FILES (sw.js)`);
    }
  }
});

test('Offline: beim Aufräumen werden nur eigene Speicher gelöscht', () => {
  assert.match(sw, /const VERSION = 'blocklos-v\d+';/);
  assert.match(sw, /startsWith\('blocklos-'\)/);
});

test('Datenschutz: keine Inhalte von fremden Servern', () => {
  for (const file of ['index.html', 'impressum.html', 'datenschutz.html']) {
    assert.doesNotMatch(read(file), /<(?:script|img|iframe)[^>]+src="(?:https?:)?\/\//, file);
    assert.doesNotMatch(read(file), /<link rel="(?:stylesheet|preload|icon|manifest)"[^>]+href="(?:https?:)?\/\//, file);
  }
  assert.doesNotMatch(read('style.css'), /url\(["']?(?:https?:)?\/\/|@import/);
});
