'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeImage, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { GameStore, defaultName } = require('./src/store');
const { bestMatch } = require('./src/match');

const LAUNCHABLE = ['exe', 'lnk', 'url'];

let mainWindow = null;
let store = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#fdf7ff',
    show: false,
    title: 'Game Space',
    icon: path.join(__dirname, 'assets', 'icon-256.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/** Turn an image file into a small data URL we can keep inside the library file. */
function imageToDataUrl(filePath, maxWidth = 640) {
  if (!filePath) return null;
  const image = nativeImage.createFromPath(filePath);
  if (image.isEmpty()) return null;
  const size = image.getSize();
  const resized = size.width > maxWidth ? image.resize({ width: maxWidth, quality: 'good' }) : image;
  const png = resized.toPNG();
  if (png.length > 1.5 * 1024 * 1024) return null;
  return 'data:image/png;base64,' + png.toString('base64');
}

/** Try to use the icon Windows already stores for an .exe as the game's cover. */
async function iconToDataUrl(filePath) {
  try {
    const icon = await app.getFileIcon(filePath, { size: 'large' });
    if (!icon || icon.isEmpty()) return null;
    const png = icon.toPNG();
    if (png.length === 0 || png.length > 1.5 * 1024 * 1024) return null;
    return 'data:image/png;base64,' + png.toString('base64');
  } catch (_) {
    return null;
  }
}


/** Convert raw image bytes into a small JPEG data URL we can keep in the library file. */
function bufferToDataUrl(buffer, maxWidth = 640) {
  try {
    const image = nativeImage.createFromBuffer(buffer);
    if (!image || image.isEmpty()) return null;
    const size = image.getSize();
    const resized = size.width > maxWidth ? image.resize({ width: maxWidth, quality: 'good' }) : image;
    const jpeg = resized.toJPEG(86);
    if (!jpeg || jpeg.length === 0 || jpeg.length > 1.5 * 1024 * 1024) return null;
    return 'data:image/jpeg;base64,' + jpeg.toString('base64');
  } catch (_) {
    return null;
  }
}

/** Look up a game by name in Steam's public store catalog. */
async function searchSteamGames(query) {
  const term = String(query || '').trim();
  if (!term) return [];
  const url =
    'https://store.steampowered.com/api/storesearch/?term=' +
    encodeURIComponent(term) +
    '&l=english&cc=US';
  const res = await net.fetch(url, { headers: { 'User-Agent': 'GameSpace/1.0' } });
  if (!res.ok) throw new Error('Steam search answered ' + res.status);
  const data = await res.json();
  const items = Array.isArray(data && data.items) ? data.items : [];
  const needle = term.toLowerCase();
  const scored = items
    .filter((item) => item && item.type === 'app' && item.id)
    .filter((item) => !(item.platforms && item.platforms.windows === false))
    .filter((item) => !/soundtrack|original score|\bost\b/i.test(String(item.name || '')))
    .map((item) => {
      const name = String(item.name || '');
      const lower = name.toLowerCase();
      let score = 0;
      if (lower === needle) score = 3;
      else if (lower.startsWith(needle)) score = 2;
      else if (lower.includes(needle)) score = 1;
      if (item.metascore) score += 0.1;
      return { item, name, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  return scored.map(({ item, name }) => ({
    appId: String(item.id),
    name,
    thumbUrl: item.tiny_image
      ? String(item.tiny_image)
      : 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + item.id + '/capsule_231x87.jpg'
  }));
}

const STEAM_IMAGE_HOSTS = ['upload.wikimedia.org', 'cdn.cloudflare.steamstatic.com', 'shared.akamai.steamstatic.com', 'shared.cloudflare.steamstatic.com'];

/** Download a cover from Steam's CDN for one app id (tries a couple of image shapes). */
async function fetchSteamCover(appId) {
  const id = String(appId || '').replace(/[^0-9]/g, '');
  if (!id) return null;
  const urls = [
    'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/library_600x900.jpg',
    'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/library_600x900_2x.jpg',
    'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/header.jpg',
    'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/capsule_616x353.jpg',
    'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/capsule_231x87.jpg'
  ];
  for (const url of urls) {
    try {
      const res = await net.fetch(url, { headers: { 'User-Agent': 'GameSpace/1.0' } });
      if (!res.ok) continue;
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length < 2000) continue;
      const dataUrl = bufferToDataUrl(buffer);
      if (dataUrl) return dataUrl;
    } catch (_) {
      // try the next image size
    }
  }
  return null;
}

/** Download an arbitrary image URL, restricted to Steam's image hosts. */
async function fetchImageFromAllowedHost(imageUrl) {
  let parsed;
  try {
    parsed = new URL(String(imageUrl));
  } catch (_) {
    return null;
  }
  if (parsed.protocol !== 'https:' || STEAM_IMAGE_HOSTS.indexOf(parsed.hostname) === -1) return null;
  try {
    const res = await net.fetch(parsed.toString(), { headers: { 'User-Agent': 'GameSpace/1.0' } });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 500) return null;
    return bufferToDataUrl(buffer);
  } catch (_) {
    return null;
  }
}

/** Second source, for when Steam is blocked or does not have the game. */
async function searchWikipediaGames(query) {
  const term = String(query || '').trim();
  if (!term) return [];
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search',
    gsrsearch: term + ' video game', gsrlimit: '8',
    prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '600', pilicense: 'any'
  });
  const res = await net.fetch('https://en.wikipedia.org/w/api.php?' + params, { headers: { 'User-Agent': 'GameSpace/1.0' } });
  if (!res.ok) throw new Error('Wikipedia search answered ' + res.status);
  const data = await res.json();
  return Object.values((data.query && data.query.pages) || {})
    .filter((page) => page.thumbnail && page.thumbnail.source)
    .sort((a, b) => a.index - b.index)
    .map((page) => ({ appId: '', name: page.title.replace(/ \((\d{4} )?video game\)$/, ''), thumbUrl: page.thumbnail.source }));
}

async function searchCovers(query) {
  let steamError = null;
  try {
    const results = await searchSteamGames(query);
    if (results.length) return results;
  } catch (err) {
    steamError = err;
  }
  const results = await searchWikipediaGames(query);
  if (!results.length && steamError) throw steamError;
  return results;
}

/** Cover for a newly added game: online match by name, else null. Never blocks for long. */
async function autoCover(name) {
  const lookup = (async () => {
    const match = bestMatch(name, await searchCovers(name));
    if (!match) return null;
    return (await fetchSteamCover(match.appId)) || fetchImageFromAllowedHost(match.thumbUrl);
  })().catch(() => null);
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, 8000, null); });
  const cover = await Promise.race([lookup, timeout]);
  clearTimeout(timer);
  return cover;
}

function spawnDetached(command, args, cwd, onExit) {
  return new Promise((resolve) => {
    let settled = false;
    try {
      const child = spawn(command, args, { cwd, detached: true, stdio: 'ignore' });
      child.once('error', (err) => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: err && err.message ? err.message : String(err) });
      });
      child.once('spawn', () => {
        if (settled) return;
        settled = true;
        child.unref();
        if (onExit) {
          const started = Date.now();
          child.once('exit', () => onExit(Math.round((Date.now() - started) / 1000)));
        }
        resolve({ ok: true });
      });
    } catch (err) {
      resolve({ ok: false, error: err && err.message ? err.message : String(err) });
    }
  });
}

async function launchGame(id) {
  const game = store.get(id);
  if (!game) return { ok: false, error: 'Game not found.' };
  if (!fs.existsSync(game.path)) {
    return { ok: false, error: 'The game file is no longer at that path: ' + game.path };
  }

  const ext = path.extname(game.path).replace('.', '').toLowerCase();
  const dir = path.dirname(game.path);

  if (ext === 'exe') {
    const args = splitArgs(game.args);
    // Start inside the game's own folder so games that look for assets
    // relative to their working directory find them.
    const result = await spawnDetached(game.path, args, dir, (seconds) => {
      const updated = store.addPlayTime(id, seconds);
      if (updated && mainWindow) mainWindow.webContents.send('game:updated', updated);
    });
    if (!result.ok) return result;
    store.recordLaunch(id);
    return { ok: true };
  }

  if (ext === 'lnk' || ext === 'url') {
    const error = await shell.openPath(game.path);
    if (error) return { ok: false, error };
    store.recordLaunch(id);
    return { ok: true };
  }

  return { ok: false, error: 'Games must be .exe, .lnk or .url files.' };
}

/** Split a command-line style argument string, respecting double quotes. */
function splitArgs(input) {
  const args = [];
  const text = String(input || '').trim();
  if (!text) return args;
  let current = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      quoted = !quoted;
    } else if (!quoted && /\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) args.push(current);
  return args;
}

function registerIpc() {
  ipcMain.handle('games:list', () => store.list());

  ipcMain.handle('games:add', async (_event, input) => {
    try {
      const payload = { ...(input || {}) };
      if (!payload.cover && payload.path) {
        payload.cover = await autoCover(payload.name || defaultName(payload.path));
        if (payload.cover) {
          payload.coverKind = 'art';
        } else {
          payload.cover = await iconToDataUrl(payload.path);
          if (payload.cover) payload.coverKind = 'icon';
        }
      }
      return { ok: true, game: store.add(payload) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('games:addFromDialog', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Add a game',
      properties: ['openFile'],
      filters: [
        { name: 'Games', extensions: LAUNCHABLE },
        { name: 'All files', extensions: ['*'] }
      ]
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: true, canceled: true };
    const filePath = result.filePaths[0];
    try {
      const name = defaultName(filePath);
      const online = await autoCover(name);
      const cover = online || (await iconToDataUrl(filePath));
      const game = store.add({
        path: filePath,
        name,
        cover,
        coverKind: online ? 'art' : cover ? 'icon' : null
      });
      return { ok: true, game };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('games:update', (_event, id, patch) => {
    try {
      return { ok: true, game: store.update(id, patch) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('games:remove', (_event, id) => {
    return { ok: store.remove(id) };
  });

  ipcMain.handle('games:launch', (_event, id) => launchGame(id));

  ipcMain.handle('games:reveal', (_event, id) => {
    const game = store.get(id);
    if (!game) return { ok: false };
    shell.showItemInFolder(game.path);
    return { ok: true };
  });

  ipcMain.handle('cover:pick', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a cover image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: true, canceled: true };
    const dataUrl = imageToDataUrl(result.filePaths[0]);
    if (!dataUrl) return { ok: false, error: 'That image could not be read. Try a PNG or JPG.' };
    return { ok: true, cover: dataUrl };
  });


  ipcMain.handle('cover:searchOnline', async (_event, query) => {
    try {
      const results = await searchCovers(query);
      const best = bestMatch(query, results) || results[0];
      return { ok: true, results: best ? [best, ...results.filter((r) => r !== best)] : [] };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('cover:auto', async (_event, id) => {
    const game = store.get(id);
    if (!game || game.coverKind === 'art') return { ok: false };
    const cover = await autoCover(game.name);
    const now = store.get(id);
    // The person may have edited or removed the game while we were searching.
    if (!cover || !now || now.coverKind === 'art' || now.name !== game.name) return { ok: false };
    try {
      return { ok: true, game: store.update(id, { cover, coverKind: 'art' }) };
    } catch (_) {
      return { ok: false };
    }
  });

  ipcMain.handle('cover:google', (_event, query) =>
    shell.openExternal('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(String(query || '') + ' game cover')));

  ipcMain.handle('cover:fetchSteam', async (_event, appId) => {
    try {
      const cover = await fetchSteamCover(appId);
      if (!cover) return { ok: false, error: 'No background image was found for that game.' };
      return { ok: true, cover };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('cover:fetchUrl', async (_event, imageUrl) => {
    try {
      const cover = await fetchImageFromAllowedHost(imageUrl);
      if (!cover) return { ok: false, error: 'That image could not be downloaded.' };
      return { ok: true, cover };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });

  ipcMain.handle('cover:fromFile', async (_event, filePath) => {
    try {
      const dataUrl = imageToDataUrl(filePath, 500);
      if (!dataUrl) return { ok: false, error: 'That image could not be read.' };
      return { ok: true, cover: dataUrl };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

app.whenReady().then(() => {
  store = new GameStore(path.join(app.getPath('userData'), 'library.json'));
  Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

module.exports = { splitArgs };
