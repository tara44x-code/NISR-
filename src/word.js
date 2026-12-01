/* تصدير استمارات المنتسبين إلى Word */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType,
  ShadingType, ImageRun, VerticalAlign, BorderStyle, PageBreak, PageOrientation,
} = require('docx');
const L = require('../renderer/logic.js');

const FONT = 'Arial';
const NAVY = '1F3864';
const LAB = 'D9E1F2';
const FULL = 10200;
const border = { style: BorderStyle.SINGLE, size: 4, color: '8C8C8C' };
const borders = { top: border, bottom: border, left: border, right: border };
const noBorders = { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } };

function run(text, o = {}) {
  return new TextRun({ text: String(text ?? ''), rightToLeft: true, font: { ascii: FONT, hAnsi: FONT, cs: FONT }, size: o.size || 21, sizeComplexScript: o.size || 21, bold: o.bold, boldComplexScript: o.bold, color: o.color });
}
function para(text, o = {}) {
  return new Paragraph({ bidirectional: true, alignment: o.align || AlignmentType.CENTER, spacing: { before: o.before || 0, after: o.after || 0 }, children: Array.isArray(text) ? text : [run(text, o)] });
}
function cell(content, width, o = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: o.span,
    rowSpan: o.rowSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: o.noBorder ? noBorders : borders,
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: Array.isArray(content) ? content : [para(content, o)],
  });
}
function table(widths, rows, o = {}) {
  return new Table({ visuallyRightToLeft: true, width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths, rows, borders: o.noBorder ? noBorders : undefined });
}
function section(title, widths, headers, rows) {
  const total = widths.reduce((a, b) => a + b, 0);
  const out = [new TableRow({ children: [cell(title, total, { span: widths.length, fill: NAVY, bold: true, color: 'FFFFFF', size: 23 })] })];
  if (headers) out.push(new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], { fill: LAB, bold: true })) }));
  for (const r of rows) out.push(new TableRow({ children: r.map((v, i) => cell(v, widths[i])) }));
  return [table(widths, out), para('', { after: 100 })];
}
function imageSize(buf, type) {
  if (type === 'png') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const mk = buf[i + 1];
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return { w: 4, h: 5 };
}
function dataUrlToImage(dataUrl) {
  if (!dataUrl) return null;
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const type = m[1] === 'png' ? 'png' : 'jpg';
  const data = Buffer.from(m[2], 'base64');
  let size;
  try { size = imageSize(data, type); } catch { size = { w: 4, h: 5 }; }
  // احتواء داخل 104×130 بدون تشويه
  const s = Math.min(104 / size.w, 130 / size.h);
  return { type, data, w: Math.round(size.w * s), h: Math.round(size.h * s) };
}
const orDash = (rows, n) => (rows.length ? rows : [Array(n).fill('')]);

function retTxt(m, settings) {
  const r = L.retirementInfo(m, settings);
  return r ? `${L.fmtDate(m.birthDate)} — الإحالة ${L.fmtDate(r.date)}${r.ext.y || r.ext.m ? ` (تمديد ${L.fmtYMD(r.ext)})` : ''}` : '';
}
function memberBlocks(m, settings, logo) {
  const info = L.nextPromotion(m, settings);
  const a = m.address || {};
  const blocks = [];

  // الترويسة
  const logoRun = logo ? new ImageRun({ type: 'png', data: logo, transformation: { width: 78, height: 79 } }) : null;
  blocks.push(table([7400, 2800], [new TableRow({ children: [
    cell([para(settings.org1, { bold: true, size: 26, color: NAVY, align: AlignmentType.RIGHT }), para(settings.org2, { bold: true, size: 22, color: NAVY, align: AlignmentType.RIGHT })], 7400, { noBorder: true }),
    cell([new Paragraph({ alignment: AlignmentType.LEFT, children: logoRun ? [logoRun] : [] })], 2800, { noBorder: true }),
  ] })], { noBorder: true }));
  blocks.push(para('استمارة معلومات المنتسب', { bold: true, size: 34, color: NAVY, before: 120, after: 160 }));

  // المعلومات الشخصية + الصورة
  const img = dataUrlToImage(m.photoData);
  const sv = L.serviceInfo(m);
  const photoCell = cell([new Paragraph({ alignment: AlignmentType.CENTER, children: img ? [new ImageRun({ type: img.type, data: img.data, transformation: { width: img.w, height: img.h } })] : [run('الصورة', { color: '999999' })] })], 2200, { rowSpan: 11 });
  const pRows = [
    ['الرقم الإحصائي', m.statNo], ['الاسم الرباعي واللقب', m.name], ['الصنف / المنصب', [L.CATEGORIES[L.categoryOf(m, settings)], m.position].filter(Boolean).join(' — ')], ['الرتبة / الدرجة الحالية', info.current],
    ['العلاوات بالرتبة الحالية', (() => { const a = L.allowanceInfo(m, settings); return a ? `${a.count}${a.nextLabel ? ` — القادمة ${a.nextLabel} في ${L.fmtDate(a.due)}` : ''}` : '—'; })()],
    ['رقم الهوية العسكرية', m.idNo], ['المديرية / القسم', m.unit], ['الحالة', m.status || L.ACTIVE], ['الترقية القادمة', info.next ? `${info.next} — ${L.fmtDate(info.due) || '—'}` : 'آخر رتبة'],
    ['المواليد / الإحالة للتقاعد', retTxt(m, settings)],
    ['الخدمة الفعلية', sv.actual ? `${L.fmtYMD(sv.actual)}${(sv.qadam.y || sv.qadam.m || sv.qadam.d) ? ` (منها قدم ${L.fmtYMD(sv.qadam)})` : ''}` : ''],
  ];
  const personal = [new TableRow({ children: [cell('المعلومات الشخصية', FULL, { span: 3, fill: NAVY, bold: true, color: 'FFFFFF', size: 23 })] })];
  pRows.forEach(([k, v], i) => {
    const cells = [cell(k, 2600, { fill: LAB, bold: true }), cell(v || '', 5400)];
    if (i === 0) cells.push(photoCell);
    personal.push(new TableRow({ children: cells }));
  });
  blocks.push(table([2600, 5400, 2200], personal), para('', { after: 100 }));

  blocks.push(...section('أوامر التعيين', [700, 2600, 2400, 4500], ['ت', 'رقم الأمر', 'تاريخ الأمر', 'جهة الإصدار'],
    orDash((m.appointments || []).map((x, i) => [i + 1, x.no, L.fmtDate(x.date), x.issuer]), 4)));
  blocks.push(...section('الترقيات', [700, 2700, 2900, 1900, 2000], ['ت', 'الرتبة / الدرجة', 'جهة الإصدار', 'رقم الأمر', 'التاريخ'],
    orDash(L.sortedPromotions(m).map((x, i) => [i + 1, x.rank, x.issuer, x.no, L.fmtDate(x.date)]), 5)));
  if ((m.allowances || []).length) {
    blocks.push(...section('العلاوات', [700, 2700, 2900, 1900, 2000], ['ت', 'العلاوة', 'الجهة', 'الرقم', 'التاريخ'],
      L.sortedAllowances(m).map((x, i) => [i + 1, 'العلاوة ' + L.ORDINALS[(+x.num || 1) - 1], x.issuer, x.orderNo, L.fmtDate(x.date)])));
  }
  blocks.push(...section('عنوان السكن', [2550, 2550, 2550, 2550], ['المحافظة', 'القضاء', 'الحي', 'محلة'], [[a.gov, a.district, a.hay, a.mahalla]]));
  blocks.push(table([2550, 2550, 2550, 2550], [
    new TableRow({ children: ['زقاق', 'دار / شقة', 'الرقم', 'العمارة'].map((h) => cell(h, 2550, { fill: LAB, bold: true })) }),
    new TableRow({ children: [a.zuqaq, a.type, a.houseNo, a.building].map((v) => cell(v || '', 2550)) }),
  ]), para('', { after: 100 }));
  blocks.push(...section('المديريات التي خدم بها', [700, 3700, 1900, 1950, 1950], ['ت', 'اسم المديرية', 'رقم الكتاب', 'التاريخ', 'تاريخ الانفكاك'],
    orDash((m.directorates || []).map((x, i) => [i + 1, x.name, x.bookNo, L.fmtDate(x.date), L.fmtDate(x.releaseDate)]), 5)));
  if ((m.penalties || []).length) {
    blocks.push(...section('العقوبات المؤخرة للترقية', [700, 5100, 2200, 2200], ['ت', 'العقوبة', 'التأخير (شهر)', 'التاريخ'],
      m.penalties.map((x, i) => [i + 1, x.desc, x.months, L.fmtDate(x.date)])));
  }
  if ((m.transfers || []).length) {
    blocks.push(...section('سجل النقل', [600, 2600, 2600, 1300, 1400, 1700], ['ت', 'من', 'إلى', 'رقم الأمر', 'التاريخ', 'ملاحظة'], m.transfers.map((x, i) => [i + 1, x.from, x.to, x.orderNo, L.fmtDate(x.date), x.note])));
  }
  if (L.minorDays(m)) {
    const mi = m.minor || {};
    blocks.push(...section('المدة الأصغرية', [2500, 3200, 2200, 2300], ['المدة', 'جهة إصدار الكتاب', 'رقم الكتاب', 'التاريخ'], [[`${L.minorDays(m)} يوم`, mi.issuer, mi.bookNo, L.fmtDate(mi.date)]]));
  }
  if ((m.extensions || []).length) {
    blocks.push(...section('تمديد الخدمة', [600, 1500, 2300, 1400, 1600, 2800], ['ت', 'المدة', 'الجهة', 'رقم الأمر', 'التاريخ', 'السبب'],
      m.extensions.map((x, i) => [i + 1, L.fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: 0 }), x.issuer, x.orderNo, L.fmtDate(x.date), x.reason])));
  }
  if ((m.qadam || []).length) {
    blocks.push(...section('القدم الممنوح', [700, 3900, 2100, 1700, 1800], ['ت', 'السبب', 'المدة', 'رقم الأمر', 'التاريخ'],
      m.qadam.map((x, i) => [i + 1, x.reason, L.fmtYMD({ y: +x.years || 0, m: +x.months || 0, d: +x.days || 0 }), x.orderNo, L.fmtDate(x.date)])
        .concat([['', 'يطلب قدم (المتبقي بعد الترقية القادمة)', info.qLeft ? L.fmtYMD(L.monthsYMD(info.qLeft)) : 'لا يوجد', '', '']])));
  }
  const xi = L.extraInfo(m, settings).filter(([, v]) => v);
  if (xi.length) blocks.push(...section('معلومات إضافية', [3400, 6800], null, xi));
  for (const x of L.extraSections(m)) {
    const n = x.headers.length, w0 = 600, w = Math.floor((FULL - w0) / (n - 1));
    blocks.push(...section(x.title, [w0, ...Array(n - 1).fill(w)], x.headers, x.rows.map((r) => r.map((v) => (v == null ? '' : String(v))))));
  }
  if (m.notes) blocks.push(...section('ملاحظات', [FULL], null, [[m.notes]]));
  return blocks;
}

async function buildWord(members, settings, logo) {
  const children = [];
  members.forEach((m, i) => {
    if (i > 0) children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(...memberBlocks(m, settings, logo));
  });
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 720, bottom: 720, left: 850, right: 850 } } }, children }],
  });
  return Packer.toBuffer(doc);
}

/* قائمة (جدول) بصفحات أفقية — للتقاعد والمستحقين */
async function buildListWord(title, headers, rows, settings, logo) {
  const W = 15000;
  const widths = headers.map((h, i) => (i === 0 ? 600 : Math.round((W - 600) / (headers.length - 1))));
  const logoRun = logo ? new ImageRun({ type: 'png', data: logo, transformation: { width: 64, height: 65 } }) : null;
  const head = table([W - 2400, 2400], [new TableRow({ children: [
    cell([para(settings.org1, { bold: true, size: 24, color: NAVY, align: AlignmentType.RIGHT }), para(settings.org2, { bold: true, size: 20, color: NAVY, align: AlignmentType.RIGHT }), para(`التاريخ: ${L.fmtDate(L.todayISO())}`, { size: 18, align: AlignmentType.RIGHT })], W - 2400, { noBorder: true }),
    cell([new Paragraph({ alignment: AlignmentType.LEFT, children: logoRun ? [logoRun] : [] })], 2400, { noBorder: true }),
  ] })], { noBorder: true });
  const tRows = [new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], { fill: NAVY, bold: true, color: 'FFFFFF', size: 19 })) })]
    .concat(rows.map((r) => new TableRow({ cantSplit: true, children: r.map((v, i) => cell(String(v ?? '').split('\n').map((t) => para(t, { size: 18 })), widths[i])) })));
  const sig = table([W / 3, W / 3, W / 3].map(Math.round), [new TableRow({ children: ['المنظم', 'المدقق', 'مدير القسم'].map((t) => cell(t, Math.round(W / 3), { noBorder: true, bold: true })) })], { noBorder: true });
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 600, bottom: 600, left: 600, right: 600 } } },
      children: [head, para(title, { bold: true, size: 30, color: NAVY, before: 120, after: 160 }), table(widths, tRows), para('', { after: 400 }), sig] }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buildWord, buildListWord };
