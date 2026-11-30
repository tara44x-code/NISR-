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
  function normalizeSettings(st) {
    const out = { ...DEFAULT_SETTINGS, ...(st || {}) };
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
  function startDate(m) {
    const a = firstAppointDate(m);
    return a && minorDays(m) ? addYMD(a, 0, 0, minorDays(m)) : a;
  }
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
    if (ps.length) return ps[ps.length - 1].date;
    return startDate(m);
  }
  function penaltyMonths(m, since) {
    return (m.penalties || [])
      .filter((p) => !since || !p.date || p.date >= since)
      .reduce((s, p) => s + (parseInt(p.months, 10) || 0), 0);
  }
  /* مجموع القدم — forRank: فقط القدم المخصص للترقية إلى هذه الرتبة (أو غير المحدد) */
  function qadamTotal(m, forRank) {
    const t = { y: 0, m: 0, d: 0 };
    for (const q of m.qadam || []) {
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
    if (!from) return { from: null, service: null, qadam: q, actual: null };
    const service = diffYMD(from, to);
    const actual = diffYMD(addYMD(from, -q.y, -q.m, -q.d), to);
    return { from, service, qadam: q, actual };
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
  const promoQadam = (m) => (m.qadam || []).filter((q) => q.applyTo !== 'service' && q.date && qRowMonths(q) > 0)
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
    let rowI = 0;
    const steps = [];
    for (const p of ps) {
      let added = 0;
      while (rowI < rows.length && rows[rowI].date < p.date) added += qRowMonths(rows[rowI++]);
      const pool = carry + added;
      if (!from || from >= p.date) { steps.push({ to: p.rank, date: p.date, pool, used: pool, left: 0 }); carry = 0; from = p.date; continue; }
      const d0 = addPeriod(from, rankYears(settings, p.rank), penaltyBetween(m, from, p.date));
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
    const base = { current: cur, next: null, from, due: null, delay: 0, qadam: null, qPool: pool, qUsed: 0, qLeft: pool };
    if (!next) return base;
    if (!from) return { ...base, next: next.name };
    const delay = penaltyMonths(m, from);
    const d0 = addPeriod(from, next.years, delay);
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
    const due = nextNum && base ? addPeriod(base, years, 0) : null;
    return { cat, count, list: inRank, nextNum, nextLabel: nextNum ? `العلاوة ${ORDINALS[nextNum - 1]}` : null, due, years };
  }
  function eligibleAllowances(members, settings, upto, cat) {
    return members.filter(isActive).map((m) => ({ m, a: allowanceInfo(m, settings) }))
      .filter(({ a }) => a && a.due && a.due <= upto && (!cat || cat === 'all' || a.cat === cat))
      .sort((x, y) => x.a.due.localeCompare(y.a.due));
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
    DEFAULT_SETTINGS, STATUSES, GOVERNORATES, rankIndex, sortedPromotions, currentRank, lastRankDate,
    penaltyMonths, nextPromotion, cycleDate, eligibleList, upcomingCycle, isActive, firstAppointDate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
