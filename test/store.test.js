'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { GameStore, defaultName, normalizePath } = require('../src/store');

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamespace-test-'));
  return { dir, file: path.join(dir, 'library.json'), store: new GameStore(path.join(dir, 'library.json')) };
}

test('starts empty and creates the file on first save', () => {
  const { file, store } = tempStore();
  assert.deepEqual(store.list(), []);
  store.add({ name: 'Hades', path: '/games/Hades/Hades.exe' });
  assert.ok(fs.existsSync(file));
});

test('add fills in defaults and derives a name from the file', () => {
  const { store } = tempStore();
  const game = store.add({ path: '/games/Stardew_Valley/v1/Stardew_Valley.exe' });
  assert.equal(game.name, 'Stardew Valley');
  assert.equal(game.playCount, 0);
  assert.equal(game.lastPlayed, null);
  assert.equal(game.favorite, false);
  assert.equal(game.cover, null);
  assert.equal(game.coverKind, null);
  assert.ok(game.id);
  assert.ok(game.addedAt);
});

test('rejects a duplicate game path regardless of slash or case', () => {
  const { store } = tempStore();
  store.add({ name: 'Hades', path: 'C:\\Games\\Hades\\Hades.exe' });
  assert.throws(() => store.add({ name: 'Again', path: 'c:/games/hades/hades.exe' }), /already/);
});

test('rejects paths that are not absolute', () => {
  const { store } = tempStore();
  assert.throws(() => store.add({ name: 'X', path: 'relative/x.exe' }), /full path/);
  assert.throws(() => store.add({ path: '' }), /file path/);
});

test('update changes fields and validates the name', () => {
  const { store } = tempStore();
  const game = store.add({ name: 'Hades', path: '/games/Hades/Hades.exe' });
  const updated = store.update(game.id, {
    name: '  Hades   II ',
    args: ' -windowed ',
    favorite: true,
    cover: 'data:image/png;base64,AAAA',
    coverKind: 'art'
  });
  assert.equal(updated.name, 'Hades II');
  assert.equal(updated.args, '-windowed');
  assert.equal(updated.favorite, true);
  assert.equal(updated.coverKind, 'art');
  assert.throws(() => store.update(game.id, { name: '   ' }), /empty/);
});

test('removing a cover clears its kind', () => {
  const { store } = tempStore();
  const game = store.add({
    name: 'Hades',
    path: '/games/Hades/Hades.exe',
    cover: 'data:image/png;base64,AAAA',
    coverKind: 'icon'
  });
  assert.equal(game.coverKind, 'icon');
  const updated = store.update(game.id, { cover: null });
  assert.equal(updated.cover, null);
  assert.equal(updated.coverKind, null);
});

test('recordLaunch bumps lastPlayed and playCount, and survives a reload', () => {
  const { file, store } = tempStore();
  const game = store.add({ name: 'Hades', path: '/games/Hades/Hades.exe' });
  const after = store.recordLaunch(game.id);
  assert.equal(after.playCount, 1);
  assert.ok(after.lastPlayed);

  const reloaded = new GameStore(file);
  const found = reloaded.get(game.id);
  assert.equal(found.playCount, 1);
  assert.equal(found.lastPlayed, after.lastPlayed);
});

test('remove deletes the game and saves', () => {
  const { file, store } = tempStore();
  const game = store.add({ name: 'Hades', path: '/games/Hades/Hades.exe' });
  assert.equal(store.remove(game.id), true);
  assert.equal(store.remove(game.id), false);
  assert.equal(new GameStore(file).list().length, 0);
});

test('a corrupt library file is set aside instead of crashing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gamespace-corrupt-'));
  const file = path.join(dir, 'library.json');
  fs.writeFileSync(file, '{not json', 'utf8');
  const store = new GameStore(file);
  assert.deepEqual(store.list(), []);
  const backups = fs.readdirSync(dir).filter((name) => name.includes('.corrupt-'));
  assert.equal(backups.length, 1);
});

test('helpers clean names and normalise paths', () => {
  assert.equal(defaultName('/a/My-Game_v2.exe'), 'My Game v2');
  assert.equal(normalizePath('C:\\Games\\Hades\\'), 'c:/games/hades');
});

test('play time adds up', () => {
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');
  const { GameStore } = require('../src/store');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gs-')), 'library.json');
  const store = new GameStore(file);
  const game = store.add({ path: '/games/a.exe' });
  store.addPlayTime(game.id, 30);
  store.addPlayTime(game.id, 45);
  require('node:assert').strictEqual(new GameStore(file).get(game.id).playSeconds, 75);
});
