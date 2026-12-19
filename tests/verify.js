'use strict';

const assert = require('node:assert/strict');
const app = require('../app.js');

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  PASS  ' + name);
  } catch (error) {
    console.error('  FAIL  ' + name);
    throw error;
  }
}

function close(actual, expected, epsilon) {
  const tolerance = epsilon === undefined ? 1e-9 : epsilon;
  assert.ok(Math.abs(actual - expected) <= tolerance, 'Expected ' + actual + ' to be within ' + tolerance + ' of ' + expected);
}

console.log('\nDealCheck VN — kiểm tra logic thuần\n');

console.log('1. Toán verdict với 3 deal demo');

test('Demo 1 — Lỗi giá thật: giảm thật 43,5%, tiết kiệm 1.300.000đ', () => {
  const demo = app.DEMO_DEALS[0];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  assert.equal(result.verdictKey, 'true-deal');
  assert.equal(result.verdictLabel, 'Lỗi giá thật');
  assert.equal(result.savings, 1300000);
  close(result.trueDiscount, (1300000 / 2990000) * 100);
  close(result.trueDiscount, 43.47826086956522, 1e-12);
  assert.equal(result.discountText, '43,5%');
  assert.equal(result.claimedDiscount !== null, true);
  close(result.claimedDiscount, (800000 / 2490000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /43,5%.*≥ 40%.*Lỗi giá thật.*1\.300\.000đ/);
});

test('Demo 2 — Giảm thường: giảm thật 20,1%, tiết kiệm 300.000đ', () => {
  const demo = app.DEMO_DEALS[1];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  assert.equal(result.verdictKey, 'normal');
  assert.equal(result.verdictLabel, 'Giảm thường');
  assert.equal(result.savings, 300000);
  close(result.trueDiscount, (300000 / 1490000) * 100);
  close(result.trueDiscount, 20.134228187919462, 1e-12);
  assert.equal(result.discountText, '20,1%');
  close(result.claimedDiscount, (400000 / 1590000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /20,1%.*10%.*Giảm thường.*300\.000đ/);
});

test('Demo 3 — Không phải deal: giá sale cao hơn thị trường, giảm thật -10,6%, tiết kiệm -50.000đ', () => {
  const demo = app.DEMO_DEALS[2];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  assert.equal(result.verdictKey, 'no-deal');
  assert.equal(result.verdictLabel, 'Không phải deal');
  assert.equal(result.savings, -50000);
  close(result.trueDiscount, (-50000 / 470000) * 100);
  close(result.trueDiscount, -10.638297872340425, 1e-12);
  assert.equal(result.discountText, '-10,6%');
  close(result.claimedDiscount, (370000 / 890000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /520\.000đ.*cao hơn.*470\.000đ.*50\.000đ.*Không phải deal.*-10,6%/);
});

console.log('2. Biên ngưỡng verdict');

test('Đúng 40% → Lỗi giá thật', () => {
  const result = app.evaluateDeal(600000, 1000000, 900000);
  assert.equal(result.verdictKey, 'true-deal');
  assert.equal(result.savings, 400000);
  assert.equal(result.discountText, '40,0%');
});

test('39,9999% → vẫn là Giảm thường, không làm tròn thành 40,0%', () => {
  const result = app.evaluateDeal(600001, 1000000, 900000);
  assert.equal(result.verdictKey, 'normal');
  assert.equal(result.discountText, '39,99%');
});

test('Đúng 10% → Giảm thường', () => {
  const result = app.evaluateDeal(900000, 1000000, 950000);
  assert.equal(result.verdictKey, 'normal');
  assert.equal(result.savings, 100000);
  assert.equal(result.discountText, '10,0%');
});

test('9,9999% → Không phải deal, không làm tròn thành 10,0%', () => {
  const result = app.evaluateDeal(900001, 1000000, 950000);
  assert.equal(result.verdictKey, 'no-deal');
  assert.equal(result.discountText, '9,99%');
});

test('Giá sale bằng giá thị trường → Không phải deal', () => {
  const result = app.evaluateDeal(1000000, 1000000, 1200000);
  assert.equal(result.verdictKey, 'no-deal');
  assert.equal(result.savings, 0);
  assert.equal(result.discountText, '0,0%');
});

test('Giá sale cao hơn giá thị trường → Không phải deal dù giá gạch ngang rất cao', () => {
  const result = app.evaluateDeal(1100000, 1000000, 3000000);
  assert.equal(result.verdictKey, 'no-deal');
  assert.equal(result.savings, -100000);
  assert.equal(result.discountText, '-10,0%');
});

test('Thiếu giá hợp lệ → trả về null', () => {
  assert.equal(app.evaluateDeal(0, 1000000, 1200000), null);
  assert.equal(app.evaluateDeal(500000, 0, 1200000), null);
  assert.equal(app.evaluateDeal('', '', ''), null);
});

console.log('3. Định dạng VND và phần trăm');

test('Giá VND có dấu chấm phân tách hàng nghìn', () => {
  assert.equal(app.formatVndNumber(1690000), '1.690.000');
  assert.equal(app.formatVnd(2990000), '2.990.000đ');
  assert.equal(app.formatVnd(-50000), '-50.000đ');
  assert.equal(app.formatVnd(0), '0đ');
});

test('Phần trăm dùng dấu phẩy thập phân', () => {
  assert.equal(app.formatPercent(43.47826086956522), '43,5%');
  assert.equal(app.formatPercent(20.134228187919462), '20,1%');
  assert.equal(app.formatPercent(-10.638297872340425), '-10,6%');
  assert.equal(app.formatPercent(0), '0,0%');
});

console.log('4. Cảnh báo nguồn và giá tham chiếu');

const validBase = {
  shopeeUrl: 'https://shopee.vn/san-pham-i.1.2',
  productName: 'Sản phẩm thử',
  salePrice: 500000,
  strikePrice: 700000,
  marketPrice: 650000,
  marketSourceUrl: 'https://cellphones.com.vn/san-pham.html',
  unitsSold: 10
};

test('Thiếu link nguồn → cảnh báo missing-source', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: '' }));
  assert.ok(warnings.some((warning) => warning.code === 'missing-source'));
});

test('Link nguồn không hợp lệ → cảnh báo invalid-source', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'cellphones' }));
  assert.ok(warnings.some((warning) => warning.code === 'invalid-source'));
});

test('Nguồn là Shopee (shopee.vn, shp.ee) → cảnh báo shopee-source', () => {
  const shopee = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'https://shopee.vn/san-pham-i.1.2' }));
  const short = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'https://shp.ee/abc123' }));
  assert.ok(shopee.some((warning) => warning.code === 'shopee-source'));
  assert.ok(short.some((warning) => warning.code === 'shopee-source'));
  assert.equal(app.isShopeeHost('s.shopee.vn'), true);
  assert.equal(app.isShopeeHost('cellphones.com.vn'), false);
});

test('Giá thị trường > 3 lần giá sale → cảnh báo inflated-market', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketPrice: 1600000, strikePrice: 900000 }));
  assert.ok(warnings.some((warning) => warning.code === 'inflated-market'));
});

test('Giá thị trường < 50% giá gạch ngang → cảnh báo low-market-vs-strike', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { salePrice: 450000, strikePrice: 1000000, marketPrice: 490000 }));
  assert.ok(warnings.some((warning) => warning.code === 'low-market-vs-strike'));
});

test('Giá gạch ngang thấp hơn giá sale → cảnh báo strike-below-sale', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { salePrice: 600000, strikePrice: 500000, marketPrice: 700000 }));
  assert.ok(warnings.some((warning) => warning.code === 'strike-below-sale'));
});

test('Dữ liệu hợp lệ ngoài Shopee → không có cảnh báo', () => {
  assert.deepEqual(app.getWarnings(validBase), []);
});

console.log('5. Facebook composer: bài viết sạch link, bình luận có affiliate');

test('Demo 1: bài viết không chứa URL, bình luận chứa link Shopee', () => {
  const demo = app.DEMO_DEALS[0];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  const post = app.generatePostText(demo, evaluation);
  const comment = app.generateFirstComment(demo);
  assert.match(post, /LỖI GIÁ THẬT/);
  assert.match(post, /1\.690\.000đ/);
  assert.match(post, /2\.990\.000đ/);
  assert.match(post, /43,5%/);
  assert.match(post, /1\.300\.000đ/);
  assert.equal(app.containsUrl(post), false);
  assert.equal(/https?:\/\//i.test(post), false);
  assert.equal(/shopee\.vn|thegioididong|cellphones|gearvn/i.test(post), false);
  assert.match(comment, /https:\/\/shopee\.vn\/tai-nghe-bluetooth-chong-on-x1-pro-i\.123456789\.9876543210/);
  assert.equal(app.containsUrl(comment), true);
});

test('Demo 2: bài viết Giảm thường sạch link', () => {
  const demo = app.DEMO_DEALS[1];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  const post = app.generatePostText(demo, evaluation);
  assert.match(post, /GIẢM THƯỜNG/);
  assert.match(post, /20,1%/);
  assert.match(post, /300\.000đ/);
  assert.equal(app.containsUrl(post), false);
  assert.match(app.generateFirstComment(demo), /https:\/\/shopee\.vn\//);
});

test('Demo 3: bài viết cảnh báo Không phải deal, sạch link', () => {
  const demo = app.DEMO_DEALS[2];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice);
  const post = app.generatePostText(demo, evaluation);
  assert.match(post, /KHÔNG PHẢI DEAL/);
  assert.match(post, /-10,6%/);
  assert.match(post, /đắt hơn thị trường 50\.000đ/);
  assert.match(post, /41,6%/);
  assert.equal(app.containsUrl(post), false);
  const comment = app.generateFirstComment(demo);
  assert.equal(app.containsUrl(comment), true);
  assert.match(comment, /cân nhắc kỹ trước khi mua/);
});

test('Tên sản phẩm lỡ chứa URL vẫn bị loại khỏi bài viết', () => {
  const dirty = Object.assign({}, app.DEMO_DEALS[0], {
    productName: 'Tai nghe X1 https://shopee.vn/abc?aff=123 www.example.com'
  });
  const evaluation = app.evaluateDeal(dirty.salePrice, dirty.marketPrice, dirty.strikePrice);
  const post = app.generatePostText(dirty, evaluation);
  assert.equal(app.containsUrl(post), false);
  assert.match(post, /Tai nghe X1/);
  assert.equal(app.sanitizeProductName('Tai nghe X1 https://shopee.vn/abc?aff=123'), 'Tai nghe X1');
});

test('Thiếu link Shopee hợp lệ → bình luận đầu tiên rỗng', () => {
  assert.equal(app.generateFirstComment(Object.assign({}, validBase, { shopeeUrl: '' })), '');
  assert.equal(app.generateFirstComment(Object.assign({}, validBase, { shopeeUrl: 'shopee.vn/abc' })), '');
});

console.log('6. Gợi ý giờ vàng');

function at(hour, minute, second) {
  return new Date(2026, 11, 19, hour, minute, second || 0);
}

test('11:45 → đang trong giờ vàng trưa', () => {
  const hint = app.getGoldenHourHint(at(11, 45));
  assert.equal(hint.status, 'golden');
  assert.equal(hint.windowId, 'lunch');
  assert.equal(hint.clock, '11:45');
  assert.match(hint.detail, /11:30–13:00/);
});

test('20:15 → đang trong giờ vàng tối', () => {
  const hint = app.getGoldenHourHint(at(20, 15));
  assert.equal(hint.status, 'golden');
  assert.equal(hint.windowId, 'evening');
  assert.match(hint.title, /Đang trong giờ vàng/);
});

test('10:45 → sắp đến giờ vàng (còn 45 phút)', () => {
  const hint = app.getGoldenHourHint(at(10, 45));
  assert.equal(hint.status, 'soon');
  assert.equal(hint.windowId, 'lunch');
  assert.equal(hint.minutesUntil, 45);
});

test('15:00 → ngoài giờ vàng, gợi ý khung tối cùng ngày', () => {
  const hint = app.getGoldenHourHint(at(15, 0));
  assert.equal(hint.status, 'off');
  assert.equal(hint.windowId, 'evening');
  assert.equal(hint.windowLabel, '20:00–22:30');
  assert.match(hint.detail, /20:00–22:30/);
  assert.doesNotMatch(hint.detail, /ngày mai/);
});

test('23:00 → ngoài giờ vàng, gợi ý khung trưa ngày mai', () => {
  const hint = app.getGoldenHourHint(at(23, 0));
  assert.equal(hint.status, 'off');
  assert.equal(hint.windowId, 'lunch');
  assert.match(hint.detail, /ngày mai/);
});

test('Biên 11:30 là golden, 13:00 là off', () => {
  assert.equal(app.getGoldenHourHint(at(11, 30)).status, 'golden');
  assert.equal(app.getGoldenHourHint(at(12, 59, 59)).status, 'golden');
  assert.equal(app.getGoldenHourHint(at(13, 0)).status, 'off');
});

console.log('7. Validate form và URL');

test('Form thiếu các trường bắt buộc → báo lỗi đúng trường', () => {
  const errors = app.validateData({
    shopeeUrl: '',
    productName: '',
    salePrice: 0,
    strikePrice: 0,
    marketPrice: 0,
    marketSourceUrl: '',
    unitsSold: 0
  });
  assert.deepEqual(Object.keys(errors).sort(), ['marketPrice', 'productName', 'salePrice', 'shopeeUrl', 'strikePrice']);
});

test('Form hợp lệ (nguồn ngoài Shopee) → không lỗi; thiếu nguồn vẫn không phải lỗi chặn', () => {
  assert.deepEqual(app.validateData(validBase), {});
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { marketSourceUrl: '' })), {});
});

test('URL chỉ chấp nhận http/https', () => {
  assert.ok(app.parseHttpUrl('https://shopee.vn/a'));
  assert.equal(app.parseHttpUrl('javascript:alert(1)'), null);
  assert.equal(app.parseHttpUrl('shopee.vn/a'), null);
  assert.equal(app.parseHttpUrl('https://localhost/a'), null);
});

console.log('\nTất cả ' + passed + ' kiểm tra đã PASS.\n');
