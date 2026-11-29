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
assert.strictEqual(L.nextPromotion(mq, S).due, '2028-07-09');
assert.strictEqual(L.eligibleList([mq], S, 2028, 'jul', 'all').length, 1);
assert.strictEqual(L.eligibleList([mq], S, 2028, 'jan', 'all').length, 0);
console.log('كل اختبارات منطق الترقيات ناجحة ✔');
