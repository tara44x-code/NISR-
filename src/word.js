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

  // المعلومات الشخصية + الصورة (الصورة تتمدد على حجم المربع)
  const img = dataUrlToImage(m.photoData);
  const eb = L.exportBlocks(m, settings);
  const pRows = eb[0].rows;
  const photoCell = cell([new Paragraph({ alignment: AlignmentType.CENTER, children: img ? [new ImageRun({ type: img.type, data: img.data, transformation: { width: 104, height: 130 } })] : [run('الصورة', { color: '999999' })] })], 2200, { rowSpan: pRows.length });
  const personal = [new TableRow({ children: [cell('المعلومات الشخصية', FULL, { span: 3, fill: NAVY, bold: true, color: 'FFFFFF', size: 23 })] })];
  pRows.forEach(([k, v], i) => {
    const cells = [cell(k, 2600, { fill: LAB, bold: true }), cell(v || '', 5400)];
    if (i === 0) cells.push(photoCell);
    personal.push(new TableRow({ children: cells }));
  });
  blocks.push(table([2600, 5400, 2200], personal), para('', { after: 100 }));
  for (const b of eb.slice(1)) {
    if (b.type === 'kv') {
      const rows = b.rows.filter(([, v]) => v);
      if (rows.length) blocks.push(...section(b.title, [3400, 6800], null, rows));
    } else {
      const n = b.headers.length, w0 = 600, w = Math.floor((FULL - w0) / (n - 1));
      blocks.push(...section(b.title, [w0, ...Array(n - 1).fill(w)], b.headers, orDash(b.rows.map((r) => r.map((v) => (v == null ? '' : String(v)))), n)));
    }
  }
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
