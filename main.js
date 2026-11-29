const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Store } = require('./src/store');
const { buildXlsx } = require('./src/xlsx');
const { buildWord } = require('./src/word');

// المجلد المحمول: بجانب ملف exe (عند التشغيل من الفلاشة)
const baseDir = process.env.PORTABLE_EXECUTABLE_DIR || (app.isPackaged ? path.dirname(process.execPath) : __dirname);
let store;
let win;
let unlocked = false;

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 1100, minHeight: 700,
    backgroundColor: '#05070d', show: false, title: 'نسر — منظومة شؤون المنتسبين',
    icon: path.join(__dirname, 'assets', 'logo.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
}

app.whenReady().then(() => {
  try { store = new Store(path.join(baseDir, 'NISR-Data')); }
  catch { store = new Store(path.join(app.getPath('userData'), 'NISR-Data')); }
  createWindow();
});
app.on('window-all-closed', () => app.quit());

const guard = (fn) => async (...args) => { if (!unlocked) throw new Error('locked'); return fn(...args); };
const stripHash = (d) => { const { passwordHash, ...rest } = d; return rest; };
const logo = () => fs.readFileSync(path.join(__dirname, 'assets', 'logo-small.png'));

ipcMain.handle('auth:login', (_e, pw) => {
  const ok = Store.hash(pw) === store.load().passwordHash;
  unlocked = ok;
  return ok;
});
ipcMain.handle('auth:lock', () => { unlocked = false; return true; });
ipcMain.handle('auth:change', guard((_e, oldPw, newPw) => {
  const d = store.load();
  if (Store.hash(oldPw) !== d.passwordHash) return { ok: false, msg: 'كلمة السر الحالية غير صحيحة' };
  if (!newPw || String(newPw).length < 4) return { ok: false, msg: 'كلمة السر الجديدة يجب أن تكون 4 خانات على الأقل' };
  d.passwordHash = Store.hash(newPw);
  store.save(d);
  return { ok: true };
}));

ipcMain.handle('data:load', guard(() => stripHash(store.load())));
ipcMain.handle('data:save', guard((_e, data) => {
  const cur = store.load();
  store.save({ ...data, passwordHash: cur.passwordHash });
  return true;
}));
ipcMain.handle('asset:logo', () => 'data:image/png;base64,' + logo().toString('base64'));
ipcMain.handle('data:path', guard(() => store.dir));
ipcMain.handle('data:open', guard(() => shell.openPath(store.dir)));
ipcMain.handle('photo:save', guard((_e, id, url) => store.savePhoto(id, url)));
ipcMain.handle('photo:get', guard((_e, id) => store.getPhoto(id)));
ipcMain.handle('photo:delete', guard((_e, id) => store.deletePhoto(id)));

async function askSave(defaultName, filters) {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), defaultName), filters });
  return r.canceled ? null : r.filePath;
}

ipcMain.handle('export:excel', guard(async (_e, sheets, name) => {
  const file = await askSave(name || 'المنتسبين.xlsx', [{ name: 'Excel', extensions: ['xlsx'] }]);
  if (!file) return null;
  fs.writeFileSync(file, buildXlsx(sheets));
  shell.showItemInFolder(file);
  return file;
}));
ipcMain.handle('export:word', guard(async (_e, members, settings, name) => {
  const file = await askSave(name || 'استمارات المنتسبين.docx', [{ name: 'Word', extensions: ['docx'] }]);
  if (!file) return null;
  fs.writeFileSync(file, await buildWord(members, settings, logo()));
  shell.showItemInFolder(file);
  return file;
}));

async function htmlWindow(html) {
  const tmp = path.join(os.tmpdir(), `nisr-print-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await w.loadFile(tmp);
  return { w, tmp };
}
ipcMain.handle('export:pdf', guard(async (_e, html, name) => {
  const file = await askSave(name || 'استمارات المنتسبين.pdf', [{ name: 'PDF', extensions: ['pdf'] }]);
  if (!file) return null;
  const { w, tmp } = await htmlWindow(html);
  try {
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
    fs.writeFileSync(file, pdf);
  } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
  shell.openPath(file);
  return file;
}));
ipcMain.handle('print:html', guard(async (_e, html) => {
  const { w, tmp } = await htmlWindow(html);
  return new Promise((resolve) => {
    w.webContents.print({ printBackground: true }, (ok) => { w.destroy(); fs.rmSync(tmp, { force: true }); resolve(ok); });
  });
}));

ipcMain.handle('backup:export', guard(async () => {
  const d = new Date().toISOString().slice(0, 10);
  const file = await askSave(`نسخة-نسر-${d}.nisr`, [{ name: 'NISR Backup', extensions: ['nisr'] }]);
  if (!file) return null;
  fs.writeFileSync(file, store.exportBackup(), 'utf8');
  return file;
}));
ipcMain.handle('backup:import', guard(async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'NISR Backup', extensions: ['nisr', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const data = store.importBackup(fs.readFileSync(r.filePaths[0], 'utf8'));
  return stripHash(data);
}));
