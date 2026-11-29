/* حفظ البيانات في مجلد بجانب البرنامج (محمول) */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'nisr-data.json');
    this.photos = path.join(dir, 'photos');
    this.backups = path.join(dir, 'backups');
    for (const d of [dir, this.photos, this.backups]) fs.mkdirSync(d, { recursive: true });
  }
  static hash(pw) { return crypto.createHash('sha256').update('NISR::' + String(pw)).digest('hex'); }

  load() {
    if (!fs.existsSync(this.file)) {
      return { version: 1, passwordHash: Store.hash('1234'), settings: null, members: [] };
    }
    const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    if (!data.passwordHash) data.passwordHash = Store.hash('1234');
    return data;
  }
  save(data) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, this.file);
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
  photoPath(id) { return path.join(this.photos, `${String(id).replace(/[^\w-]/g, '')}.jpg`); }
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
  exportBackup() {
    const data = this.load();
    const photos = {};
    for (const f of fs.readdirSync(this.photos)) {
      if (f.endsWith('.jpg')) photos[f.slice(0, -4)] = fs.readFileSync(path.join(this.photos, f)).toString('base64');
    }
    return JSON.stringify({ nisrBackup: 1, createdAt: new Date().toISOString(), data, photos });
  }
  importBackup(text) {
    const b = JSON.parse(text);
    if (!b || b.nisrBackup !== 1 || !b.data || !Array.isArray(b.data.members)) throw new Error('الملف ليس نسخة احتياطية صحيحة لبرنامج نسر');
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, path.join(this.backups, `before-restore-${Date.now()}.json`));
    this.save(b.data);
    for (const [id, b64] of Object.entries(b.photos || {})) fs.writeFileSync(this.photoPath(id), Buffer.from(b64, 'base64'));
    return b.data;
  }
}
module.exports = { Store };
