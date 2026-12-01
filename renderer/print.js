/* قوالب الطباعة و PDF */
(function (root) {
  const L = root.Logic;
  const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const CSS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; color: #111; direction: rtl; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; padding: 12mm 13mm 10mm; page-break-after: always; position: relative; }
  table { page-break-inside: auto; } tr { page-break-inside: avoid; }
  .page:last-child { page-break-after: auto; }
  .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px double #1F3864; padding-bottom: 6px; }
  .hdr .o1 { font-size: 18px; font-weight: 800; color: #1F3864; }
  .hdr .o2 { font-size: 14px; font-weight: 700; color: #1F3864; }
  .hdr img { width: 70px; }
  .hdr .dt { font-size: 11px; color: #555; margin-top: 4px; }
  h1 { text-align: center; color: #1F3864; font-size: 22px; margin: 10px 0 10px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 7px; font-size: 12.5px; table-layout: fixed; }
  th, td { border: 1px solid #8c8c8c; padding: 4px 6px; text-align: center; vertical-align: middle; word-wrap: break-word; }
  .sec th.s { background: #1F3864; color: #fff; font-size: 13.5px; padding: 5px; }
  .lab, thead th:not(.s) { background: #D9E1F2; font-weight: 800; }
  .photo { width: 32mm; padding: 2px; }
  .photo img { width: 30mm; height: 38mm; object-fit: contain; display: block; margin: auto; }
  .photo .ph { width: 30mm; height: 38mm; display: grid; place-items: center; color: #aaa; margin: auto; border: 1px dashed #bbb; }
  .foot { margin-top: 8mm; display: flex; justify-content: space-between; font-size: 10px; color: #777; border-top: 1px solid #ccc; padding-top: 3px; }
  .sig { display: flex; justify-content: space-between; margin-top: 18px; font-size: 13px; font-weight: 700; padding: 0 10mm; }
  .list .page { padding: 10mm; }
  .list table { font-size: 11.5px; }
  .list thead { display: table-header-group; }
  .list tr { page-break-inside: avoid; }
  `;

  function header(settings, logo, title) {
    return `<div class="hdr"><div><div class="o1">${e(settings.org1)}</div><div class="o2">${e(settings.org2)}</div>
      <div class="dt">التاريخ: ${L.fmtDate(L.todayISO())}</div></div>${logo ? `<img src="${logo}">` : ''}</div>
      ${title ? `<h1>${e(title)}</h1>` : ''}`;
  }
  function sec(title, cols, headers, rows, widths) {
    const colg = widths ? `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '';
    return `<table class="sec">${colg}<thead><tr><th class="s" colspan="${cols}">${e(title)}</th></tr>
      ${headers ? `<tr>${headers.map((h) => `<th>${e(h)}</th>`).join('')}</tr>` : ''}</thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  const pad = (rows, n) => (rows.length ? rows : [Array(n).fill(' ')]);

  function memberPage(m, settings, logo) {
    const info = L.nextPromotion(m, settings);
    const a = m.address || {};
    const photo = m.photoData ? `<img src="${m.photoData}">` : '<div class="ph">الصورة</div>';
    const sv = L.serviceInfo(m);
    const prow = [
      ['الرقم الإحصائي', m.statNo], ['الاسم الرباعي واللقب', m.name], ['الصنف / المنصب', [L.CATEGORIES[L.categoryOf(m, settings)], m.position].filter(Boolean).join(' — ')], ['الرتبة / الدرجة الحالية', info.current],
      ['العلاوات بالرتبة الحالية', (() => { const a = L.allowanceInfo(m, settings); return a ? `${a.count}${a.nextLabel ? ` — القادمة ${a.nextLabel} في ${L.fmtDate(a.due)}` : ''}` : '—'; })()],
      ['رقم الهوية العسكرية', m.idNo], ['المديرية / القسم', m.unit], ['الحالة', m.status || L.ACTIVE],
      ['الترقية القادمة', info.next ? `${info.next} — ${L.fmtDate(info.due) || '—'}` : 'آخر رتبة'],
      ['المواليد / الإحالة للتقاعد', (() => { const r = L.retirementInfo(m, settings); return r ? `${L.fmtDate(m.birthDate)} — الإحالة ${L.fmtDate(r.date)}${r.ext.y || r.ext.m ? ` (تمديد ${L.fmtYMD(r.ext)})` : ''}` : ''; })()],
      ['الخدمة الفعلية', sv.actual ? `${L.fmtYMD(sv.actual)}${(sv.qadam.y || sv.qadam.m || sv.qadam.d) ? ` (منها قدم ${L.fmtYMD(sv.qadam)})` : ''}` : ''],
    ];
    let h = `<div class="page">${header(settings, logo, 'استمارة معلومات المنتسب')}
      <table class="sec"><colgroup><col style="width:26%"><col><col style="width:34mm"></colgroup>
      <thead><tr><th class="s" colspan="3">المعلومات الشخصية</th></tr></thead><tbody>
      ${prow.map(([k, v], i) => `<tr><td class="lab">${e(k)}</td><td>${e(v)}</td>${i === 0 ? `<td class="photo" rowspan="${prow.length}">${photo}</td>` : ''}</tr>`).join('')}
      </tbody></table>`;
    h += sec('أوامر التعيين', 4, ['ت', 'رقم الأمر', 'تاريخ الأمر', 'جهة الإصدار'],
      pad((m.appointments || []).map((x, i) => [i + 1, x.no, L.fmtDate(x.date), x.issuer]), 4), [7, 25, 23, 45]);
    h += sec('الترقيات', 5, ['ت', 'الرتبة / الدرجة', 'جهة الإصدار', 'رقم الأمر', 'التاريخ'],
      pad(L.sortedPromotions(m).map((x, i) => [i + 1, x.rank, x.issuer, x.no, L.fmtDate(x.date)]), 5), [7, 25, 28, 20, 20]);
    if ((m.allowances || []).length) h += sec('العلاوات', 5, ['ت', 'العلاوة', 'الجهة', 'الرقم', 'التاريخ'],
      L.sortedAllowances(m).map((x, i) => [i + 1, 'العلاوة ' + L.ORDINALS[(+x.num || 1) - 1], x.issuer, x.orderNo, L.fmtDate(x.date)]), [7, 25, 28, 20, 20]);
    h += `<table class="sec"><thead><tr><th class="s" colspan="4">عنوان السكن</th></tr></thead><tbody>
      <tr>${['المحافظة', 'القضاء', 'الحي', 'محلة'].map((x) => `<td class="lab">${x}</td>`).join('')}</tr>
      <tr>${[a.gov, a.district, a.hay, a.mahalla].map((x) => `<td>${e(x) || '&nbsp;'}</td>`).join('')}</tr>
      <tr>${['زقاق', 'دار / شقة', 'الرقم', 'العمارة'].map((x) => `<td class="lab">${x}</td>`).join('')}</tr>
      <tr>${[a.zuqaq, a.type, a.houseNo, a.building].map((x) => `<td>${e(x) || '&nbsp;'}</td>`).join('')}</tr></tbody></table>`;
    h += sec('المديريات التي خدم بها', 5, ['ت', 'اسم المديرية', 'رقم الكتاب', 'التاريخ', 'تاريخ الانفكاك'],
      pad((m.directorates || []).map((x, i) => [i + 1, x.name, x.bookNo, L.fmtDate(x.date), L.fmtDate(x.releaseDate)]), 5), [7, 37, 18, 19, 19]);
    if ((m.penalties || []).length) {
      h += sec('العقوبات المؤخرة للترقية', 4, ['ت', 'العقوبة', 'التأخير (شهر)', 'التاريخ'],
        m.penalties.map((x, i) => [i + 1, x.desc, x.months, L.fmtDate(x.date)]), [7, 53, 20, 20]);
    }
    if ((m.transfers || []).length) {
      h += sec('سجل النقل', 6, ['ت', 'من', 'إلى', 'رقم الأمر', 'التاريخ', 'ملاحظة'], m.transfers.map((x, i) => [i + 1, x.from, x.to, x.orderNo, L.fmtDate(x.date), x.note]), [6, 24, 24, 12, 14, 20]);
    }
    if (L.minorDays(m)) {
      const mi = m.minor || {};
      h += sec('المدة الأصغرية', 4, ['المدة', 'جهة إصدار الكتاب', 'رقم الكتاب', 'التاريخ'], [[`${L.minorDays(m)} يوم`, mi.issuer, mi.bookNo, L.fmtDate(mi.date)]], [20, 40, 20, 20]);
    }
    if ((m.extensions || []).length) {
      h += sec('تمديد الخدمة', 6, ['ت', 'المدة', 'الجهة', 'رقم الأمر', 'التاريخ', 'السبب'],
        m.extensions.map((x, i) => [i + 1, L.fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: 0 }), x.issuer, x.orderNo, L.fmtDate(x.date), x.reason]), [6, 14, 26, 14, 14, 26]);
    }
    if ((m.qadam || []).length) {
      h += sec('القدم الممنوح', 5, ['ت', 'السبب', 'المدة', 'رقم الأمر', 'التاريخ'],
        m.qadam.map((x, i) => [i + 1, x.reason, L.fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: +x.days || 0 }), x.orderNo, L.fmtDate(x.date)])
          .concat([['', 'يطلب قدم (المتبقي بعد الترقية القادمة)', info.qLeft ? L.fmtYMD(L.monthsYMD(info.qLeft)) : 'لا يوجد', '', '']]), [7, 38, 21, 16, 18]);
    }
    const xi = L.extraInfo(m, settings).filter(([, v]) => v);
    if (xi.length) h += sec('معلومات إضافية', 2, null, xi, [32, 68]);
    for (const x of L.extraSections(m)) h += sec(x.title, x.headers.length, x.headers, x.rows);
    if (m.notes) h += sec('ملاحظات', 1, null, [[m.notes]]);
    h += `<div class="sig"><span>المنظم</span><span>المدقق</span><span>مدير القسم</span></div>
      <div class="foot"><span>منظومة نِسر — تطوير مهند سات لنك</span><span>${e(m.statNo || '')}</span></div></div>`;
    return h;
  }

  function membersHtml(members, settings, logo) {
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
      ${members.map((m) => memberPage(m, settings, logo)).join('')}</body></html>`;
  }
  function listHtml(title, headers, rows, settings, logo, widths) {
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${CSS}
      .list .page{min-height:auto}</style></head><body class="list"><div class="page">${header(settings, logo, title)}
      <table>${widths ? `<colgroup>${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : ''}
      <thead><tr>${headers.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="sig"><span>المنظم</span><span>المدقق</span><span>مدير القسم</span></div></div></body></html>`;
  }
  root.PrintT = { membersHtml, listHtml };
})(window);
