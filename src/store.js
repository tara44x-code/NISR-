/* حفظ البيانات في مجلد بجانب البرنامج (محمول) */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class Store {
  constructor(dir, mirror) {
    this.dir = dir;
    this.mirror = mirror; // ملف النسخة التلقائية بجانب البرنامج
    this.restoredFrom = null;
    this.file = path.join(dir, 'nisr-data.json');
    this.photos = path.join(dir, 'photos');
    this.backups = path.join(dir, 'backups');
    this.logoFile = path.join(dir, 'logo.png');
    this.attachDir = path.join(dir, 'attachments');
    for (const d of [dir, this.photos, this.backups]) fs.mkdirSync(d, { recursive: true });
  }
  static hash(pw) { return crypto.createHash('sha256').update('NISR::' + String(pw)).digest('hex'); }

  readMain() {
    const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    if (!data || !Array.isArray(data.members)) throw new Error('bad');
    return data;
  }
  /* عند التشغيل: إذا ملف البيانات مفقود أو تالف، يسترجع تلقائياً من الملف اللي بجانب البرنامج أو من آخر نسخة يومية */
  recover() {
    let ok = false;
    if (fs.existsSync(this.file)) { try { this.readMain(); ok = true; } catch { /* تالف */ } }
    if (ok) return null;
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, path.join(this.backups, `damaged-${Date.now()}.json`));
    if (this.mirror && fs.existsSync(this.mirror)) {
      try { this.importBackup(fs.readFileSync(this.mirror, 'utf8'), true); this.dailyBackup(); this.restoredFrom = this.mirror; return this.mirror; } catch { /* جرّب اليومية */ }
    }
    const daily = fs.readdirSync(this.backups).filter((f) => /^nisr-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
    for (const f of daily) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(this.backups, f), 'utf8'));
        if (Array.isArray(d.members)) { this.writeMain(d); this.restoredFrom = f; return f; }
      } catch { /* التالية */ }
    }
    // لا توجد نسخة صالحة: الملف التالف محفوظ بمجلد backups ويبدأ البرنامج بملف جديد
    if (fs.existsSync(this.file)) { fs.unlinkSync(this.file); this.restoredFrom = 'damaged'; }
    return null;
  }
  load() {
    if (!fs.existsSync(this.file)) {
      return { version: 1, passwordHash: Store.hash('1234'), settings: null, members: [] };
    }
    const data = this.readMain();
    if (!data.passwordHash) data.passwordHash = Store.hash('1234');
    return data;
  }
  writeMain(data) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, this.file);
  }
  writeMirror() {
    if (!this.mirror || !fs.existsSync(this.file)) return false;
    const tmp = this.mirror + '.tmp';
    fs.writeFileSync(tmp, this.exportBackup(), 'utf8');
    fs.renameSync(tmp, this.mirror);
    return true;
  }
  save(data) {
    this.writeMain(data);
    this.dailyBackup();
  }
  dailyBackup() {
    const day = new Date().toISOString().slice(0, 10);
    const target = path.join(this.backups, `nisr-${day}.json`);
    if (!fs.existsSync(target)) {
      fs.copyFileSync(this.file, target);
      const all = fs.readdirSync(this.backups).filter((f) => /^nisr-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
      while (all.length > 14) fs.unlinkSync(path.join(this.backups, all.shift()));
    }
  }
  /* اسم ملف الصورة = اسم المنتسب (بدون الامتداد)؛ يحذف الرموز غير المسموحة بأسماء الملفات */
  static safeName(s) { return path.basename(String(s || '')).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\.+$/, '').trim().slice(0, 120); }
  photoPath(key) { return path.join(this.photos, `${Store.safeName(key) || 'photo'}.jpg`); }
  renamePhoto(a, b) {
    const pa = this.photoPath(a), pb = this.photoPath(b);
    if (pa === pb || !fs.existsSync(pa)) return false;
    fs.renameSync(pa, pb);
    return true;
  }
  savePhoto(id, dataUrl) {
    const m = /^data:image\/\w+;base64,(.+)$/.exec(dataUrl || '');
    if (!m) return false;
    fs.writeFileSync(this.photoPath(id), Buffer.from(m[1], 'base64'));
    return true;
  }
  getPhoto(id) {
    const p = this.photoPath(id);
    if (!fs.existsSync(p)) return null;
    return 'data:image/jpeg;base64,' + fs.readFileSync(p).toString('base64');
  }
  deletePhoto(id) { const p = this.photoPath(id); if (fs.existsSync(p)) fs.unlinkSync(p); }

  /* نسخة احتياطية كاملة بملف واحد (بيانات + صور) */
  /* مرفقات المنتسب: NISR-Data/attachments/<id>/ */
  memberAttachDir(id) { return path.join(this.attachDir, Store.safeName(id) || 'x'); }
  addAttachments(id, files) {
    const dir = this.memberAttachDir(id);
    fs.mkdirSync(dir, { recursive: true });
    return files.map((f) => {
      const base = Store.safeName(path.basename(f)) || 'file';
      const stored = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${base}`;
      fs.copyFileSync(f, path.join(dir, stored));
      return { name: path.basename(f), file: stored, size: fs.statSync(f).size, addedAt: new Date().toISOString() };
    });
  }
  attachmentPath(id, file) { return path.join(this.memberAttachDir(id), Store.safeName(file)); }
  deleteAttachment(id, file) { const p = this.attachmentPath(id, file); if (fs.existsSync(p)) fs.unlinkSync(p); }
  deleteAllAttachments(id) { const d = this.memberAttachDir(id); if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true }); }
  exportBackup(withAttachments) {
    const data = this.load();
    const photos = {};
    for (const f of fs.readdirSync(this.photos)) {
      if (f.endsWith('.jpg')) photos[f.slice(0, -4)] = fs.readFileSync(path.join(this.photos, f)).toString('base64');
    }
    const logo = fs.existsSync(this.logoFile) ? fs.readFileSync(this.logoFile).toString('base64') : null;
    let attachments = null;
    if (withAttachments && fs.existsSync(this.attachDir)) {
      attachments = {};
      for (const id of fs.readdirSync(this.attachDir)) {
        const d = path.join(this.attachDir, id);
        if (!fs.statSync(d).isDirectory()) continue;
        for (const f of fs.readdirSync(d)) attachments[`${id}/${f}`] = fs.readFileSync(path.join(d, f)).toString('base64');
      }
    }
    return JSON.stringify({ nisrBackup: 1, createdAt: new Date().toISOString(), unit: data.settings && data.settings.org2, data, photos, logo, attachments });
  }
  importBackup(text, silent) {
    const b = JSON.parse(text);
    if (!b || b.nisrBackup !== 1 || !b.data || !Array.isArray(b.data.members)) throw new Error('الملف ليس نسخة احتياطية صحيحة لبرنامج نسر');
    if (!silent && fs.existsSync(this.file)) fs.copyFileSync(this.file, path.join(this.backups, `before-restore-${Date.now()}.json`));
    this.writeMain(b.data);
    for (const [id, b64] of Object.entries(b.photos || {})) fs.writeFileSync(this.photoPath(id), Buffer.from(b64, 'base64'));
    if (b.logo) fs.writeFileSync(this.logoFile, Buffer.from(b.logo, 'base64'));
    for (const [k, b64] of Object.entries(b.attachments || {})) {
      const [id, f] = k.split('/');
      const dir = this.memberAttachDir(id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, Store.safeName(f)), Buffer.from(b64, 'base64'));
    }
    return b.data;
  }
}
module.exports = { Store };
