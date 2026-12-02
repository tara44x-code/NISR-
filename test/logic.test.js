const assert = require('assert');
const L = require('../renderer/logic.js');
const S = L.DEFAULT_SETTINGS;

assert.strictEqual(L.parseDate('12/3/26'), '2026-03-12');
assert.strictEqual(L.parseDate('١٢/٣/٢٠٢٦'), '2026-03-12');
assert.strictEqual(L.parseDate('1-1-85'), '1985-01-01');
assert.strictEqual(L.parseDate('31/2/2026'), null);
assert.strictEqual(L.fmtDate('2026-03-12'), '12/03/2026');
assert.strictEqual(L.addPeriod('2024-02-29', 1, 0), '2025-02-28');
assert.strictEqual(L.addPeriod('2023-11-15', 0, 3), '2024-02-15');

const m1 = { id: 'a', appointments: [{ date: '2028-01-01' }], startRank: 'شرطي' };
let i = L.nextPromotion(m1, S);
assert.strictEqual(i.next, 'ش.اول'); assert.strictEqual(i.due, '2029-01-01');

const m2 = { id: 'b', promotions: [{ rank: 'عريف', date: '2026-01-09' }] };
i = L.nextPromotion(m2, S);
assert.strictEqual(i.next, 'ر.عرفاء'); assert.strictEqual(i.due, '2029-01-09');

const m3 = { id: 'c', promotions: [{ rank: 'ش.اول', date: '2027-07-14' }], penalties: [{ months: 6, date: '2028-01-01' }] };
i = L.nextPromotion(m3, S);
assert.strictEqual(i.next, 'ن.عريف'); assert.strictEqual(i.due, '2030-01-14');

const jan = L.eligibleList([m1, m2, m3], S, 2029, 'jan', 'all').map((x) => x.m.id);
assert.deepStrictEqual(jan.sort(), ['a', 'b']);
assert.deepStrictEqual(L.eligibleList([m1, m2, m3], S, 2029, 'jan', 'high').map((x) => x.m.id), ['b']);
assert.deepStrictEqual(L.eligibleList([m1, m2, m3], S, 2029, 'jan', 'low').map((x) => x.m.id), ['a']);
assert.strictEqual(L.eligibleList([m3], S, 2029, 'jul', 'all').length, 0);
assert.strictEqual(L.eligibleList([m3], S, 2030, 'jan', 'all').length, 0); // 14/01 > 09/01
assert.strictEqual(L.eligibleList([m3], S, 2030, 'jul', 'all').length, 1);
const last = { promotions: [{ rank: 'مفوض د1', date: '2020-01-01' }] };
assert.strictEqual(L.nextPromotion(last, S).next, null);
assert.strictEqual(L.eligibleList([{ ...m2, status: 'متقاعد' }], S, 2029, 'jan', 'all').length, 0);
// القدم والخدمة
assert.deepStrictEqual(L.diffYMD('2010-03-15', '2025-03-14'), { y: 14, m: 11, d: 27 });
assert.deepStrictEqual(L.diffYMD('2010-03-15', '2025-03-15'), { y: 15, m: 0, d: 0 });
assert.strictEqual(L.addYMD('2025-03-10', 0, 0, -15), '2025-02-23');
const sv = { appointments: [{ date: '2010-03-15' }], qadam: [{ years: 3, date: '2012-01-01' }] };
const si = L.serviceInfo(sv, '2025-03-15');
assert.deepStrictEqual(si.service, { y: 15, m: 0, d: 0 });
assert.deepStrictEqual(si.actual, { y: 18, m: 0, d: 0 });
assert.strictEqual(L.fmtYMD({ y: 18, m: 2, d: 0 }), '18 سنة و 2 شهر');
// قدم خلال الرتبة الحالية يقدّم الاستحقاق
const mq = { promotions: [{ rank: 'عريف', date: '2026-01-09' }], qadam: [{ years: 0, months: 6, date: '2026-05-01' }, { years: 1, date: '2020-01-01' }] };
assert.strictEqual(L.nextPromotion(mq, S).due, '2028-07-14');
// مثال المستخدم: ر.عرفاء 14/7/2026 + قدم سنتين بكانون 2027 (بدون تحديد) => 14/7/2027
const mu = { promotions: [{ rank: 'ر.عرفاء', date: '2026-07-14' }], qadam: [{ years: 2, date: '2027-01-15' }] };
assert.strictEqual(L.nextPromotion(mu, S).due, '2027-07-14');
assert.strictEqual(L.eligibleList([mu], S, 2027, 'jul', 'all').length, 1);
// سؤال المستخدم: باقيله سنة وانطوه قدم سنتين => يترقى بالوجبة ويطلب قدم سنة
const ex = { promotions: [{ rank: 'ر.عرفاء', date: '2026-07-14' }], qadam: [{ years: 2, date: '2028-07-01' }] };
let ie = L.nextPromotion(ex, S);
assert.strictEqual(ie.due, '2028-07-14'); assert.strictEqual(ie.qUsed, 12); assert.strictEqual(ie.qLeft, 12);
// بعد الترقية: السنة الباقية تنتقل للترقية اللي بعدها
ex.promotions.push({ rank: 'مفوض د8', date: '2028-07-14' });
ie = L.nextPromotion(ex, S);
assert.strictEqual(ie.qPool, 12); assert.strictEqual(ie.due, '2030-07-14'); assert.strictEqual(ie.qLeft, 0);
const lastStep = L.qadamLedger(ex, S).steps.pop();
assert.deepStrictEqual([lastStep.pool, lastStep.used, lastStep.left], [24, 12, 12]);
// قدم 6 أشهر يقدّم وجبة وحدة
const six = { promotions: [{ rank: 'ر.عرفاء', date: '2026-07-14' }], qadam: [{ months: 6, date: '2027-01-15' }] };
ie = L.nextPromotion(six, S);
assert.strictEqual(ie.due, '2029-01-09'); assert.strictEqual(ie.qUsed, 6); assert.strictEqual(ie.qLeft, 0);
assert.strictEqual(L.eligibleList([six], S, 2029, 'jan', 'all').length, 1);
// قدم 3 أشهر ما يكفي لوجبة
ie = L.nextPromotion({ ...six, qadam: [{ months: 3, date: '2027-01-15' }] }, S);
assert.strictEqual(ie.due, '2029-07-14'); assert.strictEqual(ie.qLeft, 3);
// قدم للخدمة فقط لا يغير الاستحقاق
assert.strictEqual(L.nextPromotion({ ...mu, qadam: [{ years: 2, date: '2027-01-15', applyTo: 'service' }] }, S).due, '2029-07-14');
// الضباط كل 4 سنين، ومفوض د1 لا يترقى إلى ملازم
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'نقيب', date: '2024-01-09' }] }, S).next, 'رائد');
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'نقيب', date: '2024-01-09' }] }, S).due, '2028-01-09');
assert.strictEqual(L.nextPromotion({ startRank: 'ملازم', appointments: [{ date: '2025-07-14' }] }, S).next, 'ملازم أول');
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'مفوض د1', date: '2024-01-09' }] }, S).next, null);
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'فريق أول', date: '2024-01-09' }] }, S).next, null);
const off = { promotions: [{ rank: 'نقيب', date: '2024-01-09' }] };
assert.strictEqual(L.eligibleList([off, m2], S, 2029, 'jan', 'officer').length, 1);
assert.strictEqual(L.eligibleList([off, m2], S, 2029, 'jan', 'high').length, 1);
// إعدادات قديمة بدون رتب الضباط
const ns = L.normalizeSettings({ ranks: [{ name: 'شرطي', years: 0 }, { name: 'ش.اول', years: 1 }] });
assert.strictEqual(ns.ranks.length, 22); assert.strictEqual(ns.ranks[0].group, 'nco');
assert.strictEqual(L.eligibleList([mq], S, 2028, 'jul', 'all').length, 1);
assert.strictEqual(L.eligibleList([mq], S, 2028, 'jan', 'all').length, 0);
// المدة الأصغرية: تعيين 20/7/2004 + 6 أيام => بداية 26/7/2004
const mn = { appointments: [{ date: '2004-07-20' }], minor: { days: '6' } };
assert.strictEqual(L.startDate(mn), '2004-07-26');
assert.strictEqual(L.nextPromotion(mn, S).due, '2005-07-26');
assert.strictEqual(L.startDate({ appointments: [{ date: '2004-07-20' }], minor: { days: '200' } }), '2004-10-18'); // حد أقصى 90
// التقاعد
const rt = { birthDate: '1967-03-01', extensions: [{ years: 3 }] };
let ri = L.retirementInfo(rt, S, '2026-11-30');
assert.strictEqual(ri.date, '2030-03-01'); assert.strictEqual(ri.level, 'ok');
ri = L.retirementInfo({ birthDate: '1967-03-01' }, S, '2026-11-30');
assert.strictEqual(ri.date, '2027-03-01'); assert.strictEqual(ri.level, 'soon'); assert.strictEqual(ri.remMonths, 3);
assert.strictEqual(L.retirementInfo({ birthDate: '1960-01-01' }, S, '2026-11-30').level, 'past');
assert.deepStrictEqual(L.diffYMD('2026-11-30', '2027-03-01'), { y: 0, m: 3, d: 1 });
assert.deepStrictEqual(L.diffYMD('2026-01-31', '2026-03-01'), { y: 0, m: 1, d: 1 });
assert.deepStrictEqual(L.diffYMD('2024-02-29', '2025-02-28'), { y: 0, m: 11, d: 30 });
const cp = L.completeness({ name: 'علي', statNo: '1', idNo: '5', unit: 'قسم' }, S);
assert.ok(cp.pct > 0 && cp.pct < 100); assert.ok(cp.missing.includes('الصورة'));
assert.strictEqual(L.normName('أحمد  عليّ  جاسم'), L.normName('احمد علي جاسم'));
// الصنف والموظفين المدنيين والعلاوات
assert.ok(S.ranks.some((r) => r.name === 'فريق أول'));
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'فريق', date: '2020-01-09' }] }, S).next, 'فريق أول');
assert.strictEqual(L.nextPromotion({ category: 'civil', startRank: 'موظف د10', appointments: [{ date: '2020-03-01' }] }, S).next, 'موظف د9');
assert.strictEqual(L.nextPromotion({ promotions: [{ rank: 'موظف د1', date: '2020-01-09' }] }, S).next, null);
const ct = { category: 'contract', appointments: [{ date: '2020-01-01' }] };
assert.strictEqual(L.currentRank(ct, S), 'شرطي عقد'); assert.strictEqual(L.nextPromotion(ct, S).next, null); assert.strictEqual(L.allowanceInfo(ct, S), null);
const al = { promotions: [{ rank: 'عريف', date: '2024-07-14' }], allowances: [{ num: 1, date: '2025-07-14' }, { num: 5, date: '2020-01-01' }] };
let ai = L.allowanceInfo(al, S);
assert.strictEqual(ai.count, 1); assert.strictEqual(ai.nextLabel, 'العلاوة الثانية'); assert.strictEqual(ai.due, '2026-07-14');
assert.strictEqual(L.eligibleAllowances([al], S, '2026-07-31', 'all').length, 1);
assert.strictEqual(L.eligibleAllowances([al], S, '2026-07-31', 'officer').length, 0);
assert.strictEqual(L.categoryOf({ startRank: 'نقيب' }, S), 'officer');
// v1.7: الحالات، الانقطاع، الغياب، احتساب الخدمة، كتب الشكر
const S7 = L.normalizeSettings({});
assert.ok(L.isActive({ status: 'تنسيب' }, S7)); assert.ok(L.isActive({ status: 'تكليف' }, S7));
assert.ok(!L.isActive({ status: 'منقول' }, S7)); assert.ok(!L.isActive({ status: 'شهيد' }, S7));
// انقطاع 2024-01-09 لغاية 2026-01-09 والمدة السابقة تُحتسب: الترقية تتأخر سنتين
const it = { promotions: [{ rank: 'عريف', date: '2023-01-09' }], interruptions: [{ from: '2024-01-09', to: '2026-01-09', prevCounted: 'yes' }] };
assert.strictEqual(L.nextPromotion(it, S7).due, '2028-01-09');
// لا تُحتسب: تبدأ من العودة
const it2 = { ...it, interruptions: [{ from: '2024-01-09', to: '2026-01-09', prevCounted: 'no' }] };
assert.strictEqual(L.lastRankDate(it2), '2026-01-09');
assert.strictEqual(L.nextPromotion(it2, S7).due, '2029-01-09');
assert.ok(!L.isActive({ interruptions: [{ from: '2025-01-01' }] }, S7));
// الغياب والهروب الرسمي
const ab = { category: 'nco', absences: [{ from: L.addYMD(L.todayISO(), 0, 0, -20) }] };
assert.ok(L.absenceInfo(ab, S7).escaped); assert.ok(!L.isActive(ab, S7));
assert.ok(!L.absenceInfo({ category: 'nco', absences: [{ from: L.addYMD(L.todayISO(), 0, 0, -5) }] }, S7).escaped);
assert.ok(L.absenceInfo({ category: 'officer', absences: [{ from: L.addYMD(L.todayISO(), 0, 0, -12) }] }, S7).escaped);
// كتاب شكر بقدم 6 أشهر يقدّم وجبة
const th = { promotions: [{ rank: 'ر.عرفاء', date: '2026-07-14' }], thanks: [{ months: '6', date: '2027-02-01' }] };
assert.strictEqual(L.nextPromotion(th, S7).due, '2029-01-09');
// احتساب خدمة للتقاعد فقط ما يغير الترقية لكن يزيد الخدمة
const cr = { appointments: [{ date: '2010-01-01' }], credits: [{ years: '2', date: '2015-01-01', applyTo: 'retire' }] };
assert.strictEqual(L.nextPromotion(cr, S7).qPool, 0);
assert.strictEqual(L.serviceInfo(cr, '2020-01-01').actual.y, 12);
// v1.8: العلاوات على الوجبات، والإيقاف
assert.strictEqual(L.allowanceInfo({ promotions: [{ rank: 'عريف', date: '2025-07-20' }] }, S7).due, '2027-01-09');
const hd = { promotions: [{ rank: 'نقيب', date: '2020-01-09' }], promoHold: true };
assert.ok(L.nextPromotion(hd, S7).hold);
assert.strictEqual(L.eligibleList([hd], S7, 2027, 'jan', 'all').length, 0);
assert.strictEqual(L.eligibleAllowances([hd], S7, '2027-01-09', 'all').length, 1);
const eb = L.exportBlocks({ statNo: '1', name: 'x', appointments: [{ no: '1' }] }, { ...S7, exportOptions: { appointments: false } });
assert.ok(!eb.some((b) => b.id === 'appointments'));
// v1.9: الغياب ضمن الحالة
const ga = { category: 'nco', status: 'غائب', statusInfo: { absFrom: L.addYMD(L.todayISO(), 0, 0, -20) } };
assert.ok(L.absenceInfo(ga, S7).escaped); assert.ok(!L.isActive(ga, S7));
assert.ok(L.isActive({ ...ga, statusInfo: { absFrom: L.addYMD(L.todayISO(), 0, 0, -3) } }, S7));
assert.ok(L.normalizeSettings({ statuses: [{ name: 'مستمر بالخدمة', inLists: true }] }).statuses.some((x) => x.name === 'غائب'));
console.log('كل اختبارات منطق الترقيات ناجحة ✔');
