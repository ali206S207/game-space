'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('gameSpace', {
  listGames: () => ipcRenderer.invoke('games:list'),
  addGame: (input) => ipcRenderer.invoke('games:add', input),
  addGameFromDialog: () => ipcRenderer.invoke('games:addFromDialog'),
  updateGame: (id, patch) => ipcRenderer.invoke('games:update', id, patch),
  removeGame: (id) => ipcRenderer.invoke('games:remove', id),
  launchGame: (id) => ipcRenderer.invoke('games:launch', id),
  revealGame: (id) => ipcRenderer.invoke('games:reveal', id),
  pickCover: () => ipcRenderer.invoke('cover:pick'),
  coverFromFile: (filePath) => ipcRenderer.invoke('cover:fromFile', filePath),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch (_) {
      return '';
    }
  }
});
