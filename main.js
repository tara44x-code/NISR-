const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Store } = require('./src/store');
const { buildXlsx, readXlsx } = require('./src/xlsx');
const { buildWord, buildListWord } = require('./src/word');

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
  win.once('ready-to-show', () => { win.maximize(); win.show(); fitZoom(); });
  win.on('resize', fitZoom);
  win.webContents.on('did-finish-load', fitZoom);
}

// الاحتواء التلقائي: تكبير/تصغير الواجهة حسب حجم الشاشة والنافذة
let zoomPref = 'auto';
function fitZoom() {
  if (!win || win.isDestroyed()) return;
  if (zoomPref === 'auto') {
    const [w, h] = win.getContentSize();
    win.webContents.setZoomFactor(Math.max(0.6, Math.min(1.35, Math.min(w / 1440, h / 860))));
  } else win.webContents.setZoomFactor(+zoomPref || 1);
}
ipcMain.handle('ui:zoom', (_e, pref) => { zoomPref = String(pref || 'auto'); fitZoom(); return true; });

const MIRROR_NAME = 'نسر-نسخة-تلقائية.nisr';
app.whenReady().then(() => {
  try { store = new Store(path.join(baseDir, 'NISR-Data'), path.join(baseDir, MIRROR_NAME)); }
  catch { const d = path.join(app.getPath('userData'), 'NISR-Data'); store = new Store(d, path.join(d, MIRROR_NAME)); }
  try { store.recover(); } catch { /* يكمل بدون استرجاع */ }
  try { store.writeMirror(); } catch { /* */ }
  createWindow();
});

// تحديث الملف اللي بجانب البرنامج بعد كل حفظ (بعد ثانيتين من آخر تعديل)
let mirrorTimer;
function scheduleMirror() {
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => { try { store.writeMirror(); } catch { /* */ } }, 2000);
}
app.on('window-all-closed', () => { clearTimeout(mirrorTimer); try { store.writeMirror(); } catch { /* */ } app.quit(); });

const guard = (fn) => async (...args) => { if (!unlocked) throw new Error('locked'); return fn(...args); };
const stripHash = (d) => { const { passwordHash, ...rest } = d; return rest; };
// الشعار: المخصص (NISR-Data/logo.png) إن وجد، وإلا الافتراضي
const logo = () => (store && fs.existsSync(store.logoFile) ? fs.readFileSync(store.logoFile) : fs.readFileSync(path.join(__dirname, 'assets', 'logo-small.png')));
const logoUrl = () => 'data:image/png;base64,' + logo().toString('base64');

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
  scheduleMirror();
  return { ok: true };
}));

ipcMain.handle('data:load', guard(() => stripHash(store.load())));
ipcMain.handle('data:save', guard((_e, data) => {
  const cur = store.load();
  store.save({ ...data, passwordHash: cur.passwordHash });
  scheduleMirror();
  return true;
}));
ipcMain.handle('asset:logo', () => logoUrl());
ipcMain.handle('logo:set', guard((_e, dataUrl) => {
  const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl || '');
  if (!m) return false;
  fs.writeFileSync(store.logoFile, Buffer.from(m[1], 'base64'));
  scheduleMirror();
  return logoUrl();
}));
ipcMain.handle('logo:reset', guard(() => { if (fs.existsSync(store.logoFile)) fs.unlinkSync(store.logoFile); scheduleMirror(); return logoUrl(); }));

// ===== توحيد الموقف: قراءة حزم المديريات (بدون الصور) والاحتفاظ بالصور مؤقتاً =====
const mergeCache = new Map();
ipcMain.handle('merge:read', guard(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر حزمة/حزم المديريات', properties: ['openFile', 'multiSelections'], filters: [{ name: 'NISR', extensions: ['nisr', 'json'] }] });
  if (r.canceled) return null;
  const out = [];
  for (const f of r.filePaths) {
    try {
      const b = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (!b || !b.data || !Array.isArray(b.data.members)) throw new Error('ليس ملف نسر صالح');
      const token = `${Date.now()}-${out.length}`;
      mergeCache.set(token, b.photos || {});
      out.push({ token, file: path.basename(f), unit: b.unit || (b.data.settings && b.data.settings.org2) || '', createdAt: b.createdAt, members: b.data.members });
    } catch (err) { out.push({ file: path.basename(f), error: err.message }); }
  }
  return out;
}));
ipcMain.handle('merge:photo', guard((_e, token, srcKey, dstKey) => {
  const ph = mergeCache.get(token);
  if (!ph || !ph[srcKey]) return false;
  fs.writeFileSync(store.photoPath(dstKey), Buffer.from(ph[srcKey], 'base64'));
  scheduleMirror();
  return true;
}));
ipcMain.handle('merge:done', guard(() => { mergeCache.clear(); return true; }));
ipcMain.handle('excel:read', guard(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر ملف Excel', properties: ['openFile'], filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { file: path.basename(r.filePaths[0]), rows: readXlsx(fs.readFileSync(r.filePaths[0])) };
}));
ipcMain.handle('data:path', guard(() => store.dir));
ipcMain.handle('data:open', guard(() => shell.openPath(store.dir)));
ipcMain.handle('data:info', guard(() => ({ dir: store.dir, mirror: store.mirror, restoredFrom: store.restoredFrom })));
ipcMain.handle('data:mirrorNow', guard(() => store.writeMirror()));
ipcMain.handle('photo:save', guard((_e, id, url) => { const r = store.savePhoto(id, url); scheduleMirror(); return r; }));
ipcMain.handle('photo:get', guard((_e, id) => store.getPhoto(id)));
ipcMain.handle('photo:delete', guard((_e, id) => { store.deletePhoto(id); scheduleMirror(); }));
ipcMain.handle('photo:rename', guard((_e, a, b) => { const r = store.renamePhoto(a, b); scheduleMirror(); return r; }));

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

ipcMain.handle('export:wordList', guard(async (_e, title, headers, rows, settings, name) => {
  const file = await askSave(name || 'قائمة.docx', [{ name: 'Word', extensions: ['docx'] }]);
  if (!file) return null;
  fs.writeFileSync(file, await buildListWord(title, headers, rows, settings, logo()));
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

ipcMain.handle('attach:add', guard(async (_e, id) => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر المرفقات', properties: ['openFile', 'multiSelections'], filters: [{ name: 'صور ومستندات', extensions: ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx', 'tif', 'tiff'] }, { name: 'كل الملفات', extensions: ['*'] }] });
  if (r.canceled || !r.filePaths.length) return [];
  return store.addAttachments(id, r.filePaths);
}));
ipcMain.handle('attach:open', guard(async (_e, id, file) => {
  const p = store.attachmentPath(id, file);
  if (!fs.existsSync(p)) return false;
  await shell.openPath(p);
  return true;
}));
ipcMain.handle('attach:delete', guard((_e, id, file) => { store.deleteAttachment(id, file); return true; }));
ipcMain.handle('attach:deleteAll', guard((_e, id) => { store.deleteAllAttachments(id); return true; }));

ipcMain.handle('backup:export', guard(async (_e, name, withAttachments) => {
  const d = new Date().toISOString().slice(0, 10);
  const file = await askSave(name || `نسخة-نسر-${d}.nisr`, [{ name: 'NISR Backup', extensions: ['nisr'] }]);
  if (!file) return null;
  fs.writeFileSync(file, store.exportBackup(!!withAttachments), 'utf8');
  return file;
}));
ipcMain.handle('backup:import', guard(async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'NISR Backup', extensions: ['nisr', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const data = store.importBackup(fs.readFileSync(r.filePaths[0], 'utf8'));
  scheduleMirror();
  return stripHash(data);
}));
