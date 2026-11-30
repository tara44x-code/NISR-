const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('api', {
  login: call('auth:login'),
  lock: call('auth:lock'),
  changePassword: call('auth:change'),
  loadData: call('data:load'),
  saveData: call('data:save'),
  dataPath: call('data:path'),
  dataInfo: call('data:info'),
  mirrorNow: call('data:mirrorNow'),
  logoData: call('asset:logo'),
  openDataFolder: call('data:open'),
  savePhoto: call('photo:save'),
  getPhoto: call('photo:get'),
  deletePhoto: call('photo:delete'),
  renamePhoto: call('photo:rename'),
  exportExcel: call('export:excel'),
  exportWord: call('export:word'),
  exportWordList: call('export:wordList'),
  exportPdf: call('export:pdf'),
  printHtml: call('print:html'),
  backupExport: call('backup:export'),
  backupImport: call('backup:import'),
});
