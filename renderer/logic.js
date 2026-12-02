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
    let months = (y2 - y1) * 12 + (m2 - m1);
    if (d2 < d1) months -= 1;
    let anchor = addPeriod(a, 0, months);
    if (anchor > b) { months -= 1; anchor = addPeriod(a, 0, months); }
    const ms = (x) => { const [yy, mm, dd] = x.split('-').map(Number); return Date.UTC(yy, mm - 1, dd); };
    const d = Math.round((ms(b) - ms(anchor)) / 86400000);
    return { y: Math.floor(months / 12), m: months % 12, d };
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

  const OFFICER_RANKS = ['ملازم', 'ملازم أول', 'نقيب', 'رائد', 'مقدم', 'عقيد', 'عميد', 'لواء', 'فريق', 'فريق أول']
    .map((name, i) => ({ name, years: i === 0 ? 0 : 4, group: 'officer' }));
  const CIVIL_RANKS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n, i) => ({ name: `موظف د${n}`, years: i === 0 ? 0 : 4, group: 'civil' }));
  const GROUPS = { nco: 'المراتب', officer: 'الضباط', civil: 'الموظفين المدنيين' };
  /* صنف المنتسب */
  const CATEGORIES = { nco: 'منتسب (مراتب)', officer: 'ضابط', civil: 'موظف مدني', contract: 'شرطي عقد' };
  const CONTRACT_RANK = 'شرطي عقد';
  const ORDINALS = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة', 'الثالثة عشرة', 'الرابعة عشرة', 'الخامسة عشرة', 'السادسة عشرة', 'السابعة عشرة', 'الثامنة عشرة', 'التاسعة عشرة', 'العشرون'];
  const MAX_ALLOWANCES = 20;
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
    ].map((r) => ({ ...r, group: 'nco' })).concat(OFFICER_RANKS, CIVIL_RANKS),
    cycles: { janDay: 9, julDay: 14 },
    groupSplitRank: 'عريف',
    autoLockMinutes: 10,
    retireAgeNco: 60,
    retireAgeOfficer: 60,
    retireAgeCivil: 60,
    allowanceYears: { nco: 1, officer: 1, civil: 1 },
    retireWarnMonths: 12,
    requiredFields: ['photo', 'idNo', 'birthDate', 'appointDate', 'rankDate', 'address', 'unit'],
    branches: [],
    escapeDays: { officer: 10, nco: 15, civil: 15, contract: 15 },
    statuses: null,
    org1: 'مديرية أمن الأفراد',
    org2: 'قسم أمن أفراد بغداد الكرخ',
  };
  const STATUSES = ['مستمر بالخدمة', 'منقول', 'متقاعد', 'مفصول', 'مطرود', 'هارب من الخدمة', 'شهيد', 'متوفى'];
  const GOVERNORATES = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'ديالى', 'الأنبار', 'صلاح الدين', 'بابل', 'كربلاء', 'النجف', 'واسط', 'القادسية', 'ميسان', 'ذي قار', 'المثنى', 'حلبجة'];

  function rankIndex(settings, name) { return settings.ranks.findIndex((r) => r.name === name); }
  const groupOf = (r) => (r && r.group) || 'nco';
  /* الرتبة التالية ضمن نفس الفئة (مراتب / ضباط) */
  function nextRankOf(settings, name) {
    const i = rankIndex(settings, name);
    if (i < 0) return null;
    const n = settings.ranks[i + 1];
    return n && groupOf(n) === groupOf(settings.ranks[i]) ? n : null;
  }
  /* رتب يمكن الترقية إليها (ليست أول رتبة بفئتها) */
  function promotableRanks(settings) {
    return settings.ranks.filter((r, i) => i > 0 && groupOf(settings.ranks[i - 1]) === groupOf(r));
  }
  /* إكمال إعدادات قديمة: فئة الرتب + رتب الضباط */
  /* الحالات قابلة للتعديل: toField = تتطلب «جهة إليها»، inLists = يظهر بالترقيات والعلاوات */
  const ACTIVE = 'مستمر بالخدمة';
  const ABSENT = 'غائب';
  const ESCAPED = 'هارب من الخدمة';
  const DEFAULT_STATUSES = [
    { name: ACTIVE, toField: false, inLists: true, fixed: true },
    { name: 'غائب', toField: false, inLists: true },
    { name: 'تنسيب', toField: true, inLists: true }, { name: 'تكليف', toField: true, inLists: true },
    { name: 'منقول', toField: true, inLists: false }, { name: 'متقاعد', toField: false, inLists: false },
    { name: 'مفصول', toField: false, inLists: false }, { name: 'مطرود', toField: false, inLists: false },
    { name: 'هارب من الخدمة', toField: false, inLists: false }, { name: 'شهيد', toField: false, inLists: false },
    { name: 'متوفى', toField: false, inLists: false },
  ];
  const statusList = (settings) => (settings && settings.statuses) || DEFAULT_STATUSES;
  const statusCfg = (settings, name) => statusList(settings).find((x) => x.name === (name || ACTIVE)) || { name, toField: false, inLists: false };
  function normalizeSettings(st) {
    const out = { ...DEFAULT_SETTINGS, ...(st || {}) };
    out.statuses = (out.statuses && out.statuses.length ? out.statuses : DEFAULT_STATUSES).map((x) => ({ ...x }));
    if (!out.statuses.some((x) => x.name === ACTIVE)) out.statuses.unshift({ ...DEFAULT_STATUSES[0] });
    if (!out.statuses.some((x) => x.name === ABSENT)) out.statuses.splice(1, 0, { name: ABSENT, toField: false, inLists: true });
    out.branches = out.branches || [];
    out.escapeDays = { ...DEFAULT_SETTINGS.escapeDays, ...(out.escapeDays || {}) };
    out.cycles = { ...DEFAULT_SETTINGS.cycles, ...(out.cycles || {}) };
    out.ranks = (out.ranks || DEFAULT_SETTINGS.ranks).map((r) => ({ ...r, group: groupOf(r) }));
    if (!out.ranks.some((r) => r.group === 'officer')) out.ranks = out.ranks.concat(OFFICER_RANKS.filter((o) => !out.ranks.some((r) => r.name === o.name)));
    if (!out.ranks.some((r) => r.name === 'فريق أول')) {
      const i = out.ranks.findIndex((r) => r.name === 'فريق');
      if (i >= 0) out.ranks.splice(i + 1, 0, { name: 'فريق أول', years: 4, group: 'officer' });
    }
    if (!out.ranks.some((r) => r.group === 'civil')) out.ranks = out.ranks.concat(CIVIL_RANKS.filter((o) => !out.ranks.some((r) => r.name === o.name)));
    out.allowanceYears = { ...DEFAULT_SETTINGS.allowanceYears, ...(out.allowanceYears || {}) };
    return out;
  }

  function sortedPromotions(m) {
    return (m.promotions || []).filter((p) => p.rank && p.date).slice().sort((a, b) => a.date.localeCompare(b.date));
  }
  function firstAppointDate(m) {
    const ds = (m.appointments || []).map((a) => a.date).filter(Boolean).sort();
    return m.appointDate || ds[0] || null;
  }
  /* المدة الأصغرية (حد أقصى 90 يوم) تؤخر تاريخ بداية الخدمة: تعيين 20/7/2004 + 6 أيام = 26/7/2004 */
  const MINOR_MAX = 90;
  function minorDays(m) { return Math.min(MINOR_MAX, parseInt(m.minor && m.minor.days, 10) || 0); }
  /* الانقطاع عن الخدمة: إذا المدة السابقة «لا تُحتسب» تبدأ الخدمة من تاريخ العودة */
  function resetDate(m) {
    const ds = (m.interruptions || []).filter((x) => x.to && x.prevCounted === 'no').map((x) => x.to).sort();
    return ds.length ? ds[ds.length - 1] : null;
  }
  function startDate(m) {
    const a = firstAppointDate(m);
    const s0 = a && minorDays(m) ? addYMD(a, 0, 0, minorDays(m)) : a;
    const r = resetDate(m);
    return r && (!s0 || r > s0) ? r : s0;
  }
  /* فترات ما تنحسب: الانقطاع (من - لغاية العودة) والغياب (من - لغاية العودة)، والمفتوحة لغاية اليوم */
  const dayMs = (iso) => { const [y, mo, d] = iso.split('-').map(Number); return Date.UTC(y, mo - 1, d); };
  /* الغياب الحالي محفوظ بتفاصيل الحالة (غائب / هارب من الخدمة) */
  function currentAbsence(m) {
    const si = m.statusInfo || {};
    return (m.status === ABSENT || m.status === ESCAPED) && si.absFrom ? { from: si.absFrom, returnDate: si.absReturn || '' } : null;
  }
  function gapRanges(m) {
    const t = todayISO();
    const cur = currentAbsence(m);
    return [...(m.interruptions || []), ...(m.absences || []), ...(cur ? [cur] : [])].filter((x) => x.from).map((x) => [x.from, x.to || x.returnDate || t]).filter(([a, b]) => b > a);
  }
  function gapDaysBetween(m, a, b) {
    if (!a) return 0;
    const A = dayMs(a), B = b ? dayMs(b) : Infinity;
    return gapRanges(m).reduce((t, [x, y]) => t + Math.max(0, Math.round((Math.min(dayMs(y), B) - Math.max(dayMs(x), A)) / 86400000)), 0);
  }
  /* إزاحة تاريخ بمدة الفترات غير المحسوبة (بالسنين والأشهر والأيام حتى سنتين = سنتين بالضبط) */
  function shiftByGaps(iso, m, a, b) {
    if (!a) return iso;
    let r = iso;
    for (const [x, y] of gapRanges(m)) {
      const s0 = x > a ? x : a, e0 = b && y > b ? b : y;
      if (e0 <= s0) continue;
      const d = diffYMD(s0, e0);
      r = addYMD(r, d.y, d.m, d.d);
    }
    return r;
  }
  /* الغياب: إذا ما رجع وعبر المدة المحددة بالإعدادات = دخل مرحلة الهروب الرسمي */
  function absenceInfo(m, settings) {
    const t = todayISO();
    const cur = currentAbsence(m);
    const open = (cur && !cur.returnDate ? cur : null) || (m.absences || []).filter((x) => x.from && !x.returnDate).sort((a, b) => b.from.localeCompare(a.from))[0];
    const total = [...(m.absences || []), ...(cur ? [cur] : [])].filter((x) => x.from).reduce((s, x) => s + Math.max(0, Math.round((dayMs(x.returnDate || t) - dayMs(x.from)) / 86400000)), 0);
    if (!open) return { open: null, total, escaped: false };
    const days = Math.max(0, Math.round((dayMs(t) - dayMs(open.from)) / 86400000));
    const limit = +((settings.escapeDays || {})[categoryOf(m, settings)]) || 15;
    return { open, days, limit, total, escaped: days > limit };
  }
  const openInterruption = (m) => (m.interruptions || []).some((x) => x.from && !x.to);
  /* الصنف: محفوظ بالاستمارة، أو يُستنتج من فئة الرتبة */
  function categoryOf(m, settings) {
    if (m.category && CATEGORIES[m.category]) return m.category;
    const r = settings.ranks[rankIndex(settings, m.startRank)] || settings.ranks[rankIndex(settings, (sortedPromotions(m).pop() || {}).rank)];
    return r ? groupOf(r) : 'nco';
  }
  const ranksOfCategory = (settings, cat) => settings.ranks.filter((r) => groupOf(r) === cat);
  function currentRank(m, settings) {
    if (m.category === 'contract') return CONTRACT_RANK;
    const ps = sortedPromotions(m);
    if (ps.length) return ps[ps.length - 1].rank;
    return m.startRank || settings.ranks[0].name;
  }
  function lastRankDate(m) {
    const ps = sortedPromotions(m);
    if (!ps.length) return startDate(m);
    const d = ps[ps.length - 1].date, r = resetDate(m);
    return r && r > d ? r : d;
  }
  function penaltyMonths(m, since) {
    return (m.penalties || [])
      .filter((p) => !since || !p.date || p.date >= since)
      .reduce((s, p) => s + (parseInt(p.months, 10) || 0), 0);
  }
  /* مجموع القدم — forRank: فقط القدم المخصص للترقية إلى هذه الرتبة (أو غير المحدد) */
  /* كل مصادر القدم: القدم الممنوح + كتب الشكر (اللي تمنح قدم) + احتساب الخدمة */
  function allQadamRows(m) {
    if (m.category === 'contract') return (m.credits || []).map((c) => ({ ...c, applyTo: 'service' }));
    return [...(m.qadam || []),
      ...(m.thanks || []).filter((x) => (+x.years || +x.months || +x.days)).map((x) => ({ years: x.years, months: x.months, days: x.days, date: x.date, applyTo: 'auto' })),
      ...(m.credits || []).map((c) => ({ years: c.years, months: c.months, days: c.days, date: c.date, applyTo: c.applyTo === 'retire' ? 'service' : 'auto' }))];
  }
  function qadamTotal(m, forRank) {
    const t = { y: 0, m: 0, d: 0 };
    for (const q of allQadamRows(m)) {
      if (forRank !== undefined && q.applyTo && q.applyTo !== forRank) continue;
      t.y += parseInt(q.years, 10) || 0; t.m += parseInt(q.months, 10) || 0; t.d += parseInt(q.days, 10) || 0;
    }
    t.m += Math.floor(t.d / 30); t.d %= 30;
    t.y += Math.floor(t.m / 12); t.m %= 12;
    return t;
  }
  const isZero = (p) => !p.y && !p.m && !p.d;
  /* الخدمة: من تاريخ التعيين لغاية اليوم + القدم = الخدمة الفعلية */
  function serviceInfo(m, asOf) {
    const from = startDate(m);
    const to = asOf || todayISO();
    const q = qadamTotal(m);
    if (!from) return { from: null, service: null, qadam: q, actual: null, gap: 0 };
    const gap = gapDaysBetween(m, from, to);
    const f2 = shiftByGaps(from, m, from, to);
    const service = diffYMD(f2, to);
    const actual = diffYMD(addYMD(f2, -q.y, -q.m, -q.d), to);
    return { from, service, qadam: q, actual, gap };
  }
  /* ===== الوجبات كأرقام متسلسلة: كل سنة وجبتين (كانون=0، تموز=1) ===== */
  const cycleIdxDate = (settings, i) => cycleDate(settings, Math.floor(i / 2), i % 2 === 0 ? 'jan' : 'jul');
  function cycleIdxOnOrAfter(settings, iso) {
    const y = +iso.slice(0, 4);
    if (iso <= cycleDate(settings, y, 'jan')) return y * 2;
    if (iso <= cycleDate(settings, y, 'jul')) return y * 2 + 1;
    return (y + 1) * 2;
  }
  const cycleIdxAfter = (settings, iso) => {
    const i = cycleIdxOnOrAfter(settings, iso);
    return cycleIdxDate(settings, i) === iso ? i + 1 : i;
  };
  const qRowMonths = (q) => (parseInt(q.years, 10) || 0) * 12 + (parseInt(q.months, 10) || 0) + Math.floor((parseInt(q.days, 10) || 0) / 30);
  const monthsYMD = (n) => ({ y: Math.floor(n / 12), m: n % 12, d: 0 });
  const promoQadam = (m) => allQadamRows(m).filter((q) => q.applyTo !== 'service' && q.date && qRowMonths(q) > 0)
    .slice().sort((a, b) => a.date.localeCompare(b.date));
  const penaltyBetween = (m, a, b) => (m.penalties || []).filter((p) => (!a || !p.date || p.date >= a) && (!b || !p.date || p.date < b))
    .reduce((t, p) => t + (parseInt(p.months, 10) || 0), 0);
  const rankYears = (settings, name) => { const r = settings.ranks[rankIndex(settings, name)]; return r ? +r.years || 0 : 0; };

  /* سجل القدم: لكل ترقية سابقة شكد استُخدم من القدم وشكد ترحّل للترقية اللي بعدها.
     القدم يُحسب بوحدات 6 أشهر لأن الترقيات جدولية (وجبة كانون ووجبة تموز). */
  function qadamLedger(m, settings) {
    const rows = promoQadam(m);
    const ps = sortedPromotions(m);
    let carry = 0;
    let from = startDate(m);
    const reset = resetDate(m);
    let rowI = 0;
    const steps = [];
    for (const p of ps) {
      if (reset && from && reset > from && reset < p.date) { from = reset; carry = 0; }
      let added = 0;
      while (rowI < rows.length && rows[rowI].date < p.date) added += qRowMonths(rows[rowI++]);
      const pool = carry + added;
      if (!from || from >= p.date) { steps.push({ to: p.rank, date: p.date, pool, used: pool, left: 0 }); carry = 0; from = p.date; continue; }
      const d0 = shiftByGaps(addPeriod(from, rankYears(settings, p.rank), penaltyBetween(m, from, p.date)), m, from, p.date);
      const halves = Math.max(0, cycleIdxOnOrAfter(settings, d0) - cycleIdxOnOrAfter(settings, p.date));
      const used = Math.min(pool, halves * 6);
      carry = pool - used;
      steps.push({ to: p.rank, date: p.date, pool, used, left: carry });
      from = p.date;
    }
    let pending = [];
    while (rowI < rows.length) pending.push(rows[rowI++]);
    return { steps, carry, pending };
  }

  /* معلومات الترقية القادمة */
  function nextPromotion(m, settings) {
    const cur = currentRank(m, settings);
    const idx = rankIndex(settings, cur);
    const from = lastRankDate(m);
    const next = idx < 0 ? null : nextRankOf(settings, cur);
    const led = qadamLedger(m, settings);
    const pool = led.carry + led.pending.reduce((t, q) => t + qRowMonths(q), 0);
    const base = { current: cur, next: null, from, due: null, delay: 0, qadam: null, qPool: pool, qUsed: 0, qLeft: pool, hold: !!m.promoHold };
    if (!next) return base;
    if (!from) return { ...base, next: next.name };
    const delay = penaltyMonths(m, from);
    const d0 = shiftByGaps(addPeriod(from, next.years, delay), m, from, null);
    if (!pool) return { ...base, next: next.name, due: d0, delay };
    const c0 = cycleIdxOnOrAfter(settings, d0);
    const lastGrant = led.pending.length ? led.pending[led.pending.length - 1].date : null;
    const minIdx = Math.max(cycleIdxAfter(settings, from), lastGrant ? cycleIdxOnOrAfter(settings, lastGrant) : 0);
    // كل 6 أشهر قدم = وجبة وحدة (لأن الوجبات 9 كانون و14 تموز)
    const target = Math.min(c0 - Math.floor(pool / 6), cycleIdxOnOrAfter(settings, addYMD(d0, 0, -pool, 0)));
    const ci = Math.min(Math.max(target, minIdx), c0);
    const used = Math.min(pool, (c0 - ci) * 6);
    const due = used > 0 ? cycleIdxDate(settings, ci) : d0;
    return { ...base, next: next.name, due, delay, qadam: used ? monthsYMD(used) : null, qUsed: used, qLeft: pool - used };
  }
  function cycleDate(settings, year, cycle) {
    return cycle === 'jan' ? `${year}-01-${pad(settings.cycles.janDay)}` : `${year}-07-${pad(settings.cycles.julDay)}`;
  }
  /* التقاعد: تاريخ الميلاد + سن التقاعد + مدد التمديد */
  function retirementInfo(m, settings, asOf) {
    if (!m.birthDate) return null;
    const today = asOf || todayISO();
    const cur = currentRank(m, settings);
    const cat = categoryOf(m, settings);
    const officer = cat === 'officer';
    const age = +(cat === 'officer' ? settings.retireAgeOfficer : cat === 'civil' ? settings.retireAgeCivil : settings.retireAgeNco) || 60;
    let ey = 0, em = 0;
    for (const x of m.extensions || []) { ey += parseInt(x.years, 10) || 0; em += parseInt(x.months, 10) || 0; }
    const base = addPeriod(m.birthDate, age, 0);
    const date = addPeriod(base, ey, em);
    const past = date <= today;
    const rem = past ? diffYMD(date, today) : diffYMD(today, date);
    const remMonths = rem.y * 12 + rem.m;
    const warn = +settings.retireWarnMonths || 0;
    const level = past ? 'past' : (remMonths < warn || (remMonths === warn && rem.d === 0)) ? 'soon' : 'ok';
    return { age, ageNow: diffYMD(m.birthDate, today), base, date, ext: { y: ey + Math.floor(em / 12), m: em % 12, d: 0 }, past, rem, remMonths, level, officer };
  }
  /* اكتمال المعلومات */
  const FIELD_CHECKS = [
    { key: 'photo', label: 'الصورة', ok: (m) => !!m.hasPhoto },
    { key: 'idNo', label: 'رقم الهوية العسكرية', ok: (m) => !!m.idNo },
    { key: 'birthDate', label: 'تاريخ الميلاد', ok: (m) => !!m.birthDate },
    { key: 'appointDate', label: 'تاريخ التعيين', ok: (m) => !!firstAppointDate(m) },
    { key: 'appointOrder', label: 'رقم أمر التعيين', ok: (m) => (m.appointments || []).some((a) => a.no) },
    { key: 'rankDate', label: 'تاريخ نيل الرتبة', ok: (m) => !!lastRankDate(m) },
    { key: 'address', label: 'عنوان السكن', ok: (m) => !!(m.address && m.address.gov && (m.address.district || m.address.hay)) },
    { key: 'unit', label: 'المديرية / القسم', ok: (m) => !!m.unit },
    { key: 'directorates', label: 'المديريات التي خدم بها', ok: (m) => (m.directorates || []).length > 0 },
    { key: 'fileCode', label: 'رمز الإضبارة', ok: (m) => !!m.fileCode },
    { key: 'motherName', label: 'اسم الأم', ok: (m) => !!m.motherName },
    { key: 'civilId', label: 'هوية الأحوال المدنية', ok: (m) => !!(m.civilId && m.civilId.no) },
    { key: 'resCard', label: 'بطاقة السكن', ok: (m) => !!(m.resCard && m.resCard.no) },
    { key: 'phone', label: 'رقم الهاتف', ok: (m) => !!(m.contact && m.contact.phone) },
    { key: 'education', label: 'التحصيل الدراسي', ok: (m) => (m.education || []).length > 0 },
  ];
  function completeness(m, settings) {
    const req = FIELD_CHECKS.filter((f) => (settings.requiredFields || []).includes(f.key));
    const base = [{ label: 'الاسم', ok: !!m.name }, { label: 'الرقم الإحصائي', ok: !!m.statNo }];
    const all = base.concat(req.map((f) => ({ label: f.label, ok: f.ok(m) })));
    const missing = all.filter((x) => !x.ok).map((x) => x.label);
    return { pct: Math.round(((all.length - missing.length) / all.length) * 100), missing };
  }
  /* توحيد الأسماء للمقارنة (كشف التكرار) */
  function normName(s) {
    return String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  }
  /* العلاوات: تنعد ضمن الرتبة الحالية (من تاريخ نيلها)، كل X سنة حسب الصنف، حد أقصى 20 */
  function sortedAllowances(m) {
    return (m.allowances || []).filter((a) => a.date).slice().sort((a, b) => a.date.localeCompare(b.date));
  }
  function allowanceInfo(m, settings) {
    const cat = categoryOf(m, settings);
    if (cat === 'contract') return null;
    const from = lastRankDate(m);
    const inRank = sortedAllowances(m).filter((a) => !from || a.date >= from);
    const count = inRank.length;
    const years = +(settings.allowanceYears || {})[cat] || 1;
    const base = inRank.length ? inRank[inRank.length - 1].date : from;
    const nextNum = count < MAX_ALLOWANCES ? count + 1 : null;
    const raw = nextNum && base ? shiftByGaps(addPeriod(base, years, 0), m, base, null) : null;
    // العلاوات مثل الترقيات: بوجبة 9 كانون أو 14 تموز
    const due = raw ? cycleIdxDate(settings, cycleIdxOnOrAfter(settings, raw)) : null;
    const last = inRank.length ? inRank[inRank.length - 1] : null;
    return { cat, count, list: inRank, last, nextNum, nextLabel: nextNum ? `العلاوة ${ORDINALS[nextNum - 1]}` : null, due, years };
  }
  function eligibleAllowances(members, settings, upto, cat) {
    return members.filter((m) => isActive(m, settings)).map((m) => ({ m, a: allowanceInfo(m, settings) }))
      .filter(({ a }) => a && a.due && a.due <= upto && (!cat || cat === 'all' || a.cat === cat))
      .sort((x, y) => x.a.due.localeCompare(y.a.due));
  }
  /* يظهر بالترقيات والعلاوات والقوائم: حسب إعداد الحالة، وما عنده انقطاع مفتوح أو هروب رسمي */
  /* ===== الأقسام الإضافية (للطباعة والوورد والإكسل) ===== */
  const ymdTxt = (x) => fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: +x.days || 0 });
  const daysBetween = (a, b) => (a ? Math.max(0, Math.round((dayMs(b || todayISO()) - dayMs(a)) / 86400000)) : 0);
  const triple = (o) => (o && (o.no || o.date || o.issuer) ? [o.no, fmtDate(o.date), o.issuer].filter(Boolean).join(' / ') : '');
  function extraInfo(m, settings) {
    const c = m.contact || {}, si = m.statusInfo || {}, mr = m.martyr || {};
    const cfg = statusCfg(settings, m.status || ACTIVE);
    const ab = absenceInfo(m, settings);
    return [
      ['رمز الإضبارة', m.fileCode], ['الشعبة / الوحدة', m.branch], ['اسم الأم الثلاثي', m.motherName],
      ['هوية الأحوال المدنية (رقم / تاريخ / جهة)', triple(m.civilId)], ['بطاقة السكن (رقم / تاريخ / جهة)', triple(m.resCard)],
      ['الهاتف', [c.phone, c.phone2].filter(Boolean).join(' — ')], ['فصيلة الدم', c.blood],
      ['الطوارئ', [c.emName, c.emRel, c.emPhone].filter(Boolean).join(' / ')],
      ['تفاصيل الحالة', (m.status && m.status !== ACTIVE) ? [cfg.toField && si.to ? `إلى: ${si.to}` : '', si.issuer, si.orderNo && `أمر ${si.orderNo}`, fmtDate(si.date)].filter(Boolean).join(' / ') : ''],
      ['تاريخ الاستشهاد / الوفاة', [fmtDate(mr.martyrDate) && `استشهاد ${fmtDate(mr.martyrDate)}`, fmtDate(mr.deathDate) && `وفاة ${fmtDate(mr.deathDate)}`].filter(Boolean).join(' — ')],
      ['المجلس التحقيقي', [mr.councilNo && `رقم ${mr.councilNo}`, mr.councilBook && `كتاب ${mr.councilBook}`, fmtDate(mr.councilDate)].filter(Boolean).join(' / ')],
      ['أمر المصادقة', [mr.approvalNo && `رقم ${mr.approvalNo}`, fmtDate(mr.approvalDate)].filter(Boolean).join(' / ')],
      ['الغياب الحالي', ab.open ? `من ${fmtDate(ab.open.from)} — ${ab.days} يوم${ab.escaped ? ' — دخل مرحلة الهروب الرسمي' : ''}` : ''],
      ['أيام الغياب والانقطاع (غير محسوبة)', (() => { const d = gapDaysBetween(m, '1900-01-01', null); return d ? `${d} يوم` : ''; })()],
    ];
  }
  const EXTRA_SECTIONS = [
    { key: 'spouses', title: 'الزوجات', headers: ['الاسم', 'المواليد', 'الوظيفة', 'ملاحظات'], row: (x) => [x.name, fmtDate(x.birthDate), x.job, x.notes] },
    { key: 'children', title: 'الأبناء', headers: ['الاسم', 'المواليد', 'الدراسة / مكان العمل', 'ملاحظات'], row: (x) => [x.name, fmtDate(x.birthDate), x.work, x.notes] },
    { key: 'credits', title: 'احتساب الخدمة', headers: ['المدة', 'تُضاف إلى', 'جهة الأمر', 'رقم الكتاب', 'التاريخ'], row: (x) => [ymdTxt(x), x.applyTo === 'retire' ? 'التقاعد فقط' : 'الترقية والتقاعد', x.issuer, x.bookNo, fmtDate(x.date)] },
    { key: 'interruptions', title: 'الانقطاع عن الخدمة', headers: ['السبب', 'من', 'العودة', 'أمر الانقطاع', 'المدة السابقة', 'بموجب'], row: (x) => [x.reason, fmtDate(x.from), fmtDate(x.to) || 'مفتوح', [x.issuer, x.orderNo, fmtDate(x.orderDate)].filter(Boolean).join(' / '), x.prevCounted === 'no' ? 'لا تُحتسب' : 'تُحتسب', [x.countedBy === 'admin' ? 'أمر إداري' : x.to ? 'أمر العودة' : '', x.countIssuer, x.countNo, fmtDate(x.countDate)].filter(Boolean).join(' / ')] },
    { key: 'absences', title: 'الغياب', headers: ['من', 'العودة', 'الأيام', 'ملاحظات'], row: (x) => [fmtDate(x.from), fmtDate(x.returnDate) || 'لم يعد', daysBetween(x.from, x.returnDate), x.notes] },
    { key: 'thanks', title: 'كتب الشكر والتقدير', headers: ['الجهة', 'الرقم', 'التاريخ', 'السبب', 'القدم'], row: (x) => [x.issuer, x.no, fmtDate(x.date), x.reason, (+x.years || +x.months) ? fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: 0 }) : '—'] },
    { key: 'education', title: 'التحصيل الدراسي', headers: ['الشهادة', 'الاختصاص', 'سنة التخرج', 'الجهة المانحة'], row: (x) => [x.degree, x.major, x.year, x.institution] },
    { key: 'courses', title: 'الدورات', headers: ['الدورة', 'المكان', 'من', 'إلى', 'التقدير'], row: (x) => [x.name, x.place, fmtDate(x.from), fmtDate(x.to), x.grade] },
    { key: 'leaves', title: 'الإجازات', headers: ['النوع', 'من', 'إلى', 'الأيام', 'ملاحظات'], row: (x) => [x.type, fmtDate(x.from), fmtDate(x.to), x.from && x.to ? daysBetween(x.from, x.to) + 1 : '', x.notes] },
    { key: 'weapons', title: 'العهدة والسلاح', headers: ['النوع', 'الرقم', 'تاريخ الاستلام', 'تاريخ التسليم'], row: (x) => [x.type, x.number, fmtDate(x.received), fmtDate(x.returned) || 'بذمته'] },
    { key: 'injuries', title: 'الإصابات ونسبة العجز', headers: ['التاريخ', 'نوع الإصابة', 'نسبة العجز', 'المجلس الطبي', 'المصادقة'], row: (x) => [fmtDate(x.date), x.type, x.disability ? x.disability + '%' : '', [x.councilNo, fmtDate(x.councilDate)].filter(Boolean).join(' / '), [x.approvalNo, fmtDate(x.approvalDate)].filter(Boolean).join(' / ')] },
  ];
  /* ===== ترتيب التصدير (طباعة / PDF / وورد / إكسل) بنفس تسلسل الاستمارة ===== */
  const EXPORT_OPTIONS = [
    ['next', 'الترقية والعلاوة القادمة'], ['appointments', 'أوامر التعيين / العقد'], ['address', 'عنوان السكن'], ['family', 'العائلة'],
    ['docs', 'الوثائق الرسمية'], ['contact', 'الاتصال والطوارئ'], ['status', 'تفاصيل الحالة'], ['promotions', 'الترقيات'], ['allowances', 'العلاوات'],
    ['directorates', 'المديريات التي خدم بها'], ['penalties', 'العقوبات'], ['qadam', 'القدم'], ['minor', 'المدة الأصغرية'], ['credits', 'احتساب الخدمة'],
    ['extensions', 'تمديد الخدمة'], ['transfers', 'سجل النقل'], ['interruptions', 'الانقطاع عن الخدمة'], ['absences', 'الغياب'], ['thanks', 'كتب الشكر'],
    ['education', 'التحصيل الدراسي'], ['courses', 'الدورات'], ['leaves', 'الإجازات'], ['weapons', 'العهدة والسلاح'], ['injuries', 'الإصابات'], ['notes', 'الملاحظات'],
  ];
  const tbl = (id, title, headers, list, row) => ({ id, type: 'table', title, headers: ['ت', ...headers], rows: (list || []).map((x, i) => [i + 1, ...row(x)]) });
  const secDef = (key) => EXTRA_SECTIONS.find((d) => d.key === key);
  const fromSec = (m, key, id) => { const d = secDef(key); return tbl(id || key, d.title, d.headers, m[key], d.row); };
  /* full=true: كل الأقسام حتى الفارغة (لأعمدة الإكسل الثابتة) */
  function exportBlocks(m, settings, full) {
    const opt = settings.exportOptions || {};
    const on = (id) => opt[id] !== false;
    const cat = categoryOf(m, settings);
    const info = nextPromotion(m, settings);
    const al = allowanceInfo(m, settings);
    const sv = serviceInfo(m);
    const ri = retirementInfo(m, settings);
    const pRows = [
      ['الرقم الإحصائي', m.statNo], ['الرتبة / الدرجة', info.current], ['الاسم الرباعي واللقب', m.name], ['المنصب', m.position], ['الصنف', CATEGORIES[cat]],
      ['رقم الهوية العسكرية', m.idNo], ['تاريخ إصدار الهوية / نفاذها', [fmtDate(m.idDate), fmtDate(m.idExpiry)].filter(Boolean).join(' — ')], ['جهة إصدار الهوية', m.idIssuer],
      ['المديرية / الشعبة', [m.unit, m.branch].filter(Boolean).join(' — ')], ['رمز الإضبارة', m.fileCode], ['الحالة', m.status || ACTIVE],
      ['المواليد / الإحالة للتقاعد', ri ? `${fmtDate(m.birthDate)} — الإحالة ${fmtDate(ri.date)}${ri.ext.y || ri.ext.m ? ` (تمديد ${fmtYMD(ri.ext)})` : ''}` : fmtDate(m.birthDate)],
      ['الخدمة الفعلية', sv.actual ? `${fmtYMD(sv.actual)}${(sv.qadam.y || sv.qadam.m || sv.qadam.d) ? ` (منها قدم ${fmtYMD(sv.qadam)})` : ''}` : ''],
      ['آخر علاوة', al && al.last ? `العلاوة ${ORDINALS[(+al.last.num || al.count) - 1] || ''} في ${fmtDate(al.last.date)} (${al.count} بالرتبة الحالية)` : ''],
    ];
    if (full || on('next')) {
      pRows.push(['الترقية القادمة', info.hold ? `موقوفة — علاوات فقط${m.promoHoldReason ? ' (' + m.promoHoldReason + ')' : ''}` : info.next ? `${info.next} — ${fmtDate(info.due) || '—'}` : cat === 'contract' ? '' : 'آخر رتبة — علاوات فقط']);
      pRows.push(['العلاوة القادمة', al && al.nextLabel ? `${al.nextLabel} — ${fmtDate(al.due)}` : '']);
    }
    const B = [{ id: 'personal', type: 'personal', title: 'المعلومات الشخصية', rows: pRows }];
    const add = (id, b) => { if (full || (on(id) && b && (b.type !== 'table' || b.rows.length))) B.push(b); };
    add('appointments', tbl('appointments', cat === 'contract' ? 'أوامر العقد' : 'أوامر التعيين', ['رقم الأمر', 'تاريخ الأمر', 'جهة الإصدار'], m.appointments, (x) => [x.no, fmtDate(x.date), x.issuer]));
    const a = m.address || {};
    if (full || (on('address') && Object.values(a).some(Boolean))) B.push({ id: 'address', type: 'kv', title: 'عنوان السكن', rows: [['المحافظة', a.gov], ['القضاء', a.district], ['الحي', a.hay], ['المحلة', a.mahalla], ['الزقاق', a.zuqaq], ['دار / شقة', [a.type, a.houseNo].filter(Boolean).join(' رقم ')], ['العمارة', a.building]] });
    if (full || (on('family') && (m.motherName || (m.spouses || []).length || (m.children || []).length))) {
      B.push({ id: 'family', type: 'kv', title: 'العائلة', rows: [['اسم الأم الثلاثي', m.motherName]] });
      if (full || (m.spouses || []).length) B.push(fromSec(m, 'spouses', 'family'));
      if (full || (m.children || []).length) B.push(fromSec(m, 'children', 'family'));
    }
    const ci = m.civilId || {}, rc = m.resCard || {};
    if (full || (on('docs') && (ci.no || rc.no))) B.push({ id: 'docs', type: 'table', title: 'الوثائق الرسمية', headers: ['الوثيقة', 'الرقم', 'التاريخ', 'جهة الإصدار'], rows: [['هوية الأحوال المدنية', ci.no, fmtDate(ci.date), ci.issuer], ['بطاقة السكن', rc.no, fmtDate(rc.date), rc.issuer]] });
    const c = m.contact || {};
    if (full || (on('contact') && Object.values(c).some(Boolean))) B.push({ id: 'contact', type: 'kv', title: 'الاتصال والطوارئ', rows: [['الهاتف', [c.phone, c.phone2].filter(Boolean).join(' — ')], ['فصيلة الدم', c.blood], ['الطوارئ', [c.emName, c.emRel, c.emPhone].filter(Boolean).join(' / ')]] });
    const xi = extraInfo(m, settings);
    const pick = (labels) => xi.filter(([k]) => labels.includes(k));
    if (full || (on('status') && (m.status && m.status !== ACTIVE || absenceInfo(m, settings).open))) B.push({ id: 'status', type: 'kv', title: 'تفاصيل الحالة', rows: pick(['تفاصيل الحالة', 'تاريخ الاستشهاد / الوفاة', 'المجلس التحقيقي', 'أمر المصادقة', 'الغياب الحالي', 'أيام الغياب والانقطاع (غير محسوبة)']) });
    add('promotions', tbl('promotions', cat === 'civil' ? 'الترفيعات' : 'الترقيات', ['الرتبة / الدرجة', 'جهة الإصدار', 'رقم الكتاب', 'تاريخ الكتاب', 'تاريخ الترقية'], sortedPromotions(m), (x) => [x.rank, x.issuer, x.no, fmtDate(x.bookDate), fmtDate(x.date)]));
    add('allowances', tbl('allowances', 'العلاوات', ['العلاوة', 'الجهة', 'الرقم', 'التاريخ'], sortedAllowances(m), (x) => ['العلاوة ' + (ORDINALS[(+x.num || 1) - 1] || ''), x.issuer, x.orderNo, fmtDate(x.date)]));
    add('directorates', tbl('directorates', 'المديريات التي خدم بها', ['اسم المديرية', 'رقم الكتاب', 'التاريخ', 'تاريخ الانفكاك'], m.directorates, (x) => [x.name, x.bookNo, fmtDate(x.date), fmtDate(x.releaseDate)]));
    add('penalties', tbl('penalties', 'العقوبات المؤخرة للترقية', ['العقوبة', 'التأخير (شهر)', 'التاريخ'], m.penalties, (x) => [x.desc, x.months, fmtDate(x.date)]));
    add('qadam', tbl('qadam', 'القدم الممنوح', ['السبب', 'المدة', 'رقم الأمر', 'التاريخ'], m.qadam, (x) => [x.reason, fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: 0 }), x.orderNo, fmtDate(x.date)]));
    if (full || (on('minor') && minorDays(m))) { const mi = m.minor || {}; B.push({ id: 'minor', type: 'kv', title: 'المدة الأصغرية', rows: [['المدة', minorDays(m) ? `${minorDays(m)} يوم` : ''], ['الكتاب', [mi.issuer, mi.bookNo, fmtDate(mi.date)].filter(Boolean).join(' / ')]] }); }
    for (const k of ['credits', 'extensions', 'transfers', 'interruptions', 'absences', 'thanks', 'education', 'courses', 'leaves', 'weapons', 'injuries']) {
      if (k === 'extensions') add(k, tbl(k, 'تمديد الخدمة', ['المدة', 'الجهة', 'رقم الأمر', 'التاريخ', 'السبب'], m.extensions, (x) => [fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: 0 }), x.issuer, x.orderNo, fmtDate(x.date), x.reason]));
      else if (k === 'transfers') add(k, tbl(k, 'سجل النقل', ['من', 'إلى', 'رقم الأمر', 'التاريخ', 'ملاحظة'], m.transfers, (x) => [x.from, x.to, x.orderNo, fmtDate(x.date), x.note]));
      else add(k, fromSec(m, k));
    }
    if (full || (on('notes') && m.notes)) B.push({ id: 'notes', type: 'kv', title: 'ملاحظات', rows: [['ملاحظات', m.notes]] });
    return B;
  }
  function extraSections(m) {
    return EXTRA_SECTIONS.filter((d) => (m[d.key] || []).length).map((d) => ({ title: d.title, headers: ['ت', ...d.headers], rows: m[d.key].map((x, i) => [i + 1, ...d.row(x)]) }));
  }
  function isActive(m, settings) {
    const st = settings && typeof settings === 'object' ? settings : null;
    if (!statusCfg(st, m.status || ACTIVE).inLists) return false;
    if (openInterruption(m)) return false;
    if (st && absenceInfo(m, st).escaped) return false;
    return true;
  }

  /* group: 'all' | 'low' (أقل من رتبة الفصل) | 'high' (رتبة الفصل فما فوق) | اسم رتبة */
  function eligibleList(members, settings, year, cycle, group) {
    const date = cycleDate(settings, year, cycle);
    const split = Math.max(0, rankIndex(settings, settings.groupSplitRank));
    return members
      .filter((m) => isActive(m, settings))
      .map((m) => ({ m, info: nextPromotion(m, settings) }))
      .filter(({ info }) => info.next && info.due && info.due <= date && !info.hold)
      .filter(({ info }) => {
        const ni = rankIndex(settings, info.next);
        const g = groupOf(settings.ranks[ni]);
        if (!group || group === 'all') return true;
        if (group === 'officer') return g === 'officer';
        if (group === 'nco') return g === 'nco';
        if (group === 'civil') return g === 'civil';
        if (group === 'low') return g === 'nco' && ni < split;
        if (group === 'high') return g === 'nco' && ni >= split;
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
    toWesternDigits, onlyDigits, hasDigits, parseDate, fmtDate, addPeriod, addYMD, diffYMD, fmtYMD, todayISO, qadamTotal, serviceInfo, nextRankOf, promotableRanks, normalizeSettings, qadamLedger, monthsYMD, retirementInfo, startDate, minorDays, MINOR_MAX, FIELD_CHECKS, completeness, normName, groupOf, GROUPS, OFFICER_RANKS, CIVIL_RANKS, CATEGORIES, CONTRACT_RANK, ORDINALS, MAX_ALLOWANCES, categoryOf, ranksOfCategory, allowanceInfo, eligibleAllowances, sortedAllowances,
    DEFAULT_SETTINGS, STATUSES, ACTIVE, ABSENT, ESCAPED, currentAbsence, DEFAULT_STATUSES, statusList, statusCfg, resetDate, gapDaysBetween, absenceInfo, openInterruption, allQadamRows, extraInfo, extraSections, EXTRA_SECTIONS, exportBlocks, EXPORT_OPTIONS, GOVERNORATES, rankIndex, sortedPromotions, currentRank, lastRankDate,
    penaltyMonths, nextPromotion, cycleDate, eligibleList, upcomingCycle, isActive, firstAppointDate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
