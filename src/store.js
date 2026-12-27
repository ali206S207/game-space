'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * GameStore keeps the library in one JSON file on disk.
 * It is plain CommonJS with no Electron imports so it can be unit tested
 * with `node --test`.
 */
class GameStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.games = [];
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const data = JSON.parse(raw);
      const list = Array.isArray(data) ? data : data.games;
      this.games = Array.isArray(list) ? list.filter(isValidGame) : [];
    } catch (err) {
      if (err.code !== 'ENOENT') {
        // Keep a copy of a corrupt file instead of overwriting it silently.
        try {
          fs.copyFileSync(this.filePath, this.filePath + '.corrupt-' + Date.now());
        } catch (_) {
          /* nothing we can do */
        }
      }
      this.games = [];
    }
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = this.filePath + '.tmp';
    const payload = JSON.stringify({ version: 1, games: this.games }, null, 2);
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  list() {
    return this.games.map((g) => ({ ...g }));
  }

  get(id) {
    const game = this.games.find((g) => g.id === id);
    return game ? { ...game } : null;
  }

  findByPath(gamePath) {
    const key = normalizePath(gamePath);
    return this.games.find((g) => normalizePath(g.path) === key) || null;
  }

  /**
   * Add a game. Input: { name, path, args?, cover? }.
   * Returns the created game. Throws on invalid or duplicate input.
   */
  add(input) {
    const gamePath = String(input && input.path ? input.path : '').trim();
    if (!gamePath) throw new Error('A game needs a file path.');
    if (!isFullPath(gamePath)) throw new Error('The game path must be a full path.');
    if (this.findByPath(gamePath)) throw new Error('That game is already in your library.');

    const name = cleanName(input.name) || defaultName(gamePath);
    const game = {
      id: crypto.randomUUID(),
      name,
      path: gamePath,
      args: String(input.args || '').trim(),
      cover: typeof input.cover === 'string' && input.cover.startsWith('data:image/') ? input.cover : null,
      coverKind: typeof input.cover === 'string' && input.cover.startsWith('data:image/')
        ? (input.coverKind === 'icon' ? 'icon' : 'art')
        : null,
      favorite: Boolean(input.favorite),
      addedAt: new Date().toISOString(),
      lastPlayed: null,
      playCount: 0
    };
    this.games.push(game);
    this.save();
    return { ...game };
  }

  update(id, patch) {
    const game = this.games.find((g) => g.id === id);
    if (!game) throw new Error('Game not found.');
    const next = patch || {};

    if (next.name !== undefined) {
      const name = cleanName(next.name);
      if (!name) throw new Error('The game name cannot be empty.');
      game.name = name;
    }
    if (next.path !== undefined) {
      const gamePath = String(next.path).trim();
      if (!gamePath || !isFullPath(gamePath)) throw new Error('The game path must be a full path.');
      const existing = this.findByPath(gamePath);
      if (existing && existing.id !== id) throw new Error('That game is already in your library.');
      game.path = gamePath;
    }
    if (next.args !== undefined) game.args = String(next.args).trim();
    if (next.cover !== undefined) {
      const ok = typeof next.cover === 'string' && next.cover.startsWith('data:image/');
      game.cover = ok ? next.cover : null;
      game.coverKind = ok ? (next.coverKind === 'icon' ? 'icon' : 'art') : null;
    }
    if (next.favorite !== undefined) game.favorite = Boolean(next.favorite);

    this.save();
    return { ...game };
  }

  remove(id) {
    const index = this.games.findIndex((g) => g.id === id);
    if (index === -1) return false;
    this.games.splice(index, 1);
    this.save();
    return true;
  }

  addPlayTime(id, seconds) {
    const game = this.games.find((g) => g.id === id);
    if (!game || !(seconds > 0)) return null;
    game.playSeconds = (game.playSeconds || 0) + seconds;
    this.save();
    return { ...game };
  }

  recordLaunch(id) {
    const game = this.games.find((g) => g.id === id);
    if (!game) throw new Error('Game not found.');
    game.lastPlayed = new Date().toISOString();
    game.playCount = (game.playCount || 0) + 1;
    this.save();
    return { ...game };
  }
}

function isValidGame(game) {
  return Boolean(game && typeof game.id === 'string' && typeof game.path === 'string' && game.path);
}

function isFullPath(p) {
  const text = String(p || '');
  return path.isAbsolute(text) || path.win32.isAbsolute(text) || /^[a-zA-Z]:[\\/]/.test(text);
}

function cleanName(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function defaultName(p) {
  const base = path.basename(p, path.extname(p));
  return cleanName(base.replace(/[_-]+/g, ' ')) || base || 'Unnamed game';
}

function normalizePath(p) {
  return String(p).replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
}

module.exports = { GameStore, defaultName, normalizePath, isFullPath };
