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
  .photo img { width: 30mm; height: 38mm; object-fit: fill; display: block; margin: auto; }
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
    const photo = m.photoData ? `<img src="${m.photoData}">` : '<div class="ph">الصورة</div>';
    const blocks = L.exportBlocks(m, settings);
    const pRows = blocks[0].rows;
    let h = `<div class="page">${header(settings, logo, 'استمارة معلومات المنتسب')}
      <table class="sec"><colgroup><col style="width:26%"><col><col style="width:34mm"></colgroup>
      <thead><tr><th class="s" colspan="3">المعلومات الشخصية</th></tr></thead><tbody>
      ${pRows.map(([k, v], i) => `<tr><td class="lab">${e(k)}</td><td>${e(v)}</td>${i === 0 ? `<td class="photo" rowspan="${pRows.length}">${photo}</td>` : ''}</tr>`).join('')}
      </tbody></table>`;
    for (const b of blocks.slice(1)) {
      if (b.type === 'kv') { const r = b.rows.filter(([, v]) => v); if (r.length) h += sec(b.title, 2, null, r, [32, 68]); }
      else h += sec(b.title, b.headers.length, b.headers, b.rows.length ? b.rows : [Array(b.headers.length).fill('\u00a0')]);
    }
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
