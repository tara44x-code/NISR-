/* منطق البرنامج المشترك: التواريخ، الرتب، الاستحقاق. يعمل في الواجهة وفي Node للاختبار */
(function (root) {
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  function toWesternDigits(s) {
    return String(s ?? '').replace(/[٠-٩۰-۹]/g, (d) => {
      let i = AR_DIGITS.indexOf(d);
      if (i < 0) i = FA_DIGITS.indexOf(d);
      return String(i);
    });
  }
  function onlyDigits(s) { return toWesternDigits(s).replace(/\D+/g, ''); }
  function hasDigits(s) { return /[0-9٠-٩۰-۹]/.test(String(s ?? '')); }
  const pad = (n) => String(n).padStart(2, '0');

  /* يقبل 12/3/26 أو 12-3-2026 أو ١٢/٣/٢٦ ويرجع yyyy-mm-dd أو null */
  function parseDate(input) {
    const s = toWesternDigits(input).trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    let d, mo, y;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      m = s.match(/^(\d{1,2})[\/\-.\s](\d{1,2})[\/\-.\s](\d{2}|\d{4})$/);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3];
      if (m[3].length === 2) {
        const cur = new Date().getFullYear() % 100;
        y += y <= cur + 10 ? 2000 : 1900;
      }
    }
    if (mo < 1 || mo > 12 || d < 1 || y < 1900 || y > 2100) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCDate() !== d) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }
  function addPeriod(iso, years, months) {
    const [y, m, d] = iso.split('-').map(Number);
    const total = (m - 1) + (months || 0);
    const ny = y + (years || 0) + Math.floor(total / 12);
    const nm = ((total % 12) + 12) % 12;
    const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return `${ny}-${pad(nm + 1)}-${pad(Math.min(d, last))}`;
  }
  /* إضافة/طرح سنين وأشهر وأيام (تقبل قيم سالبة) */
  function addYMD(iso, y, m, d) {
    let r = addPeriod(iso, y || 0, m || 0);
    if (d) {
      const [yy, mm, dd] = r.split('-').map(Number);
      const t = new Date(Date.UTC(yy, mm - 1, dd + d));
      r = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
    }
    return r;
  }
  /* الفرق بين تاريخين بالسنين والأشهر والأيام */
  function diffYMD(a, b) {
    if (!a || !b || b < a) return { y: 0, m: 0, d: 0 };
    const [y1, m1, d1] = a.split('-').map(Number);
    const [y2, m2, d2] = b.split('-').map(Number);
    let y = y2 - y1, m = m2 - m1, d = d2 - d1;
    if (d < 0) { m -= 1; d += new Date(Date.UTC(y2, m2 - 1, 0)).getUTCDate(); }
    if (m < 0) { y -= 1; m += 12; }
    return { y, m, d };
  }
  function fmtYMD(p) {
    if (!p) return '—';
    const parts = [];
    if (p.y) parts.push(`${p.y} سنة`);
    if (p.m) parts.push(`${p.m} شهر`);
    if (p.d) parts.push(`${p.d} يوم`);
    return parts.length ? parts.join(' و ') : '0';
  }
  function todayISO() {
    const t = new Date();
    return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  }

  const DEFAULT_SETTINGS = {
    ranks: [
      { name: 'شرطي', years: 0 },
      { name: 'ش.اول', years: 1 },
      { name: 'ن.عريف', years: 2 },
      { name: 'عريف', years: 3 },
      { name: 'ر.عرفاء', years: 3 },
      { name: 'مفوض د8', years: 3 },
      { name: 'مفوض د7', years: 3 },
      { name: 'مفوض د6', years: 3 },
      { name: 'مفوض د5', years: 3 },
      { name: 'مفوض د4', years: 3 },
      { name: 'مفوض د3', years: 3 },
      { name: 'مفوض د2', years: 3 },
      { name: 'مفوض د1', years: 3 },
    ],
    cycles: { janDay: 9, julDay: 14 },
    groupSplitRank: 'عريف',
    autoLockMinutes: 10,
    org1: 'مديرية أمن الأفراد',
    org2: 'قسم أمن أفراد بغداد الكرخ',
  };
  const STATUSES = ['مستمر بالخدمة', 'منقول', 'متقاعد', 'مفصول', 'متوفى'];
  const GOVERNORATES = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'ديالى', 'الأنبار', 'صلاح الدين', 'بابل', 'كربلاء', 'النجف', 'واسط', 'القادسية', 'ميسان', 'ذي قار', 'المثنى', 'حلبجة'];

  function rankIndex(settings, name) { return settings.ranks.findIndex((r) => r.name === name); }

  function sortedPromotions(m) {
    return (m.promotions || []).filter((p) => p.rank && p.date).slice().sort((a, b) => a.date.localeCompare(b.date));
  }
  function firstAppointDate(m) {
    const ds = (m.appointments || []).map((a) => a.date).filter(Boolean).sort();
    return m.appointDate || ds[0] || null;
  }
  function currentRank(m, settings) {
    const ps = sortedPromotions(m);
    if (ps.length) return ps[ps.length - 1].rank;
    return m.startRank || settings.ranks[0].name;
  }
  function lastRankDate(m) {
    const ps = sortedPromotions(m);
    if (ps.length) return ps[ps.length - 1].date;
    return firstAppointDate(m);
  }
  function penaltyMonths(m, since) {
    return (m.penalties || [])
      .filter((p) => !since || !p.date || p.date >= since)
      .reduce((s, p) => s + (parseInt(p.months, 10) || 0), 0);
  }
  /* مجموع القدم الممنوح (اختياري) — since: يُحتسب فقط القدم الممنوح خلال الرتبة الحالية */
  function qadamTotal(m, since) {
    const t = { y: 0, m: 0, d: 0 };
    for (const q of m.qadam || []) {
      if (since && q.date && q.date < since) continue;
      t.y += parseInt(q.years, 10) || 0; t.m += parseInt(q.months, 10) || 0; t.d += parseInt(q.days, 10) || 0;
    }
    t.m += Math.floor(t.d / 30); t.d %= 30;
    t.y += Math.floor(t.m / 12); t.m %= 12;
    return t;
  }
  const isZero = (p) => !p.y && !p.m && !p.d;
  /* الخدمة: من تاريخ التعيين لغاية اليوم + القدم = الخدمة الفعلية */
  function serviceInfo(m, asOf) {
    const from = firstAppointDate(m);
    const to = asOf || todayISO();
    const q = qadamTotal(m);
    if (!from) return { from: null, service: null, qadam: q, actual: null };
    const service = diffYMD(from, to);
    const actual = diffYMD(addYMD(from, -q.y, -q.m, -q.d), to);
    return { from, service, qadam: q, actual };
  }
  /* معلومات الترقية القادمة */
  function nextPromotion(m, settings) {
    const cur = currentRank(m, settings);
    const idx = rankIndex(settings, cur);
    const from = lastRankDate(m);
    if (idx < 0 || idx >= settings.ranks.length - 1) return { current: cur, next: null, from, due: null, delay: 0, qadam: null };
    const next = settings.ranks[idx + 1];
    if (!from) return { current: cur, next: next.name, from: null, due: null, delay: 0, qadam: null };
    const delay = penaltyMonths(m, from);
    const q = qadamTotal(m, from);
    const due = addYMD(addPeriod(from, next.years, delay), -q.y, -q.m, -q.d);
    return { current: cur, next: next.name, from, due, delay, qadam: isZero(q) ? null : q };
  }
  function cycleDate(settings, year, cycle) {
    return cycle === 'jan' ? `${year}-01-${pad(settings.cycles.janDay)}` : `${year}-07-${pad(settings.cycles.julDay)}`;
  }
  function isActive(m) { return !m.status || m.status === STATUSES[0]; }

  /* group: 'all' | 'low' (أقل من رتبة الفصل) | 'high' (رتبة الفصل فما فوق) | اسم رتبة */
  function eligibleList(members, settings, year, cycle, group) {
    const date = cycleDate(settings, year, cycle);
    const split = Math.max(0, rankIndex(settings, settings.groupSplitRank));
    return members
      .filter(isActive)
      .map((m) => ({ m, info: nextPromotion(m, settings) }))
      .filter(({ info }) => info.next && info.due && info.due <= date)
      .filter(({ info }) => {
        const ni = rankIndex(settings, info.next);
        if (!group || group === 'all') return true;
        if (group === 'low') return ni < split;
        if (group === 'high') return ni >= split;
        return info.next === group;
      })
      .sort((a, b) => rankIndex(settings, b.info.next) - rankIndex(settings, a.info.next) || a.info.due.localeCompare(b.info.due));
  }
  function upcomingCycle(settings, fromISO) {
    const t = fromISO || todayISO();
    const y = +t.slice(0, 4);
    for (const [yy, c] of [[y, 'jan'], [y, 'jul'], [y + 1, 'jan']]) {
      if (cycleDate(settings, yy, c) >= t) return { year: yy, cycle: c, date: cycleDate(settings, yy, c) };
    }
  }

  const api = {
    toWesternDigits, onlyDigits, hasDigits, parseDate, fmtDate, addPeriod, addYMD, diffYMD, fmtYMD, todayISO, qadamTotal, serviceInfo,
    DEFAULT_SETTINGS, STATUSES, GOVERNORATES, rankIndex, sortedPromotions, currentRank, lastRankDate,
    penaltyMonths, nextPromotion, cycleDate, eligibleList, upcomingCycle, isActive, firstAppointDate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
