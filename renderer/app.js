/* منظومة نِسر — الواجهة */
(() => {
  const L = window.Logic;
  const api = window.api;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const S = { data: null, view: 'dashboard', draft: null, photoCache: {}, promo: null, logo: null };
  const settings = () => S.data.settings;
  const members = () => S.data.members;

  /* ============ أدوات ============ */
  function toast(msg, type = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.transition = '.4s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 3200);
  }
  function modal(title, text, buttons) {
    return new Promise((resolve) => {
      const bg = document.createElement('div');
      bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal"><h3>${e(title)}</h3><p>${e(text)}</p><div class="acts"></div></div>`;
      buttons.forEach(([label, cls, val]) => {
        const b = document.createElement('button');
        b.className = 'btn ' + cls; b.textContent = label;
        b.onclick = () => { bg.remove(); resolve(val); };
        $('.acts', bg).appendChild(b);
      });
      document.body.appendChild(bg);
    });
  }
  const confirmBox = (title, text, okLabel = 'تأكيد', cls = 'primary') => modal(title, text, [[okLabel, cls, true], ['إلغاء', '', false]]);
  async function persist() {
    try { await api.saveData(S.data); return true; }
    catch (err) { toast('تعذر الحفظ: ' + err.message, 'err'); return false; }
  }
  /* ملف الصورة محفوظ باسم المنتسب: «الاسم - الرقم الإحصائي.jpg» */
  const photoKey = (m) => m.photoFile || m.id;
  const photoFileName = (m) => `${String(m.name || '').replace(/[\\/:*?"<>|]/g, '').trim()} - ${m.statNo}`;
  async function photoOf(id) {
    if (!(id in S.photoCache)) {
      const m = members().find((x) => x.id === id);
      S.photoCache[id] = m ? await api.getPhoto(photoKey(m)) : null;
    }
    return S.photoCache[id];
  }
  async function withPhotos(list) {
    const out = [];
    for (const m of list) out.push({ ...m, photoData: await photoOf(m.id) });
    return out;
  }
  const rankOptions = (sel, withEmpty = '', list) => {
    const ranks = list || settings().ranks;
    const opt = (r) => `<option ${r.name === sel ? 'selected' : ''}>${e(r.name)}</option>`;
    return (withEmpty ? `<option value="">${withEmpty}</option>` : '') + Object.entries(L.GROUPS).map(([g, label]) => {
      const rs = ranks.filter((r) => L.groupOf(r) === g);
      return rs.length ? `<optgroup label="${label}">${rs.map(opt).join('')}</optgroup>` : '';
    }).join('');
  };
  const statusChip = (st) => (st === L.STATUSES[0] ? 'green' : st === 'شهيد' ? 'gold' : ['مطرود', 'هارب من الخدمة', 'مفصول'].includes(st) ? 'red' : 'pink');
  const nameSafe = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();

  /* ============ الدخول والقفل ============ */
  let lockTimer;
  function resetLockTimer() {
    clearTimeout(lockTimer);
    const mins = S.data ? +settings().autoLockMinutes : 0;
    if (mins > 0) lockTimer = setTimeout(() => lock(true), mins * 60000);
  }
  async function lock(auto) {
    await api.lock();
    S.data = null; S.photoCache = {};
    $('#app').classList.add('hidden');
    $('#login').classList.remove('hidden');
    $('#pw').value = ''; $('#pw').focus();
    $('#loginErr').textContent = auto ? 'تم قفل البرنامج تلقائياً لعدم الاستخدام' : '';
  }
  $('#loginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const pw = L.toWesternDigits($('#pw').value);
    if (!(await api.login(pw))) {
      $('#loginErr').textContent = 'كلمة السر غير صحيحة';
      $('.login-card').classList.remove('shake'); void $('.login-card').offsetWidth; $('.login-card').classList.add('shake');
      $('#pw').select();
      return;
    }
    const d = await api.loadData();
    d.settings = L.normalizeSettings(d.settings);
    d.members = d.members || [];
    d.members.forEach((m) => { if (!m.unit) m.unit = d.settings.org2; });
    S.data = d;
    applyLogo(await api.logoData());
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    applyOrg();
    go('dashboard');
    resetLockTimer();
    const info = await api.dataInfo();
    if (info.restoredFrom === 'damaged') toast('ملف البيانات كان تالفاً ولم توجد نسخة صالحة — تم حفظ الملف التالف بمجلد backups', 'err');
    else if (info.restoredFrom) toast(`تم استرجاع البيانات تلقائياً من: ${info.restoredFrom}`, 'ok');
    const rn = members().filter((m) => { const r = L.isActive(m) && L.retirementInfo(m, settings()); return r && r.level !== 'ok'; }).length;
    if (rn) setTimeout(() => toast(`تنبيه: ${rn} منتسب قريب من التقاعد`, 'err'), 600);
    const up = L.upcomingCycle(settings());
    const n = L.eligibleList(members(), settings(), up.year, up.cycle, 'all').length;
    if (n) toast(`تنبيه: ${n} منتسب مستحق للترقية بوجبة ${L.fmtDate(up.date)}`, 'ok');
  });
  ['mousemove', 'keydown', 'click', 'wheel'].forEach((ev) => document.addEventListener(ev, () => S.data && resetLockTimer(), { passive: true }));
  $('#lockBtn').onclick = () => lock(false);

  function applyLogo(url) {
    if (!url) return;
    S.logo = url;
    $$('img.app-logo').forEach((i) => { i.src = url; });
  }
  api.logoData().then(applyLogo).catch(() => {});
  function applyOrg() {
    $('#org1').textContent = settings().org1;
    $('#org2').textContent = settings().org2;
    $('#loginOrg').textContent = `${settings().org1} — ${settings().org2}`;
  }
  function tick() {
    const d = new Date();
    $('#clockTm').textContent = d.toLocaleTimeString('en-GB');
    $('#clockDt').textContent = d.toLocaleDateString('ar-IQ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }
  setInterval(tick, 1000); tick();

  /* ============ التنقل ============ */
  $$('.nav[data-view]').forEach((n) => n.addEventListener('click', () => go(n.dataset.view)));
  async function go(view, arg) {
    if (S.view === 'form' && S.dirty && view !== 'form') {
      if (!(await confirmBox('تغييرات غير محفوظة', 'هل تريد الخروج بدون حفظ التغييرات؟', 'خروج بدون حفظ', 'danger'))) return;
    }
    S.dirty = false;
    if (view === 'new') { S.draft = blankMember(); view = 'form'; }
    if (view === 'edit') { S.draft = structuredClone(members().find((m) => m.id === arg)); view = 'form'; }
    S.view = view;
    $$('.nav').forEach((n) => n.classList.toggle('active', n.dataset.view === (view === 'form' ? (S.draft && members().some((m) => m.id === S.draft.id) ? 'members' : 'new') : view)));
    const v = $('#view');
    v.scrollTop = 0;
    v.className = view === 'settings' ? 'settings-view' : '';
    ({ dashboard: viewDashboard, members: viewMembers, form: viewForm, promotions: viewPromotions, retirement: viewRetirement, unify: viewUnify, exports: viewExports, settings: viewSettings })[view]();
  }

  /* ============ الرئيسية ============ */
  function viewDashboard() {
    const ms = members();
    const active = ms.filter(L.isActive);
    const up = L.upcomingCycle(settings());
    const elig = L.eligibleList(ms, settings(), up.year, up.cycle, 'all');
    const counts = settings().ranks.map((r) => ({ r: r.name, n: active.filter((m) => L.currentRank(m, settings()) === r.name).length })).filter((c) => c.n > 0);
    const max = Math.max(1, ...counts.map((c) => c.n));
    const noPhoto = ms.filter((m) => !m.hasPhoto).length;
    const incomplete = active.filter((m) => L.completeness(m, settings()).pct < 100).length;
    const retSoon = active.filter((m) => { const r = L.retirementInfo(m, settings()); return r && r.level !== 'ok'; });
    const retPast = retSoon.filter((m) => L.retirementInfo(m, settings()).past).length;
    $('#view').innerHTML = `
      <div class="view-title"><h2>لوحة <span>المتابعة</span></h2>
        <div class="flex"><button class="btn primary" data-go="new">＋ إضافة منتسب</button><button class="btn gold" data-go="promotions">★ الترقيات</button></div></div>
      ${elig.length ? `<div class="alert-banner"><span class="big">★</span><span>يوجد <b style="color:var(--gold)">${elig.length}</b> منتسب مستحق للترقية بوجبة ${up.cycle === 'jan' ? 'كانون' : 'تموز'} ${L.fmtDate(up.date)}</span><button class="btn gold sm" data-go="promotions" style="margin-right:auto">عرض المستحقين</button></div>` : ''}
      ${retSoon.length ? `<div class="alert-banner" style="border-color:rgba(255,59,107,.6);box-shadow:0 0 14px rgba(255,59,107,.3);background:linear-gradient(90deg,rgba(255,59,107,.12),rgba(255,59,107,.02))"><span class="big">⌛</span><span>يوجد <b style="color:var(--red)">${retSoon.length}</b> منتسب قريب من التقاعد أو تجاوز السن</span><button class="btn danger sm" data-go="retirement" style="margin-right:auto">عرض التقاعد</button></div>` : ''}
      <div class="stats">
        <div class="stat" style="--c:var(--cyan)"><div class="l">إجمالي المنتسبين</div><div class="n">${ms.length}</div><div class="s">مسجلين بالمنظومة</div></div>
        <div class="stat" style="--c:var(--green)"><div class="l">مستمرين بالخدمة</div><div class="n">${active.length}</div><div class="s">${ms.length - active.length} غير مستمر</div></div>
        <div class="stat" style="--c:var(--gold)"><div class="l">مستحقين الوجبة القادمة</div><div class="n">${elig.length}</div><div class="s">${L.fmtDate(up.date)}</div></div>
        <div class="stat" style="--c:var(--red)" data-go="retirement"><div class="l">قريبين التقاعد</div><div class="n">${retSoon.length}</div><div class="s">${retPast ? `${retPast} تجاوزوا السن` : `خلال ${settings().retireWarnMonths} شهر`}</div></div>
        <div class="stat" style="--c:var(--pink)" data-go="unify"><div class="l">ناقص المعلومات</div><div class="n">${incomplete}</div><div class="s">${noPhoto} بدون صورة</div></div>
      </div>
      <div class="grid g2">
        <div class="card"><h3>توزيع المنتسبين حسب الرتبة</h3><div class="bars">
          ${counts.length ? '' : '<div class="empty">لا يوجد منتسبين بعد</div>'}${counts.map((c) => `<div class="bar"><span>${e(c.r)}</span><div class="track"><div class="fill" style="width:0" data-w="${(c.n / max) * 100}"></div></div><span class="v">${c.n}</span></div>`).join('')}
        </div></div>
        <div class="card"><h3>المستحقين بالوجبة القادمة</h3>
          ${elig.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>الاسم</th><th>الرتبة</th><th>إلى</th><th>الاستحقاق</th></tr></thead><tbody>
            ${elig.slice(0, 9).map(({ m, info }) => `<tr data-edit="${m.id}" style="cursor:pointer"><td>${e(m.name)}</td><td><span class="chip">${e(info.current)}</span></td><td><span class="chip gold">${e(info.next)}</span></td><td>${L.fmtDate(info.due)}</td></tr>`).join('')}
          </tbody></table></div>` : '<div class="empty">لا يوجد مستحقين بالوجبة القادمة</div>'}
        </div>
      </div>`;
    requestAnimationFrame(() => $$('.fill').forEach((f) => { f.style.width = f.dataset.w + '%'; }));
    bindCommon();
  }
  function bindCommon() {
    $$('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
    $$('[data-edit]').forEach((b) => (b.onclick = (ev) => { if (!ev.target.closest('button,input')) go('edit', b.dataset.edit); }));
  }

  /* ============ المنتسبين ============ */
  const listState = { q: '', rank: '', status: '', unit: '', comp: '', cat: '' };
  const unitsList = () => [...new Set([settings().org2, ...members().map((m) => m.unit)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  const compBar = (pct) => `<div title="${pct}%" style="display:flex;align-items:center;gap:6px;justify-content:center"><div style="width:60px;height:7px;border-radius:6px;background:rgba(255,255,255,.07);overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct === 100 ? 'var(--green)' : pct >= 70 ? 'var(--gold)' : 'var(--red)'}"></div></div><span style="font-size:12px">${pct}%</span></div>`;
  function filteredMembers() {
    const q = L.toWesternDigits(listState.q).trim();
    return members().filter((m) => {
      if (listState.rank && L.currentRank(m, settings()) !== listState.rank) return false;
      if (listState.status && (m.status || L.STATUSES[0]) !== listState.status) return false;
      if (listState.unit && (m.unit || '') !== listState.unit) return false;
      if (listState.cat && L.categoryOf(m, settings()) !== listState.cat) return false;
      if (listState.comp && (L.completeness(m, settings()).pct < 100) !== (listState.comp === 'missing')) return false;
      if (!q) return true;
      return [m.name, m.statNo, m.idNo].some((x) => String(x || '').includes(q));
    }).sort((a, b) => L.rankIndex(settings(), L.currentRank(b, settings())) - L.rankIndex(settings(), L.currentRank(a, settings())) || String(a.name).localeCompare(String(b.name), 'ar'));
  }
  function viewMembers() {
    $('#view').innerHTML = `
      <div class="view-title"><h2>سجل <span>المنتسبين</span></h2>
        <div class="toolbar">
          <div class="search"><input id="q" placeholder="بحث بالاسم أو الرقم الإحصائي أو رقم الهوية العسكرية" value="${e(listState.q)}"></div>
          <select id="fRank">${rankOptions(listState.rank, 'كل الرتب')}</select>
          <select id="fCat"><option value="">كل الأصناف</option>${Object.entries(L.CATEGORIES).map(([k, v]) => `<option value="${k}" ${listState.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <select id="fUnit"><option value="">كل المديريات / الأقسام</option>${unitsList().map((u) => `<option ${u === listState.unit ? 'selected' : ''}>${e(u)}</option>`).join('')}</select>
          <select id="fComp"><option value="">الاكتمال: الكل</option><option value="missing" ${listState.comp === 'missing' ? 'selected' : ''}>ناقص المعلومات</option><option value="full" ${listState.comp === 'full' ? 'selected' : ''}>مكتمل</option></select>
          <select id="fStatus"><option value="">كل الحالات</option>${L.STATUSES.map((s) => `<option ${s === listState.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <button class="btn primary" data-go="new">＋ إضافة</button>
        </div></div>
      <div class="card" style="padding:0"><div class="tbl-wrap" style="border:0" id="listBox"></div></div>`;
    $('#q').oninput = (ev) => { listState.q = ev.target.value; renderList(); };
    $('#fRank').onchange = (ev) => { listState.rank = ev.target.value; renderList(); };
    $('#fStatus').onchange = (ev) => { listState.status = ev.target.value; renderList(); };
    $('#fUnit').onchange = (ev) => { listState.unit = ev.target.value; renderList(); };
    $('#fCat').onchange = (ev) => { listState.cat = ev.target.value; renderList(); };
    $('#fComp').onchange = (ev) => { listState.comp = ev.target.value; renderList(); };
    bindCommon();
    renderList();
    $('#q').focus();
  }
  function renderList() {
    const list = filteredMembers();
    if (!list.length) { $('#listBox').innerHTML = `<div class="empty">${members().length ? 'لا توجد نتائج مطابقة' : 'لا يوجد منتسبين بعد — اضغط «إضافة» للبدء'}</div>`; return; }
    $('#listBox').innerHTML = `<table class="t"><thead><tr><th>ت</th><th>الصورة</th><th>الرقم الإحصائي</th><th>الاسم الرباعي واللقب</th><th>الرتبة</th><th>الترقية القادمة</th><th>الاستحقاق</th><th>الخدمة الفعلية</th><th>الاكتمال</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>
      ${list.map((m, i) => {
        const info = L.nextPromotion(m, settings());
        const st = m.status || L.STATUSES[0];
        return `<tr data-edit="${m.id}" style="cursor:pointer"><td>${i + 1}</td><td><img class="thumb" data-photo="${m.id}" alt=""></td>
          <td>${e(m.statNo)}</td><td style="font-weight:800">${e(m.name)}${m.unit ? `<div class="muted" style="font-size:11.5px;font-weight:600">${e(m.unit)}</div>` : ''}</td><td><span class="chip">${e(info.current)}</span></td>
          <td>${info.next ? `<span class="chip gold">${e(info.next)}</span>` : '<span class="chip green">آخر رتبة</span>'}</td>
          <td>${info.due ? L.fmtDate(info.due) : '—'}${info.delay ? ` <span class="chip red">+${info.delay} شهر</span>` : ''}${info.qadam ? ' <span class="chip green">قدم</span>' : ''}</td>
          <td style="font-size:12.5px">${(() => { const sv = L.serviceInfo(m); return sv.actual ? L.fmtYMD(sv.actual) : '—'; })()}</td>
          <td>${(() => { const c = L.completeness(m, settings()); return `<span title="الناقص: ${e(c.missing.join('، '))}">${compBar(c.pct)}</span>`; })()}</td>
          <td><span class="chip ${statusChip(st)}">${e(st)}</span>${(() => { const r = L.isActive(m) && L.retirementInfo(m, settings()); return r && r.level !== 'ok' ? ` <span class="chip red" title="التقاعد ${L.fmtDate(r.date)}">⌛ ${r.past ? 'تجاوز السن' : 'باقي ' + L.fmtYMD(r.rem)}</span>` : ''; })()}</td>
          <td><div class="row-actions">
            <button class="btn sm icon" title="طباعة" data-act="print" data-id="${m.id}">🖨</button>
            <button class="btn sm icon" title="PDF" data-act="pdf" data-id="${m.id}">PDF</button>
            <button class="btn sm icon" title="Word" data-act="word" data-id="${m.id}">W</button>
            <button class="btn sm icon gold" title="Excel" data-act="excel" data-id="${m.id}">X</button>
            <button class="btn sm icon danger" title="حذف" data-act="del" data-id="${m.id}">✕</button></div></td></tr>`;
      }).join('')}</tbody></table>`;
    bindCommon();
    $$('[data-act]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); memberAction(b.dataset.act, b.dataset.id); }));
    $$('img[data-photo]').forEach(async (img) => {
      const p = await photoOf(img.dataset.photo);
      if (p) img.src = p; else img.style.visibility = 'hidden';
    });
  }
  async function memberAction(act, id) {
    const m = members().find((x) => x.id === id);
    if (!m) return;
    if (act === 'del') {
      if (!(await confirmBox('حذف منتسب', `هل أنت متأكد من حذف «${m.name}» نهائياً؟\nلا يمكن التراجع عن الحذف.`, 'حذف', 'danger'))) return;
      S.data.members = members().filter((x) => x.id !== id);
      await api.deletePhoto(photoKey(m)); delete S.photoCache[id];
      await persist(); toast('تم الحذف', 'ok'); renderList(); return;
    }
    await exportMembers(act, [m], m.name);
  }
  async function exportMembers(kind, list, baseName) {
    if (!list.length) return toast('لا يوجد منتسبين للتصدير', 'err');
    const full = await withPhotos(list);
    const base = nameSafe(baseName) || 'استمارات المنتسبين';
    try {
      let r;
      if (kind === 'print') r = await api.printHtml(PrintT.membersHtml(full, settings(), S.logo));
      else if (kind === 'pdf') r = await api.exportPdf(PrintT.membersHtml(full, settings(), S.logo), base + '.pdf');
      else if (kind === 'word') r = await api.exportWord(full, settings(), base + '.docx');
      else if (kind === 'excel') r = await api.exportExcel([excelSheet(list)], base + '.xlsx');
      if (r && kind !== 'print') toast('تم الحفظ: ' + r, 'ok');
    } catch (err) { toast('خطأ: ' + err.message, 'err'); }
  }
  function excelSheet(list) {
    const st = settings();
    const headers = ['ت', 'الرقم الإحصائي', 'الاسم الرباعي واللقب', 'الصنف', 'الرتبة / الدرجة الحالية', 'المنصب', 'عدد العلاوات بالرتبة الحالية', 'العلاوة القادمة', 'العلاوات', 'رقم الهوية العسكرية', 'المديرية / القسم', 'الحالة', 'تاريخ التعيين', 'مدة الخدمة', 'القدم', 'الخدمة الفعلية', 'يطلب قدم', 'المدة الأصغرية', 'تاريخ الميلاد', 'التمديد', 'تاريخ الإحالة للتقاعد', 'أوامر التعيين', 'الترقيات', 'تاريخ آخر رتبة', 'الترقية القادمة', 'تاريخ الاستحقاق', 'المحافظة', 'القضاء', 'الحي', 'محلة', 'زقاق', 'دار / شقة', 'رقم الدار / الشقة', 'العمارة', 'المديريات التي خدم بها', 'العقوبات', 'ملاحظات'];
    const rows = list.map((m, i) => {
      const info = L.nextPromotion(m, st);
      const a = m.address || {};
      const sv = L.serviceInfo(m);
      const al = L.allowanceInfo(m, st);
      return [i + 1, m.statNo, m.name, L.CATEGORIES[L.categoryOf(m, st)], info.current, m.position, al ? al.count : '', al && al.nextLabel ? `${al.nextLabel} — ${L.fmtDate(al.due)}` : '',
        L.sortedAllowances(m).map((x) => `العلاوة ${L.ORDINALS[(+x.num || 1) - 1]}: ${x.issuer || '-'} / ${x.orderNo || '-'} في ${L.fmtDate(x.date)}`).join('\n'), m.idNo, m.unit, m.status || L.STATUSES[0], L.fmtDate(sv.from), sv.service ? L.fmtYMD(sv.service) : '', L.fmtYMD(sv.qadam), sv.actual ? L.fmtYMD(sv.actual) : '', info.qLeft ? L.fmtYMD(L.monthsYMD(info.qLeft)) : '', L.minorDays(m) ? `${L.minorDays(m)} يوم` : '', L.fmtDate(m.birthDate), (() => { const r = L.retirementInfo(m, st); return r && (r.ext.y || r.ext.m) ? L.fmtYMD(r.ext) : ''; })(), (() => { const r = L.retirementInfo(m, st); return r ? L.fmtDate(r.date) : ''; })(),
        (m.appointments || []).map((x) => `أمر ${x.no || '-'} في ${L.fmtDate(x.date) || '-'}${x.issuer ? ' / ' + x.issuer : ''}`).join('\n'),
        L.sortedPromotions(m).map((x) => `${x.rank}: ${x.issuer ? x.issuer + ' / ' : ''}أمر ${x.no || '-'} في ${L.fmtDate(x.date)}`).join('\n'),
        L.fmtDate(info.from), info.next || 'آخر رتبة', L.fmtDate(info.due),
        a.gov, a.district, a.hay, a.mahalla, a.zuqaq, a.type, a.houseNo, a.building,
        (m.directorates || []).map((x) => `${x.name || '-'} (كتاب ${x.bookNo || '-'} في ${L.fmtDate(x.date) || '-'}${x.releaseDate ? '، انفكاك ' + L.fmtDate(x.releaseDate) : ''})`).join('\n'),
        (m.penalties || []).map((x) => `${x.desc || '-'} (${x.months || 0} شهر)`).join('\n'), m.notes];
    });
    return { name: 'المنتسبين', title: `${st.org1} / ${st.org2} — سجل المنتسبين`, headers, rows,
      widths: [5, 14, 30, 13, 14, 18, 12, 24, 40, 15, 22, 13, 13, 20, 16, 20, 16, 13, 13, 12, 15, 38, 38, 13, 13, 13, 12, 12, 12, 10, 10, 10, 10, 10, 45, 25, 25] };
  }

  /* ============ الاستمارة ============ */
  function blankMember() {
    return { id: uid(), category: 'nco', position: '', allowances: [], statNo: '', name: '', idNo: '', unit: settings().org2, transfers: [], startRank: settings().ranks[0].name, status: L.STATUSES[0],
      appointments: [{ no: '', date: '', issuer: '' }], promotions: [], address: { type: '' }, directorates: [], penalties: [], notes: '', hasPhoto: false, _photo: undefined };
  }
  function viewForm() {
    const d = S.draft;
    const isNew = !members().some((m) => m.id === d.id);
    const a = d.address || (d.address = {});
    const cat = d.category = d.category || L.categoryOf(d, settings());
    const catRanks = L.ranksOfCategory(settings(), cat);
    const contract = cat === 'contract';
    $('#view').innerHTML = `
      <div class="view-title"><h2>${isNew ? 'إضافة' : 'تعديل'} <span>استمارة ${e(L.CATEGORIES[cat])}</span></h2>
        <div class="seg" id="catSeg">${Object.entries(L.CATEGORIES).map(([k, v]) => `<button data-cat="${k}" class="${k === cat ? 'on' : ''}">${v}</button>`).join('')}</div></div>
      <div class="card"><h3>المعلومات الشخصية</h3>
        <div class="personal"><div>
          <div class="grid g2">
            <label class="f">الرقم الإحصائي *<input class="num" data-b="statNo" value="${e(d.statNo)}" placeholder="أرقام فقط"></label>
            <label class="f">${cat === 'civil' ? 'الدرجة الحالية' : 'الرتبة الحالية'}<div class="ro rank-box" id="curRank"></div></label>
          </div>
          <label class="f mt">الاسم الرباعي واللقب *<input class="alpha" data-b="name" value="${e(d.name)}" placeholder="حروف فقط بدون أرقام" style="font-size:17px;font-weight:800"></label>
          <label class="f mt">المنصب<input data-b="position" value="${e(d.position)}" placeholder="المنصب / العمل الحالي"></label>
          <label class="f mt">المديرية / القسم<input data-b="unit" list="unitsDL" value="${e(d.unit)}" placeholder="الجهة اللي يخدم بيها حالياً"><datalist id="unitsDL">${unitsList().map((u) => `<option value="${e(u)}">`).join('')}</datalist></label>
          <div class="grid g3 mt">
            <label class="f">رقم الهوية العسكرية<input class="num" data-b="idNo" value="${e(d.idNo)}" placeholder="أرقام فقط"></label>
            ${contract ? '<label class="f">الرتبة<div class="ro">شرطي عقد — بدون رتب أو ترقيات</div></label>' : `<label class="f">${cat === 'civil' ? 'الدرجة عند التعيين' : 'الرتبة عند التعيين'}<select data-b="startRank">${rankOptions(d.startRank, '', catRanks)}</select></label>`}
            <label class="f">الحالة<select data-b="status">${L.STATUSES.map((s) => `<option ${s === d.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          </div>
          <div class="grid g3 mt">
            <label class="f">تاريخ الميلاد<input class="date" data-b="birthDate" value="${e(L.fmtDate(d.birthDate))}" placeholder="يوم/شهر/سنة"></label>
            <label class="f">العمر<div class="ro" id="ageBox">—</div></label>
            <label class="f">الإحالة للتقاعد<div class="ro" id="retBox">أدخل تاريخ الميلاد</div></label>
          </div>
          <div class="next-box" id="nextBox"></div>
          <div class="next-box" id="serviceBox"></div>
          <div class="next-box" id="qadamBox"></div>
          <div class="next-box" id="allowBox"></div>
        </div>
        <div><div class="photo-box" id="photoBox"><div class="ph"><span class="big">📷</span>اضغط لإضافة صورة</div></div>
          <div class="photo-tools"><button class="btn sm" id="photoPick">تغيير</button><button class="btn sm danger" id="photoDel">حذف</button></div></div>
        </div></div>
      <div class="card"><h3>أوامر التعيين <span class="act"><button class="btn sm" data-add="appointments">＋ إضافة أمر</button></span></h3><div class="rows" id="rows-appointments"></div></div>
      ${contract ? '' : `<div class="card"><h3>${cat === 'civil' ? 'الترفيعات (الدرجات)' : 'الترقيات'} <span class="act"><button class="btn sm" data-add="promotions">＋ إضافة ${cat === 'civil' ? 'ترفيع' : 'ترقية'}</button></span></h3><div class="rows" id="rows-promotions"></div></div>
      <div class="card"><h3>العلاوات <span class="act"><button class="btn sm" data-add="allowances">＋ إضافة علاوة</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">العلاوة كل ${settings().allowanceYears[cat] || 1} سنة (تتغير من الإعدادات) — تنعد ضمن الرتبة الحالية، لغاية العلاوة العشرين</div><div class="rows" id="rows-allowances"></div></div>`}
      <div class="card"><h3>عنوان السكن</h3>
        <div class="grid g4">
          <label class="f">المحافظة<select data-a="gov"><option value="">— اختر —</option>${L.GOVERNORATES.map((g) => `<option ${g === a.gov ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
          <label class="f">القضاء<input data-a="district" value="${e(a.district)}"></label>
          <label class="f">الحي<input data-a="hay" value="${e(a.hay)}"></label>
          <label class="f">محلة<input data-a="mahalla" value="${e(a.mahalla)}"></label>
          <label class="f">زقاق<input data-a="zuqaq" value="${e(a.zuqaq)}"></label>
          <label class="f">دار / شقة<select data-a="type"><option value="">— اختر —</option>${['دار', 'شقة'].map((x) => `<option ${x === a.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="f">رقم الدار / الشقة<input data-a="houseNo" value="${e(a.houseNo)}"></label>
          <label class="f">العمارة<input data-a="building" value="${e(a.building)}" ${a.type === 'دار' ? 'disabled' : ''} placeholder="للشقة فقط"></label>
        </div></div>
      <div class="card"><h3>المديريات التي خدم بها <span class="act"><button class="btn sm" data-add="directorates">＋ إضافة مديرية</button></span></h3><div class="rows" id="rows-directorates"></div></div>
      <div class="card"><h3>العقوبات المؤخرة للترقية <span class="act"><button class="btn sm" data-add="penalties">＋ إضافة عقوبة</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">مدة التأخير بالأشهر تُضاف تلقائياً على موعد استحقاق الترقية القادمة</div><div class="rows" id="rows-penalties"></div></div>
      <div class="card"><h3>القدم الممنوح (اختياري) <span class="act"><button class="btn sm" data-add="qadam">＋ إضافة قدم</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">القدم يُضاف على الخدمة الفعلية ويقدّم الترقية — كل 6 أشهر قدم = وجبة وحدة. اللي ما يُستخدم يترحّل تلقائياً للترقية اللي بعدها ويطلع بمربع «يطلب قدم»</div><div class="rows" id="rows-qadam"></div></div>
      <div class="card"><h3>المدة الأصغرية</h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">بالأيام (حد أقصى ${L.MINOR_MAX} يوم) — تؤخر تاريخ بداية الخدمة وجدول الترقيات. مثال: تعيين 20/07/2004 + 6 أيام = بداية 26/07/2004</div>
        <div class="grid g4">
          <label class="f">المدة الأصغرية (يوم)<input class="num" data-mi="days" value="${e((d.minor || {}).days)}" placeholder="0 - ${L.MINOR_MAX}" maxlength="2"></label>
          <label class="f">جهة إصدار الكتاب<input data-mi="issuer" value="${e((d.minor || {}).issuer)}"></label>
          <label class="f">رقم الكتاب<input class="num" data-mi="bookNo" value="${e((d.minor || {}).bookNo)}"></label>
          <label class="f">تاريخ الكتاب<input class="date" data-mi="date" value="${e(L.fmtDate((d.minor || {}).date))}" placeholder="يوم/شهر/سنة"></label>
        </div></div>
      <div class="card"><h3>تمديد الخدمة (التقاعد) <span class="act"><button class="btn sm" data-add="extensions">＋ إضافة تمديد</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">مدة التمديد تُضاف على تاريخ الإحالة للتقاعد</div><div class="rows" id="rows-extensions"></div></div>
      <div class="card"><h3>سجل النقل بين المديريات <span class="act"><button class="btn sm" data-add="transfers">＋ إضافة نقل</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 10px">يُسجَّل تلقائياً عند تغيير «المديرية / القسم» أو عند الدمج بتوحيد الموقف</div><div class="rows" id="rows-transfers"></div></div>
      <div class="card"><h3>ملاحظات</h3><textarea data-b="notes">${e(d.notes)}</textarea></div>
      <div class="form-actions">
        <button class="btn primary" id="saveBtn">✔ حفظ</button>
        <button class="btn green" id="saveNewBtn">حفظ وإضافة جديد</button>
        <button class="btn gold" id="fPrint">🖨 طباعة</button>
        <button class="btn" id="fPdf">PDF</button>
        <button class="btn" id="fWord">Word</button>
        <button class="btn gold" id="fExcel">Excel</button>
        <button class="btn danger" id="cancelBtn" style="margin-right:auto">إلغاء</button>
      </div>`;
    $$('#catSeg button').forEach((b) => (b.onclick = () => {
      const c = b.dataset.cat;
      if (c === S.draft.category) return;
      S.draft.category = c; S.dirty = true;
      const rs = L.ranksOfCategory(settings(), c);
      if (c !== 'contract' && !rs.some((r) => r.name === S.draft.startRank)) S.draft.startRank = rs[0] && rs[0].name;
      S.draft.promotions = (S.draft.promotions || []).filter((p) => rs.some((r) => r.name === p.rank));
      viewForm();
    }));
    ['allowances', 'appointments', 'promotions', 'directorates', 'penalties', 'qadam', 'extensions', 'transfers'].forEach(renderRows);
    bindInputs($('#view'));
    $$('[data-add]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.add;
      const blank = { appointments: { no: '', date: '', issuer: '' }, promotions: { rank: '', issuer: '', no: '', date: '' }, allowances: { num: String(((L.allowanceInfo(d, settings()) || {}).nextNum) || ((d.allowances || []).length + 1)), issuer: '', orderNo: '', date: '' }, directorates: { name: '', bookNo: '', date: '', releaseDate: '' }, penalties: { desc: '', months: '', date: '' }, qadam: { reason: '', applyTo: 'auto', years: '', months: '', days: '', orderNo: '', date: '' }, extensions: { years: '', months: '', issuer: '', orderNo: '', date: '', reason: '' }, transfers: { from: d.unit || '', to: '', orderNo: '', date: '', note: '' } }[k];
      (d[k] = d[k] || []).push(blank); S.dirty = true; renderRows(k);
      const last = $(`#rows-${k} .rowline:last-child input, #rows-${k} .rowline:last-child select`); if (last) last.focus();
    }));
    $('#photoBox').onclick = $('#photoPick').onclick = () => $('#photoInput').click();
    $('#photoDel').onclick = () => { d._photo = null; S.dirty = true; showPhoto(); };
    $('#saveBtn').onclick = () => saveDraft(false);
    $('#saveNewBtn').onclick = () => saveDraft(true);
    $('#cancelBtn').onclick = () => go('members');
    $('#fPrint').onclick = () => draftExport('print');
    $('#fPdf').onclick = () => draftExport('pdf');
    $('#fWord').onclick = () => draftExport('word');
    $('#fExcel').onclick = () => draftExport('excel');
    showPhoto(); updateNext();
    $('[data-b="statNo"]').focus();
  }
  async function draftExport(kind) {
    const d = S.draft;
    const photo = d._photo !== undefined ? d._photo : await photoOf(d.id);
    const m = { ...d, photoData: photo };
    const base = nameSafe(d.name) || 'استمارة';
    try {
      let r;
      if (kind === 'print') r = await api.printHtml(PrintT.membersHtml([m], settings(), S.logo));
      if (kind === 'pdf') r = await api.exportPdf(PrintT.membersHtml([m], settings(), S.logo), base + '.pdf');
      if (kind === 'word') r = await api.exportWord([m], settings(), base + '.docx');
      if (kind === 'excel') r = await api.exportExcel([excelSheet([m])], base + '.xlsx');
      if (r && kind !== 'print') toast('تم الحفظ: ' + r, 'ok');
    } catch (err) { toast('خطأ: ' + err.message, 'err'); }
  }
  async function showPhoto() {
    const d = S.draft;
    const p = d._photo !== undefined ? d._photo : await photoOf(d.id);
    $('#photoBox').innerHTML = p ? `<img src="${p}">` : '<div class="ph"><span class="big">📷</span>اضغط لإضافة صورة</div>';
  }
  $('#photoInput').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f || !S.draft) return;
    const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    // احتواء تلقائي: الصورة كاملة بدون قص، بأقصى حجم 600×750
    const s = Math.min(1, 600 / img.width, 750 / img.height);
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    S.draft._photo = c.toDataURL('image/jpeg', 0.88); S.dirty = true;
    showPhoto();
  });

  const ROW_DEF = {
    appointments: { cls: 'r-app', fields: [['no', 'رقم الأمر', 'num'], ['date', 'تاريخ الأمر', 'date'], ['issuer', 'جهة إصدار الأمر', '']] },
    promotions: { cls: 'r-pro', fields: [['rank', 'الرتبة / الدرجة', 'rank'], ['issuer', 'جهة الإصدار', ''], ['no', 'رقم الأمر', 'num'], ['date', 'التاريخ', 'date']] },
    allowances: { cls: 'r-alw', fields: [['num', 'العلاوة', 'ordinal'], ['issuer', 'الجهة', ''], ['orderNo', 'الرقم', 'num'], ['date', 'التاريخ', 'date']] },
    directorates: { cls: 'r-dir', fields: [['name', 'اسم المديرية', ''], ['bookNo', 'رقم الكتاب', 'num'], ['date', 'التاريخ', 'date'], ['releaseDate', 'تاريخ الانفكاك', 'date']] },
    penalties: { cls: 'r-pen', fields: [['desc', 'العقوبة / السبب', ''], ['months', 'مدة التأخير (شهر)', 'num'], ['date', 'تاريخ العقوبة *', 'date']] },
    transfers: { cls: 'r-trf', fields: [['from', 'من', ''], ['to', 'إلى', ''], ['orderNo', 'رقم الأمر', 'num'], ['date', 'التاريخ', 'date'], ['note', 'ملاحظة', '']] },
    extensions: { cls: 'r-ext', fields: [['years', 'سنة', 'num'], ['months', 'شهر', 'num'], ['issuer', 'الجهة', ''], ['orderNo', 'رقم الأمر', 'num'], ['date', 'التاريخ', 'date'], ['reason', 'سبب التمديد', '']] },
    qadam: { cls: 'r-qad', fields: [['reason', 'سبب القدم', ''], ['applyTo', 'يُحتسب لـ', 'applyTo'], ['years', 'سنة', 'num'], ['months', 'شهر', 'num'], ['days', 'يوم', 'num'], ['orderNo', 'رقم الأمر', 'num'], ['date', 'تاريخ المنح *', 'date']] },
  };
  function renderRows(k) {
    const box = $(`#rows-${k}`);
    if (!box) return;
    const list = S.draft[k] || [];
    const def = ROW_DEF[k];
    if (!list.length) { box.innerHTML = '<div class="empty" style="padding:14px">لا يوجد — اضغط زر الإضافة</div>'; return; }
    box.innerHTML = list.map((row, i) => `<div class="rowline ${def.cls}"><div class="idx">${i + 1}</div>
      ${def.fields.map(([f, lab, type]) => {
        const locked = k === 'promotions' && f !== 'rank' && !row.rank;
        if (type === 'applyTo') {
          const svc = row.applyTo === 'service';
          return `<label class="f">${lab}<select data-l="${k}" data-i="${i}" data-k="${f}"><option value="auto" ${svc ? '' : 'selected'}>الترقية (والباقي يترحّل)</option><option value="service" ${svc ? 'selected' : ''}>للخدمة فقط</option></select></label>`;
        }
        if (type === 'rank') return `<label class="f">${lab}<select data-l="${k}" data-i="${i}" data-k="${f}">${rankOptions(row.rank, '— اختر —', L.promotableRanks(settings()).filter((r) => L.groupOf(r) === S.draft.category))}</select></label>`;
        if (type === 'ordinal') return `<label class="f">${lab}<select data-l="${k}" data-i="${i}" data-k="${f}">${L.ORDINALS.map((o, j) => `<option value="${j + 1}" ${String(row[f]) === String(j + 1) ? 'selected' : ''}>العلاوة ${o}</option>`).join('')}</select></label>`;
        const val = type === 'date' ? L.fmtDate(row[f]) : row[f];
        return `<label class="f">${lab}<input class="${type}" data-l="${k}" data-i="${i}" data-k="${f}" value="${e(val)}" ${type === 'date' ? 'placeholder="يوم/شهر/سنة"' : ''} ${locked ? 'disabled title="اختر الرتبة أولاً"' : ''}></label>`;
      }).join('')}
      <button class="btn sm icon danger" data-del="${k}" data-i="${i}" title="حذف">✕</button></div>`).join('');
    bindInputs(box);
    $$('[data-del]', box).forEach((b) => (b.onclick = () => { S.draft[k].splice(+b.dataset.i, 1); S.dirty = true; renderRows(k); updateNext(); }));
  }
  function setVal(el, v) {
    const d = S.draft;
    if (el.dataset.b) d[el.dataset.b] = v;
    else if (el.dataset.a) d.address[el.dataset.a] = v;
    else if (el.dataset.mi) (d.minor = d.minor || {})[el.dataset.mi] = v;
    else if (el.dataset.l) d[el.dataset.l][+el.dataset.i][el.dataset.k] = v;
    S.dirty = true;
  }
  function bindInputs(root) {
    $$('input, select, textarea', root).forEach((el) => {
      if (el.id === 'photoInput' || el._bound) return;
      el._bound = true;
      if (el.classList.contains('num')) {
        el.addEventListener('input', () => {
          let clean = L.onlyDigits(el.value);
          if (clean !== el.value) { el.value = clean; flash(el, 'هذا الحقل يقبل أرقاماً فقط'); }
          if (el.dataset.mi === 'days' && +clean > L.MINOR_MAX) { clean = String((S.draft.minor || {}).days || ''); el.value = clean; flash(el, `المدة الأصغرية حدها ${L.MINOR_MAX} يوم فقط`); }
          setVal(el, clean); if (['penalties', 'qadam', 'extensions'].includes(el.dataset.l) || el.dataset.mi === 'days') updateNext();
        });
      } else if (el.classList.contains('alpha')) {
        el.addEventListener('input', () => {
          if (L.hasDigits(el.value)) { el.value = el.value.replace(/[0-9٠-٩۰-۹]/g, ''); flash(el, 'الاسم يُكتب بالحروف فقط بدون أرقام'); }
          setVal(el, el.value.replace(/\s+/g, ' ').trimStart());
        });
      } else if (el.classList.contains('date')) {
        el.addEventListener('input', () => { el.value = L.toWesternDigits(el.value).replace(/[^\d/\-.]/g, ''); el.classList.remove('bad'); });
        el.addEventListener('blur', () => {
          if (!el.value.trim()) { setVal(el, ''); updateNext(); return; }
          const iso = L.parseDate(el.value);
          if (!iso) { el.classList.add('bad'); toast('تاريخ غير صحيح — اكتبه مثل 12/3/26', 'err'); return; }
          el.value = L.fmtDate(iso); el.classList.remove('bad'); setVal(el, iso);
          if (el.dataset.l === 'directorates') checkRelease(+el.dataset.i, el);
          updateNext();
        });
        el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') el.blur(); });
      } else {
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
          setVal(el, el.value);
          if (el.dataset.l === 'promotions' && el.dataset.k === 'rank') { renderRows('promotions'); }
          if (el.dataset.a === 'type') { const b = $('[data-a="building"]'); b.disabled = el.value === 'دار'; if (b.disabled) { b.value = ''; S.draft.address.building = ''; } }
          if (el.dataset.b === 'startRank' || ['promotions', 'qadam', 'allowances'].includes(el.dataset.l)) updateNext();
        });
      }
    });
  }
  function checkRelease(i, el) {
    const r = S.draft.directorates[i];
    if (r.date && r.releaseDate && r.releaseDate < r.date) { el.classList.add('bad'); toast('تاريخ الانفكاك يجب أن يكون بعد تاريخ الكتاب', 'err'); }
  }
  function flash(el, msg) {
    el.classList.add('bad'); setTimeout(() => el.classList.remove('bad'), 700);
    if (!el._warned || Date.now() - el._warned > 2500) { toast(msg, 'err'); el._warned = Date.now(); }
  }
  function updateNext() {
    const box = $('#nextBox'); if (!box) return;
    const info = L.nextPromotion(S.draft, settings());
    $('#curRank').textContent = info.current;
    const al = L.allowanceInfo(S.draft, settings());
    $('#allowBox').innerHTML = al ? `<label class="f">العلاوات بالرتبة الحالية<div class="ro">${al.count} ${al.count ? '(آخرها ' + L.ORDINALS[al.count - 1] + ')' : ''}</div></label>
      <label class="f">العلاوة القادمة<div class="ro gold">${al.nextLabel || 'اكتملت (20)'}</div></label>
      <label class="f">استحقاق العلاوة<div class="ro ${al.due && al.due <= L.todayISO() ? 'red' : 'gold'}">${al.due ? L.fmtDate(al.due) : '—'}</div></label>` : '';
    const ri = L.retirementInfo(S.draft, settings());
    $('#ageBox').textContent = ri ? L.fmtYMD(ri.ageNow) : '—';
    const rb = $('#retBox');
    rb.className = 'ro ' + (ri ? { past: 'red', soon: 'gold', ok: 'green' }[ri.level] : '');
    rb.textContent = ri ? `${L.fmtDate(ri.date)} — ${ri.past ? 'تجاوز بـ ' : 'باقي '}${L.fmtYMD(ri.rem)}` : 'أدخل تاريخ الميلاد';
    box.innerHTML = `<label class="f">تاريخ نيل الرتبة الحالية<div class="ro">${info.from ? L.fmtDate(info.from) : '—'}</div></label>
      <label class="f">الترقية القادمة<div class="ro gold">${info.next ? e(info.next) : 'آخر رتبة'}</div></label>
      <label class="f">تاريخ الاستحقاق<div class="ro gold">${info.due ? L.fmtDate(info.due) + (info.delay ? ` (+${info.delay} شهر)` : '') + (info.qadam ? ` (−قدم ${L.fmtYMD(info.qadam)})` : '') : (info.next ? 'أدخل تاريخ التعيين' : '—')}</div></label>`;
    const sv = L.serviceInfo(S.draft);
    $('#serviceBox').innerHTML = `<label class="f">مدة الخدمة${sv.from ? ` (من ${L.fmtDate(sv.from)})` : ''}<div class="ro">${sv.service ? L.fmtYMD(sv.service) : 'أدخل تاريخ التعيين'}</div></label>
      <label class="f">القدم الممنوح<div class="ro">${L.fmtYMD(sv.qadam)}</div></label>
      <label class="f">الخدمة الفعلية<div class="ro gold">${sv.actual ? L.fmtYMD(sv.actual) : '—'}</div></label>`;
    $('#qadamBox').innerHTML = `<label class="f">رصيد القدم للترقية<div class="ro">${info.qPool ? L.fmtYMD(L.monthsYMD(info.qPool)) : '0'}</div></label>
      <label class="f">يُستخدم بالترقية القادمة<div class="ro">${info.qUsed ? L.fmtYMD(L.monthsYMD(info.qUsed)) : '0'}</div></label>
      <label class="f">يطلب قدم (المتبقي)<div class="ro rank-box" style="font-size:16px">${info.qLeft ? L.fmtYMD(L.monthsYMD(info.qLeft)) : 'لا يوجد'}</div></label>`;
  }
  async function saveDraft(andNew) {
    $$('input.date').forEach((el) => el.dispatchEvent(new Event('blur')));
    if ($$('input.bad').length) { toast('صحح الحقول المؤشرة باللون الأحمر أولاً', 'err'); $('input.bad').focus(); return; }
    const d = S.draft;
    d.name = (d.name || '').trim();
    if (!d.statNo) { toast('الرقم الإحصائي مطلوب', 'err'); $('[data-b="statNo"]').focus(); return; }
    if (!d.name) { toast('الاسم الرباعي واللقب مطلوب', 'err'); $('[data-b="name"]').focus(); return; }
    const dup = members().find((m) => m.statNo === d.statNo && m.id !== d.id);
    if (dup) { toast(`الرقم الإحصائي مستخدم مسبقاً للمنتسب: ${dup.name}`, 'err'); return; }
    const clean = (arr, keys) => (arr || []).filter((r) => keys.some((k) => String(r[k] || '').trim()));
    d.appointments = clean(d.appointments, ['no', 'date', 'issuer']);
    d.promotions = clean(d.promotions, ['rank']);
    d.allowances = clean(d.allowances, ['issuer', 'orderNo', 'date']);
    if (d.allowances.some((x) => !x.date)) { toast('أدخل تاريخ كل علاوة', 'err'); return; }
    if (d.category === 'contract') { d.promotions = []; d.allowances = []; }
    d.directorates = clean(d.directorates, ['name', 'bookNo', 'date', 'releaseDate']);
    d.penalties = clean(d.penalties, ['desc', 'months']);
    d.qadam = clean(d.qadam, ['years', 'months', 'days']);
    d.extensions = clean(d.extensions, ['years', 'months']);
    d.transfers = clean(d.transfers, ['from', 'to']);
    d.unit = String(d.unit || '').trim();
    const old = members().find((m) => m.id === d.id);
    if (old && old.unit && d.unit && old.unit !== d.unit && !d.transfers.some((t) => t.from === old.unit && t.to === d.unit)) {
      d.transfers.push({ from: old.unit, to: d.unit, orderNo: '', date: L.todayISO(), note: 'تعديل من الاستمارة' });
    }
    if (d.penalties.some((x) => !x.date) || d.qadam.some((x) => !x.date)) { toast('أدخل تاريخ العقوبة / تاريخ منح القدم لكل سطر', 'err'); return; }
    const wanted = photoFileName(d);
    if (d._photo !== undefined) {
      if (d.hasPhoto) await api.deletePhoto(photoKey(d));
      if (d._photo) { await api.savePhoto(wanted, d._photo); d.photoFile = wanted; d.hasPhoto = true; }
      else { d.photoFile = null; d.hasPhoto = false; }
      S.photoCache[d.id] = d._photo;
    } else if (d.hasPhoto && photoKey(d) !== wanted) {
      await api.renamePhoto(photoKey(d), wanted); d.photoFile = wanted;
    }
    const { _photo, ...rec } = d;
    rec.updatedAt = new Date().toISOString();
    const i = members().findIndex((m) => m.id === d.id);
    if (i >= 0) members()[i] = rec; else { rec.createdAt = rec.updatedAt; members().push(rec); }
    if (!(await persist())) return;
    S.dirty = false;
    toast('تم حفظ المنتسب بنجاح ✔', 'ok');
    if (andNew) go('new'); else go('members');
  }

  /* ============ الترقيات والفرز ============ */
  const modeSeg = () => `<div class="seg" id="modeSeg"><button data-m="promo" class="${S.promoMode !== 'allow' ? 'on' : ''}">★ الترقيات</button><button data-m="allow" class="${S.promoMode === 'allow' ? 'on' : ''}">＋ العلاوات</button></div>`;
  const bindModeSeg = () => $$('#modeSeg button').forEach((b) => (b.onclick = () => { S.promoMode = b.dataset.m; viewPromotions(); }));
  const CAT_TABS = [['all', 'الكل'], ['nco', 'المنتسبين'], ['officer', 'الضباط'], ['civil', 'الموظفين المدنيين']];
  const catSeg = (id, cur) => `<div class="seg" id="${id}">${CAT_TABS.map(([k, l]) => `<button data-g="${k}" class="${cur === k ? 'on' : ''}">${l} <b data-cnt="${k}" style="margin-right:4px"></b></button>`).join('')}</div>`;
  function viewPromotions() {
    if (S.promoMode === 'allow') return viewAllowances();
    const up = L.upcomingCycle(settings());
    S.promo = S.promo || { year: up.year, cycle: up.cycle, group: 'all', selected: new Set(), orderNo: '' };
    const p = S.promo;
    const st = settings();
    const split = st.groupSplitRank;
    const idx = L.rankIndex(st, split);
    const lowNames = L.promotableRanks(st).filter((r) => L.groupOf(r) === 'nco' && L.rankIndex(st, r.name) < idx).map((r) => r.name).join(' و ');
    $('#view').innerHTML = `
      <div class="view-title"><h2>الترقيات <span>والفرز</span></h2>${modeSeg()}</div>
      <div class="card"><h3>الصنف <span class="muted" style="font-size:12.5px;font-weight:600">(الشرطي عقد ما يترقى)</span></h3>${catSeg('pCat', ['all', 'nco', 'officer', 'civil'].includes(p.group) ? p.group : '')}</div>
      <div class="card"><h3>اختيار الوجبة</h3>
        <div class="toolbar">
          <label class="f" style="width:140px">السنة<input class="num" id="pYear" value="${p.year}" maxlength="4"></label>
          <label class="f">الوجبة<div class="seg" id="pCycle">
            <button data-c="jan" class="${p.cycle === 'jan' ? 'on' : ''}">كانون (${st.cycles.janDay}/1)</button>
            <button data-c="jul" class="${p.cycle === 'jul' ? 'on' : ''}">تموز (${st.cycles.julDay}/7)</button></div></label>
          <label class="f" style="min-width:300px">الفئة<select id="pGroup">
            <option value="all">جميع المستحقين</option>
            <option value="nco" ${p.group === 'nco' ? 'selected' : ''}>جميع المراتب</option>
            <option value="officer" ${p.group === 'officer' ? 'selected' : ''}>جميع الضباط (كل 4 سنوات)</option>
            <option value="civil" ${p.group === 'civil' ? 'selected' : ''}>جميع الموظفين المدنيين</option>
            <option value="low" ${p.group === 'low' ? 'selected' : ''}>الترقية إلى ${e(lowNames || '—')}</option>
            <option value="high" ${p.group === 'high' ? 'selected' : ''}>الترقية إلى ${e(split)} فما فوق</option>
            ${Object.entries(L.GROUPS).map(([g, lab]) => `<optgroup label="رتبة محددة — ${lab}">${L.promotableRanks(st).filter((r) => L.groupOf(r) === g).map((r) => `<option value="${e(r.name)}" ${p.group === r.name ? 'selected' : ''}>الترقية إلى ${e(r.name)}</option>`).join('')}</optgroup>`).join('')}
          </select></label>
          <div style="align-self:flex-end" class="flex">
            <button class="btn gold" id="pExcel">Excel</button><button class="btn" id="pWord">Word</button><button class="btn" id="pPrint">🖨 طباعة القائمة</button><button class="btn" id="pPdf">PDF</button>
          </div>
        </div></div>
      <div class="card"><h3>المستحقين <span class="count-big" id="pCount"></span></h3><div id="pList"></div>
        <div class="promo-bar">
          <label class="f">جهة الإصدار<input id="pIssuer" value="${e(p.issuer || '')}" placeholder="مثلاً: وزارة الداخلية"></label>
          <label class="f">رقم أمر الترقية<input class="num" id="pOrder" value="${e(p.orderNo)}" placeholder="أرقام فقط"></label>
          <label class="f">تاريخ الترقية<div class="ro gold" id="pDate"></div></label>
          <button class="btn green" id="pDo" style="align-self:flex-end">★ ترقية المحددين دفعة واحدة</button>
          <span class="muted" id="pSel" style="align-self:flex-end"></span>
        </div></div>`;
    $('#pYear').oninput = (ev) => { ev.target.value = L.onlyDigits(ev.target.value).slice(0, 4); if (ev.target.value.length === 4) { p.year = +ev.target.value; p.selected.clear(); renderPromo(); } };
    $$('#pCycle button').forEach((b) => (b.onclick = () => { p.cycle = b.dataset.c; p.selected.clear(); $$('#pCycle button').forEach((x) => x.classList.toggle('on', x === b)); renderPromo(); }));
    $('#pGroup').onchange = (ev) => { p.group = ev.target.value; p.selected.clear(); renderPromo(); };
    $('#pOrder').oninput = (ev) => { ev.target.value = L.onlyDigits(ev.target.value); p.orderNo = ev.target.value; };
    $('#pIssuer').oninput = (ev) => { p.issuer = ev.target.value; };
    bindModeSeg();
    $$('#pCat button').forEach((b) => (b.onclick = () => { p.group = b.dataset.g; p.selected.clear(); viewPromotions(); }));
    $('#pDo').onclick = doPromote;
    $('#pExcel').onclick = () => promoExport('excel');
    $('#pWord').onclick = () => promoExport('word');
    $('#pPrint').onclick = () => promoExport('print');
    $('#pPdf').onclick = () => promoExport('pdf');
    renderPromo();
  }
  function promoList() { const p = S.promo; return L.eligibleList(members(), settings(), p.year, p.cycle, p.group); }
  function renderPromo() {
    CAT_TABS.forEach(([k]) => { const el = $(`#pCat [data-cnt="${k}"]`); if (el) el.textContent = L.eligibleList(members(), settings(), S.promo.year, S.promo.cycle, k).length; });
    const p = S.promo;
    const list = promoList();
    const date = L.cycleDate(settings(), p.year, p.cycle);
    $('#pDate').textContent = L.fmtDate(date);
    $('#pCount').textContent = `— ${list.length} منتسب`;
    if (!list.length) { $('#pList').innerHTML = '<div class="empty">لا يوجد مستحقين لهذه الوجبة والفئة</div>'; updateSel(); return; }
    if (p.selected.size === 0 && !p._touched) list.forEach(({ m }) => p.selected.add(m.id));
    $('#pList').innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th><input type="checkbox" id="pAll"></th><th>ت</th><th>الرقم الإحصائي</th><th>الاسم</th><th>الرتبة الحالية</th><th>الترقية إلى</th><th>تاريخ آخر رتبة</th><th>تاريخ الاستحقاق</th><th>ملاحظة</th></tr></thead><tbody>
      ${list.map(({ m, info }, i) => `<tr class="${p.selected.has(m.id) ? 'sel' : ''}"><td><input type="checkbox" data-pid="${m.id}" ${p.selected.has(m.id) ? 'checked' : ''}></td><td>${i + 1}</td>
        <td>${e(m.statNo)}</td><td style="font-weight:800">${e(m.name)}</td><td><span class="chip">${e(info.current)}</span></td><td><span class="chip gold">${e(info.next)}</span></td>
        <td>${L.fmtDate(info.from)}</td><td>${L.fmtDate(info.due)}</td><td>${info.qadam ? `<span class="chip green">يُستخدم قدم ${L.fmtYMD(info.qadam)}</span> ` : ''}${info.qLeft ? `<span class="chip gold">يطلب قدم ${L.fmtYMD(L.monthsYMD(info.qLeft))}</span> ` : ''}${info.delay ? `<span class="chip red">مؤخر ${info.delay} شهر</span>` : (info.due < L.cycleDate(settings(), p.cycle === 'jan' ? p.year - 1 : p.year, p.cycle === 'jan' ? 'jul' : 'jan') ? '<span class="chip pink">متأخر من وجبة سابقة</span>' : '')}</td></tr>`).join('')}
      </tbody></table></div>`;
    $$('[data-pid]').forEach((c) => (c.onchange = () => { p._touched = true; c.checked ? p.selected.add(c.dataset.pid) : p.selected.delete(c.dataset.pid); c.closest('tr').classList.toggle('sel', c.checked); updateSel(); }));
    $('#pAll').checked = list.every(({ m }) => p.selected.has(m.id));
    $('#pAll').onchange = (ev) => { p._touched = true; list.forEach(({ m }) => (ev.target.checked ? p.selected.add(m.id) : p.selected.delete(m.id))); renderPromo(); };
    updateSel();
  }
  function updateSel() {
    const ids = new Set(promoList().map(({ m }) => m.id));
    const n = [...S.promo.selected].filter((id) => ids.has(id)).length;
    $('#pSel').textContent = `المحددين: ${n}`;
  }
  async function doPromote() {
    const p = S.promo;
    const list = promoList().filter(({ m }) => p.selected.has(m.id));
    if (!list.length) return toast('لم يتم تحديد أي منتسب', 'err');
    if (!p.orderNo) { toast('أدخل رقم أمر الترقية', 'err'); $('#pOrder').focus(); return; }
    const date = L.cycleDate(settings(), p.year, p.cycle);
    if (!(await confirmBox('تأكيد الترقية الجماعية', `سيتم ترقية ${list.length} منتسب بتاريخ ${L.fmtDate(date)} بموجب الأمر رقم ${p.orderNo}.\nكل منتسب يُرقّى إلى الرتبة التالية لرتبته الحالية.`, 'ترقية', 'green'))) return;
    for (const { m, info } of list) {
      (m.promotions = m.promotions || []).push({ rank: info.next, issuer: p.issuer || '', no: p.orderNo, date, batch: true });
    }
    if (await persist()) {
      toast(`تمت ترقية ${list.length} منتسب بنجاح ★`, 'ok');
      p.selected.clear(); p._touched = false; p.orderNo = '';
      viewPromotions();
    }
  }
  /* ---- العلاوات ---- */
  function endOfMonth() { const t = L.todayISO(); const [y, m] = t.split('-').map(Number); return L.addYMD(`${y}-${String(m).padStart(2, '0')}-01`, 0, 1, -1); }
  function allowList() { const a = S.alw; return L.eligibleAllowances(members(), settings(), a.upto, a.cat); }
  function viewAllowances() {
    S.alw = S.alw || { upto: endOfMonth(), cat: 'all', selected: new Set(), issuer: '', orderNo: '' };
    const a = S.alw;
    const st = settings();
    $('#view').innerHTML = `
      <div class="view-title"><h2>العلاوات <span>السنوية</span></h2>${modeSeg()}</div>
      <div class="card"><h3>الصنف <span class="muted" style="font-size:12.5px;font-weight:600">(مدة العلاوة: منتسبين ${st.allowanceYears.nco} — ضباط ${st.allowanceYears.officer} — مدنيين ${st.allowanceYears.civil} سنة)</span></h3>${catSeg('aCat', a.cat)}</div>
      <div class="card"><h3>الفرز</h3><div class="toolbar">
        <label class="f" style="width:200px">المستحقين لغاية تاريخ<input class="date" id="aUpto" value="${L.fmtDate(a.upto)}"></label>
        <div style="align-self:flex-end" class="flex"><button class="btn gold" id="aExcel">Excel</button><button class="btn" id="aWord">Word</button><button class="btn" id="aPdf">PDF</button><button class="btn" id="aPrint">🖨 طباعة</button></div>
      </div></div>
      <div class="card"><h3>المستحقين للعلاوة <span class="count-big" id="aCount"></span></h3><div id="aList"></div>
        <div class="promo-bar">
          <label class="f">الجهة<input id="aIssuer" value="${e(a.issuer)}"></label>
          <label class="f">الرقم<input class="num" id="aOrder" value="${e(a.orderNo)}" placeholder="أرقام فقط"></label>
          <button class="btn green" id="aDo" style="align-self:flex-end">＋ منح العلاوة للمحددين</button>
          <span class="muted" style="align-self:flex-end">كل منتسب ياخذ علاوته القادمة بتاريخ استحقاقها</span>
        </div></div>`;
    bindModeSeg();
    $$('#aCat button').forEach((b) => (b.onclick = () => { a.cat = b.dataset.g; a.selected.clear(); a._touched = false; viewAllowances(); }));
    const up = $('#aUpto');
    up.addEventListener('blur', () => { const iso = L.parseDate(up.value); if (!iso) { up.classList.add('bad'); return; } up.classList.remove('bad'); up.value = L.fmtDate(iso); a.upto = iso; a.selected.clear(); a._touched = false; renderAllow(); });
    up.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') up.blur(); });
    $('#aIssuer').oninput = (ev) => { a.issuer = ev.target.value; };
    $('#aOrder').oninput = (ev) => { ev.target.value = L.onlyDigits(ev.target.value); a.orderNo = ev.target.value; };
    $('#aDo').onclick = doAllow;
    ['excel', 'word', 'pdf', 'print'].forEach((k) => { $('#a' + k[0].toUpperCase() + k.slice(1)).onclick = () => allowExport(k); });
    renderAllow();
  }
  function renderAllow() {
    const a = S.alw;
    CAT_TABS.forEach(([k]) => { const el = $(`#aCat [data-cnt="${k}"]`); if (el) el.textContent = L.eligibleAllowances(members(), settings(), a.upto, k).length; });
    const list = allowList();
    $('#aCount').textContent = `— ${list.length}`;
    if (!list.length) { $('#aList').innerHTML = '<div class="empty">لا يوجد مستحقين للعلاوة لغاية هذا التاريخ</div>'; return; }
    if (!a._touched && !a.selected.size) list.forEach(({ m }) => a.selected.add(m.id));
    $('#aList').innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th><input type="checkbox" id="aAll"></th><th>ت</th><th>الرقم الإحصائي</th><th>الاسم</th><th>الصنف</th><th>الرتبة / الدرجة</th><th>العلاوات بالرتبة</th><th>العلاوة القادمة</th><th>تاريخ الاستحقاق</th></tr></thead><tbody>
      ${list.map(({ m, a: ai }, i) => `<tr class="${a.selected.has(m.id) ? 'sel' : ''}"><td><input type="checkbox" data-aid="${m.id}" ${a.selected.has(m.id) ? 'checked' : ''}></td><td>${i + 1}</td><td>${e(m.statNo)}</td>
        <td style="font-weight:800">${e(m.name)}</td><td><span class="chip pink">${e(L.CATEGORIES[ai.cat])}</span></td><td><span class="chip">${e(L.currentRank(m, settings()))}</span></td><td>${ai.count}</td>
        <td><span class="chip gold">${e(ai.nextLabel)}</span></td><td>${L.fmtDate(ai.due)}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-aid]').forEach((c) => (c.onchange = () => { a._touched = true; c.checked ? a.selected.add(c.dataset.aid) : a.selected.delete(c.dataset.aid); c.closest('tr').classList.toggle('sel', c.checked); }));
    $('#aAll').checked = list.every(({ m }) => a.selected.has(m.id));
    $('#aAll').onchange = (ev) => { a._touched = true; list.forEach(({ m }) => (ev.target.checked ? a.selected.add(m.id) : a.selected.delete(m.id))); renderAllow(); };
  }
  async function doAllow() {
    const a = S.alw;
    const list = allowList().filter(({ m }) => a.selected.has(m.id));
    if (!list.length) return toast('لم يتم تحديد أي منتسب', 'err');
    if (!a.orderNo) { toast('أدخل رقم الأمر', 'err'); $('#aOrder').focus(); return; }
    if (!(await confirmBox('منح العلاوة', `سيتم منح ${list.length} منتسب علاوتهم القادمة كلٌّ بتاريخ استحقاقه، بموجب الأمر رقم ${a.orderNo}.`, 'منح', 'green'))) return;
    for (const { m, a: ai } of list) (m.allowances = m.allowances || []).push({ num: String(ai.nextNum), issuer: a.issuer, orderNo: a.orderNo, date: ai.due, batch: true });
    if (await persist()) { toast(`تم منح العلاوة لـ ${list.length} منتسب`, 'ok'); a.selected.clear(); a._touched = false; a.orderNo = ''; viewAllowances(); }
  }
  async function allowExport(kind) {
    const list = allowList();
    if (!list.length) return toast('لا يوجد مستحقين للتصدير', 'err');
    await listExport(kind, `المستحقين للعلاوة لغاية ${L.fmtDate(S.alw.upto)}`, ['ت', 'الرقم الإحصائي', 'الاسم الرباعي واللقب', 'الصنف', 'الرتبة / الدرجة', 'العلاوات بالرتبة', 'العلاوة القادمة', 'تاريخ الاستحقاق'],
      list.map(({ m, a }, i) => [i + 1, m.statNo, m.name, L.CATEGORIES[a.cat], L.currentRank(m, settings()), a.count, a.nextLabel, L.fmtDate(a.due)]), 'العلاوات', [5, 12, 26, 11, 11, 9, 13, 13]);
  }

  async function promoExport(kind) {
    const p = S.promo;
    const list = promoList();
    if (!list.length) return toast('لا يوجد مستحقين للتصدير', 'err');
    const title = `قائمة المستحقين للترقية — وجبة ${p.cycle === 'jan' ? 'كانون' : 'تموز'} ${L.fmtDate(L.cycleDate(settings(), p.year, p.cycle))}`;
    const headers = ['ت', 'الرقم الإحصائي', 'الاسم الرباعي واللقب', 'الرتبة الحالية', 'الترقية إلى', 'تاريخ آخر رتبة', 'تاريخ الاستحقاق', 'ملاحظة'];
    const rows = list.map(({ m, info }, i) => [i + 1, m.statNo, m.name, info.current, info.next, L.fmtDate(info.from), L.fmtDate(info.due), [info.qadam ? `يُستخدم قدم ${L.fmtYMD(info.qadam)}` : '', info.qLeft ? `يطلب قدم ${L.fmtYMD(L.monthsYMD(info.qLeft))}` : '', info.delay ? `مؤخر ${info.delay} شهر` : ''].filter(Boolean).join(' / ')]);
    const base = nameSafe(`مستحقين ${p.cycle === 'jan' ? 'كانون' : 'تموز'} ${p.year}`);
    try {
      let r;
      if (kind === 'excel') r = await api.exportExcel([{ name: 'المستحقين', title, headers, rows, widths: [6, 16, 34, 14, 14, 15, 15, 18] }], base + '.xlsx');
      if (kind === 'word') r = await api.exportWordList(title, headers, rows, settings(), base + '.docx');
      const html = PrintT.listHtml(title, headers, rows, settings(), S.logo, [5, 13, 30, 11, 11, 10, 10, 10]);
      if (kind === 'print') r = await api.printHtml(html);
      if (kind === 'pdf') r = await api.exportPdf(html, base + '.pdf');
      if (r && kind !== 'print') toast('تم الحفظ: ' + r, 'ok');
    } catch (err) { toast('خطأ: ' + err.message, 'err'); }
  }

  /* ============ التقاعد ============ */
  const retState = { range: 'warn', group: 'all' };
  function retList() {
    const st = settings();
    const retired = retState.range === 'retired';
    return members().filter((m) => (retired ? m.status === 'متقاعد' : L.isActive(m))).map((m) => ({ m, r: L.retirementInfo(m, st) })).filter(({ m, r }) => {
      if (retState.group !== 'all' && L.categoryOf(m, st) !== retState.group) return false;
      if (retired) return true;
      if (!r) return retState.range === 'nobirth';
      if (retState.range === 'nobirth') return false;
      if (retState.range === 'past') return r.past;
      if (retState.range === 'warn') return r.level !== 'ok';
      if (retState.range === 'all') return true;
      return r.past || r.remMonths < +retState.range;
    }).sort((a, b) => (a.r && b.r ? a.r.date.localeCompare(b.r.date) : 0));
  }
  function viewRetirement() {
    const st = settings();
    $('#view').innerHTML = `
      <div class="view-title"><h2>متابعة <span>التقاعد</span></h2>
        <div class="flex muted">سن التقاعد: المراتب ${st.retireAgeNco} — الضباط ${st.retireAgeOfficer} — المدنيين ${st.retireAgeCivil} سنة (يتغير من الإعدادات)</div></div>
      <div class="card"><h3>الفرز</h3><div class="toolbar">
        <label class="f">الفترة<select id="rRange">
          ${[['warn', `قريبين التقاعد (خلال ${st.retireWarnMonths} شهر) + المتجاوزين`], ['past', 'تجاوزوا سن التقاعد'], ['6', 'خلال 6 أشهر'], ['12', 'خلال سنة'], ['24', 'خلال سنتين'], ['60', 'خلال 5 سنوات'], ['all', 'جميع المستمرين'], ['nobirth', 'بدون تاريخ ميلاد'], ['retired', 'المتقاعدين (حالتهم متقاعد)']]
            .map(([v, l]) => `<option value="${v}" ${retState.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f">الفئة<select id="rGroup"><option value="all">الكل</option>${Object.entries(L.CATEGORIES).map(([k, v]) => `<option value="${k}" ${retState.group === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <div style="align-self:flex-end" class="flex"><button class="btn gold" id="rExcel">Excel</button><button class="btn" id="rWord">Word</button><button class="btn" id="rPdf">PDF</button><button class="btn" id="rPrint">🖨 طباعة</button></div>
      </div><div class="flex mt"><span class="muted" style="font-size:13px">استمارات كاملة للمفروزين (كل المعلومات وعدد العلاوات بالرتبة الحالية):</span>
        <button class="btn pink" id="rfWord">استمارات Word</button><button class="btn pink" id="rfExcel">Excel كامل (صف لكل منتسب)</button><button class="btn pink" id="rfPdf">استمارات PDF</button>
      </div></div>
      <div class="card"><h3>القائمة <span class="count-big" id="rCount"></span></h3><div id="rList"></div></div>`;
    $('#rRange').onchange = (ev) => { retState.range = ev.target.value; renderRet(); };
    $('#rGroup').onchange = (ev) => { retState.group = ev.target.value; renderRet(); };
    [['rfWord', 'word'], ['rfExcel', 'excel'], ['rfPdf', 'pdf']].forEach(([id, k]) => { $('#' + id).onclick = () => exportMembers(k, retList().map((x) => x.m), retState.range === 'retired' ? 'استمارات المتقاعدين' : 'استمارات التقاعد'); });
    ['excel', 'word', 'pdf', 'print'].forEach((k) => { $('#r' + k[0].toUpperCase() + k.slice(1)).onclick = () => retExport(k); });
    renderRet();
  }
  function retRows(list) {
    return list.map(({ m, r }, i) => [i + 1, m.statNo, m.name, L.currentRank(m, settings()), L.fmtDate(m.birthDate), r ? L.fmtYMD(r.ageNow) : '',
      r && (r.ext.y || r.ext.m) ? L.fmtYMD(r.ext) : '', r ? L.fmtDate(r.date) : '', r ? (r.past ? `تجاوز بـ ${L.fmtYMD(r.rem)}` : `باقي ${L.fmtYMD(r.rem)}`) : 'لا يوجد تاريخ ميلاد',
      (m.extensions || []).map((x) => [x.issuer, x.orderNo && `أمر ${x.orderNo}`, L.fmtDate(x.date), x.reason].filter(Boolean).join(' / ')).join('\n')]);
  }
  const RET_HEAD = ['ت', 'الرقم الإحصائي', 'الاسم الرباعي واللقب', 'الرتبة', 'تاريخ الميلاد', 'العمر', 'التمديد', 'تاريخ الإحالة', 'المتبقي', 'تفاصيل التمديد'];
  function renderRet() {
    const list = retList();
    $('#rCount').textContent = `— ${list.length} منتسب`;
    if (!list.length) { $('#rList').innerHTML = '<div class="empty">لا يوجد منتسبين ضمن هذا الفرز</div>'; return; }
    $('#rList').innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th>ت</th><th>الرقم الإحصائي</th><th>الاسم</th><th>الرتبة</th><th>تاريخ الميلاد</th><th>العمر</th><th>التمديد</th><th>تاريخ الإحالة</th><th>المتبقي</th><th></th></tr></thead><tbody>
      ${list.map(({ m, r }, i) => `<tr data-edit="${m.id}" style="cursor:pointer"><td>${i + 1}</td><td>${e(m.statNo)}</td><td style="font-weight:800">${e(m.name)}</td><td><span class="chip">${e(L.currentRank(m, settings()))}</span></td>
        <td>${L.fmtDate(m.birthDate) || '—'}</td><td>${r ? L.fmtYMD(r.ageNow) : '—'}</td><td>${r && (r.ext.y || r.ext.m) ? `<span class="chip pink">+${L.fmtYMD(r.ext)}</span>` : '—'}</td>
        <td style="font-weight:800">${r ? L.fmtDate(r.date) : '—'}</td>
        <td>${r ? `<span class="chip ${{ past: 'red', soon: 'gold', ok: 'green' }[r.level]}">${r.past ? 'تجاوز بـ ' : 'باقي '}${L.fmtYMD(r.rem)}</span>` : '<span class="chip pink">أدخل تاريخ الميلاد</span>'}</td>
        <td>${r && r.past ? `<button class="btn sm danger" data-retire="${m.id}">إحالة للتقاعد</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
    bindCommon();
    $$('[data-retire]').forEach((b) => (b.onclick = async (ev) => {
      ev.stopPropagation();
      const m = members().find((x) => x.id === b.dataset.retire);
      if (!(await confirmBox('إحالة للتقاعد', `تغيير حالة «${m.name}» إلى متقاعد؟`, 'إحالة', 'danger'))) return;
      m.status = 'متقاعد'; m.retiredOn = L.todayISO();
      if (await persist()) { toast('تم تغيير الحالة إلى متقاعد', 'ok'); renderRet(); }
    }));
  }
  async function retExport(kind) {
    const list = retList();
    if (!list.length) return toast('لا يوجد منتسبين للتصدير', 'err');
    const title = `قائمة متابعة التقاعد — ${$('#rRange').selectedOptions[0].textContent}`;
    await listExport(kind, title, RET_HEAD, retRows(list), 'التقاعد', [5, 11, 22, 9, 10, 10, 8, 10, 13, 15]);
  }
  async function listExport(kind, title, headers, rows, base, widths) {
    try {
      let r;
      const name = nameSafe(`${base} ${L.fmtDate(L.todayISO()).replace(/\//g, '-')}`);
      if (kind === 'excel') r = await api.exportExcel([{ name: base, title, headers, rows, widths: widths.map((w) => Math.max(8, w * 2)) }], name + '.xlsx');
      if (kind === 'word') r = await api.exportWordList(title, headers, rows, settings(), name + '.docx');
      const html = PrintT.listHtml(title, headers, rows, settings(), S.logo, widths);
      if (kind === 'print') r = await api.printHtml(html);
      if (kind === 'pdf') r = await api.exportPdf(html, name + '.pdf');
      if (r && kind !== 'print') toast('تم الحفظ: ' + r, 'ok');
    } catch (err) { toast('خطأ: ' + err.message, 'err'); }
  }

  /* ============ الشعار المخصص ============ */
  $('#logoInput').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const S2 = 420, c = document.createElement('canvas'); c.width = S2; c.height = S2;
    const k = Math.min(S2 / img.width, S2 / img.height);
    c.getContext('2d').drawImage(img, (S2 - img.width * k) / 2, (S2 - img.height * k) / 2, img.width * k, img.height * k);
    const saved = await api.setLogo(c.toDataURL('image/png'));
    if (saved) { applyLogo(saved); if ($('#logoPrev')) $('#logoPrev').src = saved; toast('تم تغيير الشعار وحفظه ✔', 'ok'); }
  });

  /* ============ توحيد الموقف ============ */
  const U = { tab: 'summary', group: 'all', unit: '', preview: null };
  function viewUnify() {
    $('#view').innerHTML = `
      <div class="view-title"><h2>توحيد <span>الموقف</span></h2>
        <div class="seg" id="uTabs">
          <button data-t="summary" class="${U.tab === 'summary' ? 'on' : ''}">الموقف العام</button>
          <button data-t="missing" class="${U.tab === 'missing' ? 'on' : ''}">نقص المعلومات</button>
          <button data-t="merge" class="${U.tab === 'merge' ? 'on' : ''}">الدمج والاستيراد</button>
        </div></div><div id="uBody"></div>`;
    $$('#uTabs button').forEach((b) => (b.onclick = () => { U.tab = b.dataset.t; viewUnify(); }));
    ({ summary: uSummary, missing: uMissing, merge: uMerge })[U.tab]();
  }
  const groupFilter = (m) => U.group === 'all' || L.groupOf(settings().ranks[L.rankIndex(settings(), L.currentRank(m, settings()))]) === U.group;
  const groupSel = () => `<label class="f">الفئة<select id="uGroup"><option value="all">الكل</option><option value="nco" ${U.group === 'nco' ? 'selected' : ''}>المراتب</option><option value="officer" ${U.group === 'officer' ? 'selected' : ''}>الضباط</option></select></label>`;
  const expBtns = (p) => `<div style="align-self:flex-end" class="flex"><button class="btn gold" id="${p}Excel">Excel</button><button class="btn" id="${p}Word">Word</button><button class="btn" id="${p}Pdf">PDF</button><button class="btn" id="${p}Print">🖨 طباعة</button></div>`;
  const bindExp = (p, fn) => ['excel', 'word', 'pdf', 'print'].forEach((k) => { $(`#${p}${k[0].toUpperCase()}${k.slice(1)}`).onclick = () => fn(k); });

  function summaryData() {
    const st = settings();
    const act = members().filter(L.isActive).filter(groupFilter);
    const ranks = st.ranks.filter((r) => act.some((m) => L.currentRank(m, st) === r.name));
    const units = [...new Set(act.map((m) => m.unit || 'غير محدد'))].sort((a, b) => a.localeCompare(b, 'ar'));
    const rows = units.map((u) => {
      const ms = act.filter((m) => (m.unit || 'غير محدد') === u);
      return [u, ...ranks.map((r) => ms.filter((m) => L.currentRank(m, st) === r.name).length), ms.length];
    });
    const total = ['المجموع', ...ranks.map((_, i) => rows.reduce((t, r) => t + r[i + 1], 0)), act.length];
    const statusRows = [...new Set(members().map((m) => m.unit || 'غير محدد'))].sort((a, b) => a.localeCompare(b, 'ar')).map((u) => {
      const ms = members().filter(groupFilter).filter((m) => (m.unit || 'غير محدد') === u);
      return [u, ...L.STATUSES.map((s) => ms.filter((m) => (m.status || L.STATUSES[0]) === s).length), ms.length];
    });
    return { headers: ['المديرية / القسم', ...ranks.map((r) => r.name), 'المجموع'], rows, total, statusHeaders: ['المديرية / القسم', ...L.STATUSES, 'المجموع'], statusRows };
  }
  function uSummary() {
    const d = summaryData();
    const tbl = (h, rows, foot) => `<div class="tbl-wrap"><table class="t"><thead><tr>${h.map((x) => `<th>${e(x)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map((r) => `<tr>${r.map((v, i) => `<td style="${i === 0 ? 'font-weight:800;text-align:right' : ''}">${i > 0 && !v ? '<span class="muted">0</span>' : e(v)}</td>`).join('')}</tr>`).join('')}
      ${foot ? `<tr style="background:rgba(0,240,255,.08);font-weight:900">${foot.map((v) => `<td style="color:var(--cyan)">${e(v)}</td>`).join('')}</tr>` : ''}</tbody></table></div>`;
    $('#uBody').innerHTML = `<div class="card"><h3>الموقف العام للمستمرين بالخدمة (حسب المديرية والرتبة)</h3><div class="toolbar">${groupSel()}${expBtns('s')}</div>
      <div class="mt">${d.rows.length ? tbl(d.headers, d.rows, d.total) : '<div class="empty">لا يوجد بيانات</div>'}</div></div>
      <div class="card"><h3>الموقف حسب الحالة</h3>${tbl(d.statusHeaders, d.statusRows)}</div>`;
    $('#uGroup').onchange = (ev) => { U.group = ev.target.value; uSummary(); };
    bindExp('s', (k) => {
      const w = d.headers.map((_, i) => (i === 0 ? 22 : Math.max(5, Math.floor(78 / (d.headers.length - 1)))));
      listExport(k, 'الموقف العام للمنتسبين حسب المديرية والرتبة', d.headers, d.rows.concat([d.total]), 'الموقف العام', w);
    });
  }
  function missingData() {
    const st = settings();
    return members().filter(L.isActive).filter(groupFilter).filter((m) => !U.unit || (m.unit || '') === U.unit)
      .map((m) => ({ m, c: L.completeness(m, st) })).filter(({ c }) => c.pct < 100)
      .sort((a, b) => String(a.m.unit || '').localeCompare(String(b.m.unit || ''), 'ar') || a.c.pct - b.c.pct);
  }
  function uMissing() {
    const list = missingData();
    $('#uBody').innerHTML = `<div class="card"><h3>المنتسبين الناقصة معلوماتهم <span class="count-big">— ${list.length}</span></h3>
      <div class="muted" style="font-size:13px;margin:-6px 0 10px">الحقول المطلوبة تتحدد من الإعدادات. صدّر القائمة وأرسلها للمديرية حتى تكمل النواقص.</div>
      <div class="toolbar"><label class="f">المديرية / القسم<select id="uUnit"><option value="">الكل</option>${unitsList().map((u) => `<option ${u === U.unit ? 'selected' : ''}>${e(u)}</option>`).join('')}</select></label>${groupSel()}${expBtns('m')}</div>
      <div class="mt">${list.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>ت</th><th>المديرية / القسم</th><th>الرقم الإحصائي</th><th>الاسم</th><th>الرتبة</th><th>الاكتمال</th><th>المعلومات الناقصة</th></tr></thead><tbody>
        ${list.map(({ m, c }, i) => `<tr data-edit="${m.id}" style="cursor:pointer"><td>${i + 1}</td><td>${e(m.unit || '—')}</td><td>${e(m.statNo)}</td><td style="font-weight:800">${e(m.name)}</td><td><span class="chip">${e(L.currentRank(m, settings()))}</span></td><td>${compBar(c.pct)}</td>
          <td style="text-align:right">${c.missing.map((x) => `<span class="chip red" style="margin:2px">${e(x)}</span>`).join('')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">✔ كل المعلومات مكتملة</div>'}</div></div>`;
    $('#uUnit').onchange = (ev) => { U.unit = ev.target.value; uMissing(); };
    $('#uGroup').onchange = (ev) => { U.group = ev.target.value; uMissing(); };
    bindCommon();
    bindExp('m', (k) => listExport(k, `المعلومات الناقصة${U.unit ? ' — ' + U.unit : ''}`, ['ت', 'المديرية / القسم', 'الرقم الإحصائي', 'الاسم الرباعي واللقب', 'الرتبة', 'الاكتمال', 'المعلومات الناقصة'],
      list.map(({ m, c }, i) => [i + 1, m.unit, m.statNo, m.name, L.currentRank(m, settings()), c.pct + '%', c.missing.join('، ')]), 'المعلومات الناقصة', [5, 16, 11, 22, 9, 7, 30]));
  }

  /* ---- الدمج والاستيراد ---- */
  const IMPORT_COLS = [
    ['statNo', ['الرقم الإحصائي', 'الرقم الاحصائي']], ['name', ['الاسم الرباعي واللقب', 'الاسم', 'الاسم الكامل']], ['rank', ['الرتبة الحالية', 'الرتبة']],
    ['rankDate', ['تاريخ نيل الرتبة', 'تاريخ آخر رتبة', 'تاريخ الرتبة', 'تاريخ اخر رتبة']], ['idNo', ['رقم الهوية العسكرية', 'رقم الهوية']], ['unit', ['المديرية / القسم', 'المديرية', 'القسم', 'الجهة']],
    ['status', ['الحالة']], ['birthDate', ['تاريخ الميلاد', 'المواليد']], ['appointDate', ['تاريخ التعيين']], ['appointNo', ['رقم أمر التعيين', 'رقم امر التعيين']],
    ['startRank', ['الرتبة عند التعيين']], ['gov', ['المحافظة']], ['district', ['القضاء']], ['hay', ['الحي']], ['mahalla', ['محلة', 'المحلة']], ['zuqaq', ['زقاق', 'الزقاق']],
    ['type', ['دار / شقة', 'دار/شقة']], ['houseNo', ['رقم الدار / الشقة', 'رقم الدار']], ['building', ['العمارة']], ['notes', ['ملاحظات']],
  ];
  function templateSheet() {
    const h = IMPORT_COLS.map(([, n]) => n[0]);
    const ex = { statNo: '100500', name: 'علي حسين كاظم الربيعي', rank: 'عريف', rankDate: '14/07/2024', idNo: '199012345678', unit: settings().org2, status: 'مستمر بالخدمة', birthDate: '01/03/1985', appointDate: '20/07/2004', appointNo: '4512', startRank: 'شرطي', gov: 'بغداد', district: 'الكرخ', hay: 'المنصور', mahalla: '605', zuqaq: '12', type: 'دار', houseNo: '7', building: '', notes: 'صف مثال — احذفه' };
    return { name: 'المنتسبين', title: 'قالب استيراد المنتسبين — منظومة نسر (التواريخ بصيغة يوم/شهر/سنة)', headers: h, rows: [IMPORT_COLS.map(([k]) => ex[k])], widths: h.map(() => 18) };
  }
  function membersFromRows(rows) {
    const hi = rows.findIndex((r) => r && r.some((c) => String(c).trim() === 'الرقم الإحصائي' || String(c).trim() === 'الرقم الاحصائي'));
    if (hi < 0) throw new Error('ما لگيت عمود «الرقم الإحصائي» بالملف — استخدم قالب الإكسل');
    const head = rows[hi].map((c) => L.normName(c));
    const idx = {};
    IMPORT_COLS.forEach(([k, names]) => { const i = head.findIndex((h) => names.some((n) => L.normName(n) === h)); if (i >= 0) idx[k] = i; });
    const out = [];
    const bad = [];
    rows.slice(hi + 1).forEach((r, n) => {
      if (!r) return;
      const g = (k) => (idx[k] !== undefined ? String(r[idx[k]] ?? '').trim() : '');
      const statNo = L.onlyDigits(g('statNo'));
      if (!statNo && !g('name')) return;
      if (!statNo) { bad.push(`صف ${hi + n + 2}: بدون رقم إحصائي`); return; }
      const dt = (k) => { const v = g(k); if (!v) return ''; const iso = L.parseDate(v); if (!iso) bad.push(`صف ${hi + n + 2}: تاريخ غير صحيح «${v}»`); return iso || ''; };
      const rank = g('rank'), start = g('startRank') || settings().ranks[0].name;
      if (rank && L.rankIndex(settings(), rank) < 0) bad.push(`صف ${hi + n + 2}: رتبة غير معروفة «${rank}»`);
      const rankDate = dt('rankDate');
      const m = { id: uid(), statNo, name: g('name').replace(/[0-9٠-٩]/g, '').replace(/\s+/g, ' ').trim(), idNo: L.onlyDigits(g('idNo')), unit: g('unit'), status: L.STATUSES.includes(g('status')) ? g('status') : L.STATUSES[0],
        birthDate: dt('birthDate'), startRank: L.rankIndex(settings(), start) >= 0 ? start : settings().ranks[0].name,
        appointments: (g('appointDate') || g('appointNo')) ? [{ no: L.onlyDigits(g('appointNo')), date: dt('appointDate'), issuer: '' }] : [],
        promotions: rank && L.rankIndex(settings(), rank) >= 0 && (rank !== start || rankDate) && rank !== start ? [{ rank, no: '', date: rankDate }] : [],
        address: { gov: g('gov'), district: g('district'), hay: g('hay'), mahalla: g('mahalla'), zuqaq: g('zuqaq'), type: ['دار', 'شقة'].includes(g('type')) ? g('type') : '', houseNo: g('houseNo'), building: g('building') },
        directorates: [], penalties: [], qadam: [], extensions: [], transfers: [], notes: g('notes'), hasPhoto: false };
      if (m.promotions.length && !m.promotions[0].date) bad.push(`صف ${hi + n + 2}: الرتبة «${rank}» بدون تاريخ نيلها`);
      out.push(m);
    });
    return { members: out, bad };
  }
  /* يبني معاينة: جديد / تحديث / تعارض (نفس الرقم من مديرية ثانية) / متطابق، مع كشف تكرار الاسم */
  function buildPreview(sources) {
    const items = [];
    const byStat = new Map(members().map((m) => [m.statNo, m]));
    const byName = new Map();
    members().forEach((m) => { const k = L.normName(m.name); if (k) byName.set(k, (byName.get(k) || []).concat(m)); });
    const seenStat = new Map();
    for (const src of sources) {
      for (const raw of src.members) {
        const inc = { ...raw, unit: raw.unit || src.unit || '' };
        const ex = byStat.get(inc.statNo);
        const nameDup = (byName.get(L.normName(inc.name)) || []).filter((m) => m.statNo !== inc.statNo);
        const dupInFile = seenStat.get(inc.statNo);
        seenStat.set(inc.statNo, true);
        let kind = 'new';
        if (ex) {
          const strip = (m) => JSON.stringify({ ...m, id: 0, updatedAt: 0, createdAt: 0, photoFile: 0, hasPhoto: 0 });
          if (src.excel ? false : strip(ex) === strip(inc)) kind = 'same';
          else kind = ex.unit && inc.unit && ex.unit !== inc.unit ? 'conflict' : 'update';
        }
        const newer = !ex || !ex.updatedAt || (inc.updatedAt && inc.updatedAt >= ex.updatedAt) || src.excel;
        items.push({ src, inc, ex, kind, nameDup, dupInFile, apply: kind !== 'same' && !dupInFile && (kind === 'new' ? !nameDup.length : newer) });
      }
    }
    return items;
  }
  function uMerge() {
    const pv = U.preview;
    $('#uBody').innerHTML = `
      <div class="grid g2">
        <div class="card"><h3>المديرية العليا: دمج حزم المديريات</h3>
          <div class="muted" style="font-size:13px;margin-bottom:12px">اختر ملف أو أكثر (.nisr) مرسل من المديريات أو الأقسام. يطلعلك معاينة قبل أي تغيير.</div>
          <div class="flex"><button class="btn primary" id="mPkg">⊕ دمج حزمة / حزم مديريات</button></div></div>
        <div class="card"><h3>المديرية / القسم: إرسال للمديرية العليا</h3>
          <div class="muted" style="font-size:13px;margin-bottom:12px">يطلع ملف واحد بيه كل منتسبي «${e(settings().org2)}» مع صورهم، ترسله للمديرية العليا.</div>
          <div class="flex"><button class="btn gold" id="mSend">⇪ تصدير حزمة الموقف</button></div></div>
      </div>
      <div class="card"><h3>استيراد من Excel</h3>
        <div class="muted" style="font-size:13px;margin-bottom:12px">نزّل القالب، املأه (أو رتّب ملفك بنفس أسماء الأعمدة)، وبعدين استورده. الصفوف تمر بنفس معاينة الدمج.</div>
        <div class="flex"><button class="btn" id="mTpl">⇩ تنزيل قالب Excel</button><button class="btn green" id="mXls">⇧ استيراد ملف Excel</button></div></div>
      <div id="mPreview"></div>`;
    $('#mSend').onclick = async () => { const f = await api.backupExport(`موقف-${nameSafe(settings().org2)}-${L.todayISO()}.nisr`); if (f) toast('تم تصدير الحزمة: ' + f, 'ok'); };
    $('#mTpl').onclick = async () => { const f = await api.exportExcel([templateSheet()], 'قالب استيراد نسر.xlsx'); if (f) toast('تم حفظ القالب', 'ok'); };
    $('#mPkg').onclick = async () => {
      const srcs = await api.mergeRead();
      if (!srcs) return;
      srcs.filter((s) => s.error).forEach((s) => toast(`${s.file}: ${s.error}`, 'err'));
      const ok = srcs.filter((s) => !s.error);
      if (!ok.length) return;
      U.preview = { label: ok.map((s) => `${s.file} (${s.unit || 'بدون اسم'} — ${s.members.length})`).join('، '), items: buildPreview(ok) };
      renderPreview();
    };
    $('#mXls').onclick = async () => {
      const r = await api.excelRead();
      if (!r) return;
      try {
        const { members: ms, bad } = membersFromRows(r.rows);
        if (!ms.length) return toast('ما لگيت صفوف منتسبين بالملف', 'err');
        U.preview = { label: `${r.file} (${ms.length} صف)`, bad, items: buildPreview([{ file: r.file, unit: settings().org2, members: ms, excel: true }]) };
        renderPreview();
      } catch (err) { toast(err.message, 'err'); }
    };
    if (pv) renderPreview();
  }
  function renderPreview() {
    const pv = U.preview;
    const lab = { new: ['جديد', 'green'], update: ['تحديث', 'gold'], conflict: ['تعارض مديرية', 'red'], same: ['متطابق', ''] };
    const cnt = (k) => pv.items.filter((x) => x.kind === k).length;
    $('#mPreview').innerHTML = `<div class="card"><h3>معاينة الدمج <span class="muted" style="font-size:13px;font-weight:600">${e(pv.label)}</span></h3>
      <div class="flex" style="margin-bottom:12px"><span class="chip green">جديد ${cnt('new')}</span><span class="chip gold">تحديث ${cnt('update')}</span><span class="chip red">تعارض ${cnt('conflict')}</span><span class="chip">متطابق ${cnt('same')}</span>
        <span class="chip pink">تشابه أسماء ${pv.items.filter((x) => x.nameDup.length).length}</span></div>
      ${pv.bad && pv.bad.length ? `<div class="alert-banner" style="font-size:13px;display:block;max-height:120px;overflow:auto">⚠ ملاحظات على الملف:<br>${pv.bad.slice(0, 50).map(e).join('<br>')}</div>` : ''}
      <div class="tbl-wrap" style="max-height:480px"><table class="t"><thead><tr><th><input type="checkbox" id="pvAll"></th><th>النوع</th><th>الرقم الإحصائي</th><th>الاسم</th><th>الرتبة</th><th>من مديرية</th><th>الموجود حالياً</th><th>تنبيه</th></tr></thead><tbody>
      ${pv.items.map((x, i) => `<tr class="${x.apply ? 'sel' : ''}"><td>${x.kind === 'same' ? '' : `<input type="checkbox" data-pv="${i}" ${x.apply ? 'checked' : ''}>`}</td>
        <td><span class="chip ${lab[x.kind][1]}">${lab[x.kind][0]}</span></td><td>${e(x.inc.statNo)}</td><td style="font-weight:800">${e(x.inc.name)}</td><td>${e(L.currentRank(x.inc, settings()))}</td><td>${e(x.inc.unit || '—')}</td>
        <td style="font-size:12.5px">${x.ex ? `${e(x.ex.name)}<br><span class="muted">${e(x.ex.unit || '—')}${x.ex.updatedAt ? ' — عُدّل ' + L.fmtDate(x.ex.updatedAt.slice(0, 10)) : ''}</span>` : '—'}</td>
        <td style="font-size:12.5px">${[x.kind === 'conflict' ? `نفس الرقم موجود بـ «${e(x.ex.unit)}» — التحديد يعني نقله` : '', x.nameDup.length ? `اسم مشابه: ${x.nameDup.map((m) => `${e(m.name)} (${e(m.statNo)})`).join('، ')}` : '', x.dupInFile ? 'مكرر داخل الملف' : ''].filter(Boolean).join('<br>') || '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="promo-bar"><span class="muted">المحدد يُطبّق: الجديد يُضاف، التحديث يستبدل السجل، والتعارض يُنقل للمديرية الواردة ويُسجّل بسجل النقل. ${pv.items.some((x) => x.src.excel) ? 'استيراد الإكسل يحدّث الحقول المكتوبة فقط ولا يمسح الموجود.' : ''}</span>
        <button class="btn green" id="pvApply" style="margin-right:auto">✔ تطبيق الدمج</button><button class="btn danger" id="pvCancel">إلغاء</button></div></div>`;
    $$('[data-pv]').forEach((c) => (c.onchange = () => { pv.items[+c.dataset.pv].apply = c.checked; c.closest('tr').classList.toggle('sel', c.checked); }));
    $('#pvAll').onchange = (ev) => { pv.items.forEach((x) => { if (x.kind !== 'same') x.apply = ev.target.checked; }); renderPreview(); };
    $('#pvCancel').onclick = () => { U.preview = null; api.mergeDone(); uMerge(); };
    $('#pvApply').onclick = applyMerge;
  }
  function mergeExcelInto(ex, inc) {
    const out = structuredClone(ex);
    for (const k of ['name', 'idNo', 'unit', 'status', 'birthDate', 'notes']) if (inc[k]) out[k] = inc[k];
    for (const k of Object.keys(inc.address || {})) if (inc.address[k]) (out.address = out.address || {})[k] = inc.address[k];
    if (inc.appointments.length && !(out.appointments || []).length) out.appointments = inc.appointments;
    const p = inc.promotions[0];
    if (p && p.date && !(out.promotions || []).some((x) => x.rank === p.rank)) (out.promotions = out.promotions || []).push(p);
    return out;
  }
  async function applyMerge() {
    const pv = U.preview;
    const sel = pv.items.filter((x) => x.apply);
    if (!sel.length) return toast('ما محدد شي للدمج', 'err');
    if (!(await confirmBox('تطبيق الدمج', `سيتم تطبيق ${sel.length} سجل.\n(تُحفظ نسخة احتياطية يومية تلقائياً)`, 'تطبيق', 'green'))) return;
    let added = 0, updated = 0, moved = 0;
    for (const x of sel) {
      let rec;
      if (x.kind === 'new') { rec = { ...x.inc, id: members().some((m) => m.id === x.inc.id) ? uid() : x.inc.id }; added++; }
      else if (x.src.excel) { rec = mergeExcelInto(x.ex, x.inc); updated++; }
      else { rec = { ...x.inc, id: x.ex.id, transfers: [...(x.inc.transfers || [])] }; if (x.kind === 'conflict') moved++; else updated++; }
      if (x.kind === 'conflict' || (x.ex && x.ex.unit && rec.unit && x.ex.unit !== rec.unit)) {
        rec.transfers = rec.transfers || [];
        if (!rec.transfers.some((t) => t.from === x.ex.unit && t.to === rec.unit)) rec.transfers.push({ from: x.ex.unit, to: rec.unit, orderNo: '', date: L.todayISO(), note: 'توحيد الموقف' });
      }
      if (!x.src.excel && x.inc.hasPhoto) {
        const dst = photoFileName(rec);
        if (x.ex && x.ex.hasPhoto) await api.deletePhoto(photoKey(x.ex));
        if (await api.mergePhoto(x.src.token, x.inc.photoFile || x.inc.id, dst)) { rec.photoFile = dst; rec.hasPhoto = true; } else rec.hasPhoto = false;
        delete S.photoCache[rec.id];
      } else if (!x.src.excel && x.ex) { rec.hasPhoto = x.ex.hasPhoto; rec.photoFile = x.ex.photoFile; }
      rec.updatedAt = rec.updatedAt || new Date().toISOString();
      const i = members().findIndex((m) => m.id === rec.id);
      if (i >= 0) members()[i] = rec; else members().push(rec);
    }
    if (await persist()) {
      await api.mergeDone();
      U.preview = null;
      toast(`تم الدمج: ${added} جديد، ${updated} تحديث، ${moved} نقل`, 'ok');
      U.tab = 'summary'; viewUnify();
    }
  }

  /* ============ التصدير ============ */
  const expState = { rank: '', status: '' };
  function viewExports() {
    $('#view').innerHTML = `
      <div class="view-title"><h2>التصدير <span>والطباعة</span></h2>
        <div class="toolbar"><select id="eRank">${rankOptions(expState.rank, 'كل الرتب')}</select>
          <select id="eStatus"><option value="">كل الحالات</option>${L.STATUSES.map((s) => `<option ${s === expState.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <span class="chip gold" id="eCount"></span></div></div>
      <div class="export-grid">
        <div class="export-tile" data-x="excel"><span class="ic">📊</span><b>Excel</b><span>كل المعلومات — صف لكل منتسب</span></div>
        <div class="export-tile" data-x="word"><span class="ic">📄</span><b>Word</b><span>استمارة لكل منتسب بصفحة مستقلة</span></div>
        <div class="export-tile" data-x="pdf"><span class="ic">📕</span><b>PDF</b><span>كل الاستمارات بملف واحد</span></div>
        <div class="export-tile" data-x="print"><span class="ic">🖨</span><b>طباعة</b><span>طباعة استمارات المنتسبين</span></div>
      </div>
      <div class="card mt"><h3>طباعة أو تصدير منتسب واحد</h3>
        <div class="muted">من صفحة «المنتسبين» استخدم الأزرار بجانب كل منتسب، أو من داخل استمارته.</div></div>`;
    const list = () => members().filter((m) => (!expState.rank || L.currentRank(m, settings()) === expState.rank) && (!expState.status || (m.status || L.STATUSES[0]) === expState.status));
    const upd = () => { $('#eCount').textContent = `${list().length} منتسب`; };
    $('#eRank').onchange = (ev) => { expState.rank = ev.target.value; upd(); };
    $('#eStatus').onchange = (ev) => { expState.status = ev.target.value; upd(); };
    upd();
    $$('[data-x]').forEach((t) => (t.onclick = () => {
      const l = list().slice().sort((a, b) => L.rankIndex(settings(), L.currentRank(b, settings())) - L.rankIndex(settings(), L.currentRank(a, settings())));
      exportMembers(t.dataset.x, l, expState.rank ? `منتسبين ${expState.rank}` : 'جميع المنتسبين');
    }));
  }

  /* ============ الإعدادات ============ */
  function viewSettings() {
    const st = settings();
    const ranks = st.ranks.map((r) => ({ ...r }));
    $('#view').innerHTML = `
      <div class="view-title"><h2>الإعدادات <span>والتحكم</span></h2></div>
      <div class="grid g2">
        <div class="card"><h3>تغيير كلمة السر</h3>
          <div class="grid"><label class="f">كلمة السر الحالية<input type="password" id="pwOld"></label>
          <label class="f">كلمة السر الجديدة<input type="password" id="pwNew"></label>
          <label class="f">تأكيد كلمة السر الجديدة<input type="password" id="pwNew2"></label>
          <button class="btn pink" id="pwSave">تغيير كلمة السر</button></div></div>
        <div class="card"><h3>الجهة والوجبات</h3>
          <div class="grid"><label class="f">التشكيل الأعلى<input id="sOrg1" value="${e(st.org1)}"></label>
          <label class="f">القسم<input id="sOrg2" value="${e(st.org2)}"></label>
          <div class="grid g2"><label class="f">يوم وجبة كانون<input class="num" id="sJan" value="${st.cycles.janDay}"></label>
          <label class="f">يوم وجبة تموز<input class="num" id="sJul" value="${st.cycles.julDay}"></label></div>
          <div class="grid g2"><label class="f">الفرز: «فما فوق» يبدأ من رتبة<select id="sSplit">${rankOptions(st.groupSplitRank, '', st.ranks.filter((r) => L.groupOf(r) === 'nco'))}</select></label>
          <label class="f">القفل التلقائي (دقائق، 0 = بدون)<input class="num" id="sLock" value="${st.autoLockMinutes}"></label></div>
          <div class="grid g3"><label class="f">سن التقاعد — المراتب<input class="num" id="sRetN" value="${st.retireAgeNco}"></label>
          <label class="f">سن التقاعد — الضباط<input class="num" id="sRetO" value="${st.retireAgeOfficer}"></label>
          <label class="f">سن التقاعد — الموظفين المدنيين<input class="num" id="sRetC" value="${st.retireAgeCivil}"></label></div>
          <div class="grid g4"><label class="f">التنبيه قبل التقاعد (شهر)<input class="num" id="sRetW" value="${st.retireWarnMonths}"></label>
          <label class="f">مدة العلاوة — المنتسبين (سنة)<input class="num" id="sAlN" value="${st.allowanceYears.nco}"></label>
          <label class="f">مدة العلاوة — الضباط (سنة)<input class="num" id="sAlO" value="${st.allowanceYears.officer}"></label>
          <label class="f">مدة العلاوة — المدنيين (سنة)<input class="num" id="sAlC" value="${st.allowanceYears.civil}"></label></div></div></div>
      </div>
      <div class="card"><h3>تسلسل الرتب ومدد الترقية <span class="act"><button class="btn sm pink" id="rAdd">＋ إضافة رتبة</button></span></h3>
        <div class="muted" style="font-size:13px;margin:-6px 0 12px">المدة = عدد السنين المطلوبة بالرتبة السابقة للوصول إلى هذه الرتبة. الترقية تكون ضمن نفس الفئة فقط (المراتب أو الضباط)</div>
        <div id="rankRows"></div></div>
      <div class="grid g2">
        <div class="card"><h3>الشعار</h3>
          <div class="flex"><img id="logoPrev" src="${S.logo}" style="width:120px;height:120px;object-fit:contain;filter:drop-shadow(0 0 10px rgba(243,201,105,.4))">
          <div class="grid" style="flex:1"><div class="muted" style="font-size:13px">الشعار يطلع بشاشة الدخول والواجهة والطباعة والوورد، وينحفظ ثابت مع البيانات والنسخ الاحتياطية. يُفضّل صورة PNG بدون خلفية.</div>
          <div class="flex"><button class="btn pink" id="logoPick">تغيير الشعار</button><button class="btn" id="logoReset">الشعار الافتراضي</button></div></div></div></div>
        <div class="card"><h3>الحقول المطلوبة (نسبة الاكتمال)</h3>
          <div class="grid g2">${L.FIELD_CHECKS.map((f) => `<label class="flex" style="font-weight:700;font-size:14px;cursor:pointer"><input type="checkbox" class="reqf" value="${f.key}" ${(st.requiredFields || []).includes(f.key) ? 'checked' : ''}> ${f.label}</label>`).join('')}</div></div>
      </div>
      <div class="card"><h3>البيانات والنسخ الاحتياطي</h3>
        <div class="muted" style="margin-bottom:8px">مكان حفظ البيانات (احتفظ بهذا المجلد مع البرنامج على الفلاشة):</div>
        <div class="path" id="dataPath">…</div>
        <div class="muted mt" style="margin-bottom:8px">ملف النسخة التلقائية بجانب البرنامج (يتحدث بعد كل حفظ، ويُسترجع منه تلقائياً إذا تلفت البيانات أو شغّلت نسخة جديدة من البرنامج بنفس المجلد):</div>
        <div class="path" id="mirrorPath">…</div>
        <div class="flex mt"><button class="btn" id="openData">📂 فتح المجلد</button><button class="btn gold" id="bkExp">💾 أخذ نسخة احتياطية</button><button class="btn green" id="mirNow">⟳ تحديث الملف التلقائي الآن</button><button class="btn danger" id="bkImp">♻ استرجاع نسخة</button></div>
        <div class="muted mt" style="font-size:12.5px">يتم أيضاً حفظ نسخة تلقائية يومية داخل مجلد backups (آخر 14 يوم).</div></div>
      <div class="form-actions"><button class="btn pink" id="sSave">✔ حفظ الإعدادات</button></div>`;
    api.dataInfo().then((p) => { $('#dataPath').textContent = p.dir; $('#mirrorPath').textContent = p.mirror; });
    const isFirst = (i) => i === 0 || L.groupOf(ranks[i - 1]) !== L.groupOf(ranks[i]);
    const drawRanks = () => {
      $('#rankRows').innerHTML = ranks.map((r, i) => `<div class="rank-row"><div class="idx" style="font-size:13px">${i + 1}</div>
        <input data-rn="${i}" value="${e(r.name)}" placeholder="اسم الرتبة">
        <select data-rg="${i}">${Object.entries(L.GROUPS).map(([g, lab]) => `<option value="${g}" ${L.groupOf(r) === g ? 'selected' : ''}>${lab}</option>`).join('')}</select>
        <input class="num" data-ry="${i}" value="${isFirst(i) ? '' : r.years}" ${isFirst(i) ? 'disabled placeholder="أول رتبة بالفئة"' : 'placeholder="سنين"'}>
        <div class="flex"><button class="btn sm icon" data-up="${i}" ${i === 0 ? 'disabled' : ''}>▲</button><button class="btn sm icon" data-dn="${i}" ${i === ranks.length - 1 ? 'disabled' : ''}>▼</button><button class="btn sm icon danger" data-rd="${i}">✕</button></div></div>`).join('');
      $$('[data-rn]').forEach((x) => (x.oninput = () => { ranks[+x.dataset.rn].name = x.value.trim(); }));
      $$('[data-rg]').forEach((x) => (x.onchange = () => { ranks[+x.dataset.rg].group = x.value; drawRanks(); }));
      $$('[data-ry]').forEach((x) => (x.oninput = () => { x.value = L.onlyDigits(x.value); ranks[+x.dataset.ry].years = +x.value || 0; }));
      $$('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [ranks[i - 1], ranks[i]] = [ranks[i], ranks[i - 1]]; drawRanks(); }));
      $$('[data-dn]').forEach((b) => (b.onclick = () => { const i = +b.dataset.dn; [ranks[i + 1], ranks[i]] = [ranks[i], ranks[i + 1]]; drawRanks(); }));
      $$('[data-rd]').forEach((b) => (b.onclick = () => { if (ranks.length > 2) { ranks.splice(+b.dataset.rd, 1); drawRanks(); } }));
    };
    drawRanks();
    $('#rAdd').onclick = () => { const lg = L.groupOf(ranks[ranks.length - 1]); ranks.push({ name: '', years: lg === 'officer' ? 4 : 3, group: lg }); drawRanks(); $$('[data-rn]').pop().focus(); };
    $$('#view input.num').forEach((x) => x.addEventListener('input', () => { x.value = L.onlyDigits(x.value); }));
    $('#pwSave').onclick = async () => {
      const n1 = L.toWesternDigits($('#pwNew').value), n2 = L.toWesternDigits($('#pwNew2').value);
      if (n1 !== n2) return toast('كلمتا السر الجديدتان غير متطابقتين', 'err');
      const r = await api.changePassword(L.toWesternDigits($('#pwOld').value), n1);
      if (!r.ok) return toast(r.msg, 'err');
      toast('تم تغيير كلمة السر ✔', 'ok'); $$('#pwOld,#pwNew,#pwNew2').forEach((x) => { x.value = ''; });
    };
    $('#openData').onclick = () => api.openDataFolder();
    $('#logoPick').onclick = () => $('#logoInput').click();
    $('#logoReset').onclick = async () => { applyLogo(await api.resetLogo()); $('#logoPrev').src = S.logo; toast('تم إرجاع الشعار الافتراضي', 'ok'); };
    $('#mirNow').onclick = async () => { if (await api.mirrorNow()) toast('تم تحديث ملف النسخة التلقائية ✔', 'ok'); };
    $('#bkExp').onclick = async () => { const f = await api.backupExport(); if (f) toast('تم حفظ النسخة الاحتياطية: ' + f, 'ok'); };
    $('#bkImp').onclick = async () => {
      if (!(await confirmBox('استرجاع نسخة احتياطية', 'سيتم استبدال كل البيانات الحالية بالنسخة المختارة.\n(تُحفظ نسخة من البيانات الحالية تلقائياً قبل الاسترجاع)', 'متابعة', 'danger'))) return;
      try {
        const d = await api.backupImport();
        if (!d) return;
        d.settings = L.normalizeSettings(d.settings);
        S.data = d; S.photoCache = {}; applyOrg();
        toast(`تم الاسترجاع — ${d.members.length} منتسب`, 'ok'); go('dashboard');
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#sSave').onclick = async () => {
      const names = ranks.map((r) => r.name);
      if (names.some((n) => !n)) return toast('اسم الرتبة لا يمكن أن يكون فارغاً', 'err');
      if (new Set(names).size !== names.length) return toast('يوجد اسم رتبة مكرر', 'err');
      const jan = +$('#sJan').value, jul = +$('#sJul').value;
      if (!(jan >= 1 && jan <= 31 && jul >= 1 && jul <= 31)) return toast('يوم الوجبة يجب أن يكون بين 1 و 31', 'err');
      Object.assign(st, {
        ranks: ranks.map((r, i) => ({ name: r.name, group: L.groupOf(r), years: isFirst(i) ? 0 : (+r.years || 0) })),
        cycles: { janDay: jan, julDay: jul }, org1: $('#sOrg1').value.trim() || L.DEFAULT_SETTINGS.org1,
        org2: $('#sOrg2').value.trim() || L.DEFAULT_SETTINGS.org2, groupSplitRank: $('#sSplit').value, autoLockMinutes: +$('#sLock').value || 0,
        retireAgeNco: +$('#sRetN').value || 60, retireAgeOfficer: +$('#sRetO').value || 60, retireAgeCivil: +$('#sRetC').value || 60, retireWarnMonths: +$('#sRetW').value || 0,
        allowanceYears: { nco: +$('#sAlN').value || 1, officer: +$('#sAlO').value || 1, civil: +$('#sAlC').value || 1 },
        requiredFields: $$('.reqf').filter((x) => x.checked).map((x) => x.value),
      });
      if (await persist()) { applyOrg(); resetLockTimer(); S.promo = null; toast('تم حفظ الإعدادات ✔', 'ok'); viewSettings(); }
    };
  }

  window.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey && ev.key.toLowerCase() === 's' && S.view === 'form') { ev.preventDefault(); saveDraft(false); }
  });
})();
