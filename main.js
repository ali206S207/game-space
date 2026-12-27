'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { GameStore, defaultName } = require('./src/store');

const LAUNCHABLE = ['exe', 'bat', 'cmd', 'lnk', 'url'];

let mainWindow = null;
let store = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0f17',
    show: false,
    title: 'Game Space',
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

function spawnDetached(command, args, cwd) {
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

  if (ext === 'exe' || ext === 'bat' || ext === 'cmd') {
    const args = splitArgs(game.args);
    // Start inside the game's own folder so games that look for assets
    // relative to their working directory find them.
    const result = await spawnDetached(game.path, args, dir);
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

  return { ok: false, error: 'Games must be .exe, .bat, .cmd, .lnk or .url files.' };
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
        payload.cover = await iconToDataUrl(payload.path);
        if (payload.cover) payload.coverKind = 'icon';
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
      const cover = await iconToDataUrl(filePath);
      const game = store.add({
        path: filePath,
        name: defaultName(filePath),
        cover,
        coverKind: cover ? 'icon' : null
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
