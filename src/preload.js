const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kyxel', {
  listVersions: () => ipcRenderer.invoke('versions:list'),
  createInstance: data => ipcRenderer.invoke('instance:create', data),
  importMods: id => ipcRenderer.invoke('mods:import', id),
  listMods: id => ipcRenderer.invoke('mods:list', id),
  openFolder: id => ipcRenderer.invoke('instance:open-folder', id),
  launch: data => ipcRenderer.invoke('game:launch', data),
  searchMods: data => ipcRenderer.invoke('market:search', data),
  installMod: data => ipcRenderer.invoke('market:install', data),
  curseForgeKeyStatus: () => ipcRenderer.invoke('curseforge:key-status'),
  setCurseForgeKey: key => ipcRenderer.invoke('curseforge:set-key', key),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setClientId: id => ipcRenderer.invoke('settings:set-client-id', id),
  loginMicrosoft: () => ipcRenderer.invoke('auth:login'),
  authStatus: () => ipcRenderer.invoke('auth:status'),
  logoutMicrosoft: () => ipcRenderer.invoke('auth:logout'),
  checkServices: () => ipcRenderer.invoke('services:check'),
  onGameLog: callback => ipcRenderer.on('game:log', (_event, line) => callback(line)),
  onGameClosed: callback => ipcRenderer.on('game:closed', (_event, code) => callback(code))
});
