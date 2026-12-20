'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = require('../app.js');
const singleBuild = require('../scripts/build-single.js');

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

test('Demo 1 — Lỗi giá thật: giá cuối 1.600.000đ, giảm thật 46,5%, tiết kiệm 1.390.000đ', () => {
  const demo = app.DEMO_DEALS[0];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  assert.equal(result.verdictKey, 'true-deal');
  assert.equal(result.verdictLabel, 'Lỗi giá thật');
  assert.equal(result.finalPrice, 1600000);
  assert.equal(result.savings, 1390000);
  close(result.trueDiscount, (1390000 / 2990000) * 100);
  close(result.trueDiscount, 46.48829431438127, 1e-12);
  assert.equal(result.discountText, '46,5%');
  assert.equal(result.claimedDiscount !== null, true);
  close(result.claimedDiscount, (800000 / 2490000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /46,5%.*≥ 40%.*Lỗi giá thật.*1\.390\.000đ/);
});

test('Demo 2 — Giảm thường: giá cuối 1.135.000đ, giảm thật 23,8%, tiết kiệm 355.000đ', () => {
  const demo = app.DEMO_DEALS[1];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  assert.equal(result.verdictKey, 'normal');
  assert.equal(result.verdictLabel, 'Giảm thường');
  assert.equal(result.finalPrice, 1135000);
  assert.equal(result.savings, 355000);
  close(result.trueDiscount, (355000 / 1490000) * 100);
  close(result.trueDiscount, 23.825503355704697, 1e-12);
  assert.equal(result.discountText, '23,8%');
  close(result.claimedDiscount, (400000 / 1590000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /23,8%.*10%.*Giảm thường.*355\.000đ/);
});

test('Demo 3 — Không phải deal: giá cuối 515.000đ cao hơn thị trường, giảm thật -9,6%, tiết kiệm -45.000đ', () => {
  const demo = app.DEMO_DEALS[2];
  const result = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  assert.equal(result.verdictKey, 'no-deal');
  assert.equal(result.verdictLabel, 'Không phải deal');
  assert.equal(result.finalPrice, 515000);
  assert.equal(result.savings, -45000);
  close(result.trueDiscount, (-45000 / 470000) * 100);
  close(result.trueDiscount, -9.574468085106384, 1e-12);
  assert.equal(result.discountText, '-9,6%');
  close(result.claimedDiscount, (370000 / 890000) * 100);
  assert.deepEqual(app.getWarnings(demo), []);
  assert.match(app.buildVerdictReason(result), /515\.000đ.*cao hơn.*470\.000đ.*45\.000đ.*Không phải deal.*-9,6%/);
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

console.log('2b. Giá cuối cùng với phí ship và voucher');

test('Giá cuối cùng = giá sale + phí ship − voucher và dùng làm mốc tính giảm thật', () => {
  const result = app.evaluateDeal(1000000, 1500000, 1800000, 35000, 120000);
  assert.equal(result.priceBeforeVoucher, 1035000);
  assert.equal(result.finalPrice, 915000);
  assert.equal(result.voucherApplied, 120000);
  assert.equal(result.voucherCapped, false);
  assert.equal(result.savings, 585000);
  close(result.trueDiscount, (585000 / 1500000) * 100);
  assert.equal(result.discountText, '39,0%');
  assert.equal(result.verdictKey, 'normal');
  close(result.claimedDiscount, (800000 / 1800000) * 100);
});

test('Phí ship có thể kéo verdict từ Lỗi giá thật xuống Giảm thường', () => {
  const withoutShipping = app.evaluateDeal(600000, 1000000, 900000, 0, 0);
  const withShipping = app.evaluateDeal(600000, 1000000, 900000, 100000, 0);
  assert.equal(withoutShipping.verdictKey, 'true-deal');
  assert.equal(withShipping.finalPrice, 700000);
  assert.equal(withShipping.verdictKey, 'normal');
  assert.equal(withShipping.discountText, '30,0%');
});

test('Voucher có thể kéo verdict từ Không phải deal lên Giảm thường', () => {
  const withoutVoucher = app.evaluateDeal(930000, 1000000, 1200000, 0, 0);
  const withVoucher = app.evaluateDeal(930000, 1000000, 1200000, 0, 100000);
  assert.equal(withoutVoucher.verdictKey, 'no-deal');
  assert.equal(withVoucher.finalPrice, 830000);
  assert.equal(withVoucher.verdictKey, 'normal');
  assert.equal(withVoucher.discountText, '17,0%');
});

test('Voucher vượt giá sale + phí ship → giá cuối cùng kẹp về 0, không âm', () => {
  const result = app.evaluateDeal(300000, 1000000, 500000, 50000, 500000);
  assert.equal(result.priceBeforeVoucher, 350000);
  assert.equal(result.finalPrice, 0);
  assert.equal(result.voucherApplied, 350000);
  assert.equal(result.voucherCapped, true);
  assert.equal(result.savings, 1000000);
  assert.equal(result.trueDiscount, 100);
  assert.equal(result.discountText, '100,0%');
  assert.equal(result.verdictKey, 'true-deal');
  assert.match(app.buildVerdictReason(result), /Giá cuối cùng.*1\.000\.000đ/);
});

test('Voucher đúng bằng giá sale + phí ship → giá cuối cùng 0 nhưng không đánh dấu vượt mức', () => {
  const result = app.evaluateDeal(300000, 1000000, 500000, 50000, 350000);
  assert.equal(result.finalPrice, 0);
  assert.equal(result.voucherApplied, 350000);
  assert.equal(result.voucherCapped, false);
  assert.equal(result.trueDiscount, 100);
});

test('Ngưỡng 10% và 40% tính trên giá cuối cùng, không phải giá sale', () => {
  const exactForty = app.evaluateDeal(560000, 1000000, 900000, 80000, 40000);
  assert.equal(exactForty.finalPrice, 600000);
  assert.equal(exactForty.verdictKey, 'true-deal');
  assert.equal(exactForty.discountText, '40,0%');

  const justBelowForty = app.evaluateDeal(560001, 1000000, 900000, 80000, 40000);
  assert.equal(justBelowForty.finalPrice, 600001);
  assert.equal(justBelowForty.verdictKey, 'normal');
  assert.equal(justBelowForty.discountText, '39,99%');

  const exactTen = app.evaluateDeal(880000, 1000000, 1200000, 100000, 80000);
  assert.equal(exactTen.finalPrice, 900000);
  assert.equal(exactTen.verdictKey, 'normal');
  assert.equal(exactTen.discountText, '10,0%');

  const justBelowTen = app.evaluateDeal(880001, 1000000, 1200000, 100000, 80000);
  assert.equal(justBelowTen.finalPrice, 900001);
  assert.equal(justBelowTen.verdictKey, 'no-deal');
  assert.equal(justBelowTen.discountText, '9,99%');
});

test('Giá cuối cùng cao hơn thị trường → Không phải deal dù giá sale gốc thấp hơn', () => {
  const result = app.evaluateDeal(450000, 470000, 890000, 60000, 0);
  assert.equal(result.finalPrice, 510000);
  assert.equal(result.savings, -40000);
  assert.equal(result.verdictKey, 'no-deal');
  assert.match(app.buildVerdictReason(result), /Giá cuối cùng 510\.000đ.*cao hơn.*470\.000đ/);
});

test('Thiếu phí ship/voucher hoặc giá trị âm → mặc định 0, tương thích dữ liệu cũ', () => {
  const legacy = app.evaluateDeal(600000, 1000000, 900000);
  assert.equal(legacy.shippingFee, 0);
  assert.equal(legacy.voucherDiscount, 0);
  assert.equal(legacy.finalPrice, 600000);
  assert.equal(legacy.verdictKey, 'true-deal');

  const negative = app.evaluateDeal(600000, 1000000, 900000, -50000, -100000);
  assert.equal(negative.shippingFee, 0);
  assert.equal(negative.voucherDiscount, 0);
  assert.equal(negative.finalPrice, 600000);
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

const warningNow = new Date(2026, 11, 20, 12, 0, 0);
const validBase = {
  shopeeUrl: 'https://shopee.vn/san-pham-i.1.2',
  productName: 'Sản phẩm thử',
  salePrice: 500000,
  shippingFee: 0,
  voucherDiscount: 0,
  strikePrice: 700000,
  marketPrice: 650000,
  marketSourceUrl: 'https://cellphones.com.vn/san-pham.html',
  marketSourceDate: '2026-12-19',
  unitsSold: 10
};

test('Thiếu link nguồn → cảnh báo missing-source', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: '' }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'missing-source'));
});

test('Link nguồn không hợp lệ → cảnh báo invalid-source', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'cellphones' }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'invalid-source'));
});

test('Nguồn là Shopee (shopee.vn, shp.ee) → cảnh báo shopee-source', () => {
  const shopee = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'https://shopee.vn/san-pham-i.1.2' }), warningNow);
  const short = app.getWarnings(Object.assign({}, validBase, { marketSourceUrl: 'https://shp.ee/abc123' }), warningNow);
  assert.ok(shopee.some((warning) => warning.code === 'shopee-source'));
  assert.ok(short.some((warning) => warning.code === 'shopee-source'));
  assert.equal(app.isShopeeHost('s.shopee.vn'), true);
  assert.equal(app.isShopeeHost('cellphones.com.vn'), false);
});

test('Giá thị trường > 3 lần giá sale → cảnh báo inflated-market', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketPrice: 1600000, strikePrice: 900000 }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'inflated-market'));
});

test('Cảnh báo giá tham chiếu cao dùng giá cuối cùng; giá cuối 0 không tạo cảnh báo chia cho 0', () => {
  const loweredByVoucher = app.getWarnings(Object.assign({}, validBase, {
    salePrice: 1000000,
    shippingFee: 0,
    voucherDiscount: 800000,
    marketPrice: 1600000,
    strikePrice: 2000000
  }), warningNow);
  assert.ok(loweredByVoucher.some((warning) => warning.code === 'inflated-market'));

  const zeroFinal = app.getWarnings(Object.assign({}, validBase, {
    salePrice: 300000,
    shippingFee: 0,
    voucherDiscount: 500000,
    marketPrice: 1000000,
    strikePrice: 1200000
  }), warningNow);
  assert.equal(zeroFinal.some((warning) => warning.code === 'inflated-market'), false);
});

test('Giá thị trường < 50% giá gạch ngang → cảnh báo low-market-vs-strike', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { salePrice: 450000, strikePrice: 1000000, marketPrice: 490000 }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'low-market-vs-strike'));
});

test('Giá gạch ngang thấp hơn giá sale → cảnh báo strike-below-sale', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { salePrice: 600000, strikePrice: 500000, marketPrice: 700000 }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'strike-below-sale'));
});

test('Dữ liệu hợp lệ ngoài Shopee → không có cảnh báo', () => {
  assert.deepEqual(app.getWarnings(validBase, warningNow), []);
});

test('Parse và định dạng ngày nguồn YYYY-MM-DD, từ chối ngày không tồn tại', () => {
  const parsed = app.parseDateOnly('2026-12-20');
  assert.ok(parsed);
  assert.equal(parsed.text, '2026-12-20');
  assert.equal(parsed.year, 2026);
  assert.equal(parsed.month, 12);
  assert.equal(parsed.day, 20);
  assert.equal(typeof parsed.dayNumber, 'number');
  assert.equal(app.parseDateOnly('2024-02-29') !== null, true);
  assert.equal(app.parseDateOnly('2025-02-29'), null);
  assert.equal(app.parseDateOnly('2026-02-30'), null);
  assert.equal(app.parseDateOnly('20/12/2026'), null);
  assert.equal(app.parseDateOnly('2026-12-20T00:00:00Z'), null);
  assert.equal(app.formatSourceDate('2026-12-20'), '20/12/2026');
  assert.equal(app.formatSourceDate('2026-02-30'), '');
  assert.equal(app.dateOnlyOffset(new Date(2026, 11, 20, 12, 0, 0), -3), '2026-12-17');
  assert.equal(app.dateOnlyOffset(new Date(2026, 0, 1, 12, 0, 0), -1), '2025-12-31');
});

test('Thiếu ngày nguồn → cảnh báo missing-source-date', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '' }), warningNow);
  assert.ok(warnings.some((warning) => warning.code === 'missing-source-date'));
});

test('Ngày nguồn sai định dạng hoặc không tồn tại → cảnh báo invalid-source-date', () => {
  const badFormat = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '20/12/2026' }), warningNow);
  const badCalendar = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '2026-02-30' }), warningNow);
  assert.ok(badFormat.some((warning) => warning.code === 'invalid-source-date'));
  assert.ok(badCalendar.some((warning) => warning.code === 'invalid-source-date'));
});

test('Nguồn đúng 3 ngày tuổi chưa cảnh báo; 4 ngày tuổi → cảnh báo stale-source-date', () => {
  const threeDays = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '2026-12-17' }), warningNow);
  assert.equal(threeDays.some((warning) => warning.code === 'stale-source-date'), false);

  const fourDays = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '2026-12-16' }), warningNow);
  const stale = fourDays.find((warning) => warning.code === 'stale-source-date');
  assert.ok(stale);
  assert.match(stale.title, /cũ hơn 3 ngày/);
  assert.match(stale.message, /4 ngày/);
});

test('Ngày nguồn tương lai không bị cảnh báo là cũ', () => {
  const warnings = app.getWarnings(Object.assign({}, validBase, { marketSourceDate: '2026-12-21' }), warningNow);
  assert.equal(warnings.some((warning) => warning.code === 'stale-source-date'), false);
});

console.log('5. Facebook composer: bài viết sạch link, bình luận có affiliate');

test('Demo 1: bài viết không chứa URL, bình luận chứa link Shopee', () => {
  const demo = app.DEMO_DEALS[0];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  const post = app.generatePostText(demo, evaluation);
  const comment = app.generateFirstComment(demo);
  assert.match(post, /LỖI GIÁ THẬT/);
  assert.match(post, /1\.690\.000đ/);
  assert.match(post, /Phí ship: \+30\.000đ/);
  assert.match(post, /Voucher: −120\.000đ/);
  assert.match(post, /Giá cuối cùng: 1\.600\.000đ/);
  assert.match(post, /2\.990\.000đ/);
  assert.match(post, /46,5%/);
  assert.match(post, /1\.390\.000đ/);
  assert.doesNotMatch(post, /43,5%|1\.300\.000đ/);
  assert.equal(app.containsUrl(post), false);
  assert.equal(/https?:\/\//i.test(post), false);
  assert.equal(/shopee\.vn|thegioididong|cellphones|gearvn/i.test(post), false);
  assert.match(comment, /https:\/\/shopee\.vn\/tai-nghe-bluetooth-chong-on-x1-pro-i\.123456789\.9876543210/);
  assert.equal(app.containsUrl(comment), true);
});

test('Demo 2: bài viết Giảm thường sạch link', () => {
  const demo = app.DEMO_DEALS[1];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  const post = app.generatePostText(demo, evaluation);
  assert.match(post, /GIẢM THƯỜNG/);
  assert.match(post, /Giá cuối cùng: 1\.135\.000đ/);
  assert.match(post, /23,8%/);
  assert.match(post, /355\.000đ/);
  assert.equal(app.containsUrl(post), false);
  assert.match(app.generateFirstComment(demo), /https:\/\/shopee\.vn\//);
});

test('Demo 3: bài viết cảnh báo Không phải deal, sạch link', () => {
  const demo = app.DEMO_DEALS[2];
  const evaluation = app.evaluateDeal(demo.salePrice, demo.marketPrice, demo.strikePrice, demo.shippingFee, demo.voucherDiscount);
  const post = app.generatePostText(demo, evaluation);
  assert.match(post, /KHÔNG PHẢI DEAL/);
  assert.match(post, /Giá cuối cùng: 515\.000đ/);
  assert.match(post, /-9,6%/);
  assert.match(post, /đắt hơn thị trường 45\.000đ/);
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
  const evaluation = app.evaluateDeal(dirty.salePrice, dirty.marketPrice, dirty.strikePrice, dirty.shippingFee, dirty.voucherDiscount);
  const post = app.generatePostText(dirty, evaluation);
  assert.equal(app.containsUrl(post), false);
  assert.match(post, /Tai nghe X1/);
  assert.equal(app.sanitizeProductName('Tai nghe X1 https://shopee.vn/abc?aff=123'), 'Tai nghe X1');
});

test('Thiếu link Shopee hợp lệ → bình luận đầu tiên rỗng', () => {
  assert.equal(app.generateFirstComment(Object.assign({}, validBase, { shopeeUrl: '' })), '');
  assert.equal(app.generateFirstComment(Object.assign({}, validBase, { shopeeUrl: 'shopee.vn/abc' })), '');
});

test('Bài viết dùng giá cuối cùng, nêu rõ voucher bị kẹp ở 0 và vẫn sạch link', () => {
  const deal = Object.assign({}, validBase, {
    salePrice: 300000,
    shippingFee: 50000,
    voucherDiscount: 500000,
    strikePrice: 700000,
    marketPrice: 1000000,
    unitsSold: 5
  });
  const evaluation = app.evaluateDeal(deal.salePrice, deal.marketPrice, deal.strikePrice, deal.shippingFee, deal.voucherDiscount);
  const post = app.generatePostText(deal, evaluation);
  assert.match(post, /Phí ship: \+50\.000đ/);
  assert.match(post, /Voucher: −500\.000đ/);
  assert.match(post, /Giá cuối cùng: 0đ/);
  assert.match(post, /Giảm thật: 100,0%/);
  assert.match(post, /không âm/);
  assert.equal(app.containsUrl(post), false);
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

test('Phí ship và voucher hợp lệ: bỏ trống/0 được chấp nhận, số âm hoặc không hữu hạn bị chặn', () => {
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { shippingFee: 0, voucherDiscount: 0 })), {});
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { shippingFee: 35000, voucherDiscount: 120000 })), {});

  const negative = app.validateData(Object.assign({}, validBase, { shippingFee: -1, voucherDiscount: -2 }));
  assert.match(negative.shippingFee, /không âm/);
  assert.match(negative.voucherDiscount, /không âm/);

  const invalid = app.validateData(Object.assign({}, validBase, { shippingFee: NaN, voucherDiscount: Infinity }));
  assert.ok(invalid.shippingFee);
  assert.ok(invalid.voucherDiscount);
});

test('Ngày nguồn bỏ trống hoặc hợp lệ được chấp nhận; ngày sai định dạng/không tồn tại bị chặn', () => {
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { marketSourceDate: '' })), {});
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { marketSourceDate: '2026-12-20' })), {});
  assert.deepEqual(app.validateData(Object.assign({}, validBase, { marketSourceDate: '   ' })), {});

  const badFormat = app.validateData(Object.assign({}, validBase, { marketSourceDate: '20/12/2026' }));
  assert.match(badFormat.marketSourceDate, /YYYY-MM-DD/);

  const badCalendar = app.validateData(Object.assign({}, validBase, { marketSourceDate: '2026-02-30' }));
  assert.match(badCalendar.marketSourceDate, /YYYY-MM-DD/);
});

test('URL chỉ chấp nhận http/https', () => {
  assert.ok(app.parseHttpUrl('https://shopee.vn/a'));
  assert.equal(app.parseHttpUrl('javascript:alert(1)'), null);
  assert.equal(app.parseHttpUrl('shopee.vn/a'), null);
  assert.equal(app.parseHttpUrl('https://localhost/a'), null);
});

console.log('8. Checklist xác minh và gating “Sẵn sàng đăng”');

const allChecked = {
  variantMatch: true,
  shippingChecked: true,
  voucherChecked: true,
  sourceDateChecked: true
};

test('Checklist mặc định có 4 mục đều chưa tích và chưa hoàn tất', () => {
  const checklist = app.defaultChecklist();
  assert.deepEqual(Object.keys(checklist), ['variantMatch', 'shippingChecked', 'voucherChecked', 'sourceDateChecked']);
  assert.equal(app.getChecklistCount(checklist), 0);
  assert.equal(app.isChecklistComplete(checklist), false);
  assert.equal(app.getRemainingChecklist(checklist).length, 4);
});

test('Checklist 3/4 chỉ ra đúng mục còn thiếu', () => {
  const checklist = Object.assign({}, allChecked, { sourceDateChecked: false });
  const remaining = app.getRemainingChecklist(checklist);
  assert.equal(app.getChecklistCount(checklist), 3);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].key, 'sourceDateChecked');
  assert.match(remaining[0].label, /ngày của nguồn giá/);
});

test('Chưa đủ 4 mục thì không thể đánh dấu sẵn sàng, kể cả persistedReady = true', () => {
  const checklist = Object.assign({}, allChecked, { voucherChecked: false });
  const state = app.getReadyState(checklist, {
    hasEvaluation: true,
    hasExisting: true,
    dirty: false,
    persistedReady: true
  });
  assert.equal(state.status, 'missing-items');
  assert.equal(state.complete, false);
  assert.equal(state.canMarkReady, false);
  assert.equal(state.isReady, false);
  assert.equal(state.remaining.length, 1);
  assert.equal(state.remaining[0].key, 'voucherChecked');
});

test('Đủ 4 mục nhưng chưa có giá để tính verdict thì vẫn chưa thể đánh dấu', () => {
  const state = app.getReadyState(allChecked, {
    hasEvaluation: false,
    hasExisting: true,
    dirty: false,
    persistedReady: false
  });
  assert.equal(state.status, 'no-deal');
  assert.equal(state.canMarkReady, false);
  assert.equal(state.isReady, false);
});

test('Đủ 4 mục + có verdict + đã lưu + chưa bấm đánh dấu → có thể đánh dấu nhưng chưa ready', () => {
  const state = app.getReadyState(allChecked, {
    hasEvaluation: true,
    hasExisting: true,
    dirty: false,
    persistedReady: false
  });
  assert.equal(state.status, 'can-mark');
  assert.equal(state.canMarkReady, true);
  assert.equal(state.isReady, false);
  assert.equal(state.buttonMode, 'mark');
});

test('Đủ 4 mục + đã lưu + persistedReady + không sửa giá → Sẵn sàng đăng', () => {
  const state = app.getReadyState(allChecked, {
    hasEvaluation: true,
    hasExisting: true,
    dirty: false,
    persistedReady: true
  });
  assert.equal(state.status, 'ready');
  assert.equal(state.canMarkReady, true);
  assert.equal(state.isReady, true);
  assert.equal(state.buttonMode, 'unmark');
});

test('Sửa giá sau khi đã đánh dấu → cần lưu lại và đánh dấu lại, không còn ready tạm thời', () => {
  const state = app.getReadyState(allChecked, {
    hasEvaluation: true,
    hasExisting: true,
    dirty: true,
    persistedReady: true
  });
  assert.equal(state.status, 'needs-save');
  assert.equal(state.isReady, false);
  assert.equal(state.canMarkReady, true);
  assert.equal(state.buttonMode, 'save-and-mark');
});

test('Deal chưa lưu vào lịch sử không thể ở trạng thái ready dù checklist đủ', () => {
  const state = app.getReadyState(allChecked, {
    hasEvaluation: true,
    hasExisting: false,
    dirty: true,
    persistedReady: true
  });
  assert.equal(state.status, 'can-mark');
  assert.equal(state.isReady, false);
  assert.equal(state.canMarkReady, true);
});

test('validateChecklist từ chối kiểu dữ liệu sai và sanitizeChecklist an toàn với dữ liệu cũ', () => {
  const badObject = app.validateChecklist('không phải object');
  const badValue = app.validateChecklist({ variantMatch: 'yes' });
  assert.equal(badObject.ok, false);
  assert.match(badObject.error, /checklist/);
  assert.equal(badValue.ok, false);
  assert.match(badValue.error, /checklist\.variantMatch/);
  assert.deepEqual(app.sanitizeChecklist({ shippingChecked: 1 }), {
    variantMatch: false,
    shippingChecked: true,
    voucherChecked: false,
    sourceDateChecked: false
  });
});

console.log('9. Xuất JSON lịch sử');

const exportNow = Date.UTC(2026, 11, 19, 8, 30, 0);

function demoEntry(index, overrides) {
  const demo = app.DEMO_DEALS[index];
  return Object.assign({
    id: demo.id,
    isDemo: true,
    productName: demo.productName,
    shopeeUrl: demo.shopeeUrl,
    salePrice: demo.salePrice,
    shippingFee: demo.shippingFee,
    voucherDiscount: demo.voucherDiscount,
    strikePrice: demo.strikePrice,
    marketPrice: demo.marketPrice,
    marketSourceUrl: demo.marketSourceUrl,
    marketSourceDate: demo.marketSourceDate,
    unitsSold: demo.unitsSold,
    createdAt: 1700000000000 + index * 1000,
    updatedAt: 1700000000000 + index * 1000,
    checkCount: 1,
    lastCheck: null,
    checklist: app.defaultChecklist(),
    readyToPost: false
  }, overrides || {});
}

test('buildExportPayload tạo object có app, version, exportedAt và entries đầy đủ checklist', () => {
  const history = [
    demoEntry(0, { checklist: allChecked, readyToPost: true }),
    demoEntry(1)
  ];
  const payload = app.buildExportPayload(history, exportNow);
  assert.equal(payload.app, 'DealCheck VN');
  assert.equal(payload.version, 3);
  assert.equal(payload.exportedAt, new Date(exportNow).toISOString());
  assert.equal(payload.entries.length, 2);
  assert.equal(payload.entries[0].shippingFee, 30000);
  assert.equal(payload.entries[0].voucherDiscount, 120000);
  assert.equal(payload.entries[0].marketSourceDate, app.DEMO_DEALS[0].marketSourceDate);
  assert.equal(payload.entries[0].isDemo, true);
  assert.deepEqual(payload.entries[0].checklist, allChecked);
  assert.equal(payload.entries[0].readyToPost, true);
  assert.equal(payload.entries[1].readyToPost, false);
  assert.deepEqual(payload.entries[1].checklist, app.defaultChecklist());
});

test('exportFileName tạo tên file theo ngày', () => {
  assert.equal(app.exportFileName(new Date(2026, 11, 19, 12, 0, 0)), 'dealcheck-vn-history-2026-12-19.json');
});

test('Xuất rồi nhập lại đúng file → không thêm duplicate, giữ nguyên checklist và nhãn demo', () => {
  const original = [
    demoEntry(0, { checklist: allChecked, readyToPost: true }),
    demoEntry(1)
  ];
  const json = JSON.stringify(app.buildExportPayload(original, exportNow));
  const parsed = app.parseImportJson(json, exportNow + 5000);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rawCount, 2);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].isDemo, true);
  assert.equal(parsed.entries[0].shippingFee, 30000);
  assert.equal(parsed.entries[0].voucherDiscount, 120000);
  assert.equal(parsed.entries[0].marketSourceDate, app.DEMO_DEALS[0].marketSourceDate);
  assert.deepEqual(parsed.entries[0].checklist, allChecked);
  assert.equal(parsed.entries[0].readyToPost, true);

  const merged = app.mergeImportedHistory(original, parsed.entries);
  assert.equal(merged.added, 0);
  assert.equal(merged.duplicates, 2);
  assert.equal(merged.history.length, 2);
  assert.equal(merged.history.every((entry) => entry.isDemo === true), true);
});

console.log('10. Nhập JSON: validate, báo lỗi và merge');

test('File không phải JSON → báo lỗi rõ ràng', () => {
  const parsed = app.parseImportJson('{không phải json', exportNow);
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /không phải JSON hợp lệ/i);
});

test('File rỗng hoặc sai cấu trúc gốc → báo lỗi rõ ràng', () => {
  assert.equal(app.parseImportJson('', exportNow).ok, false);
  assert.match(app.parseImportJson('', exportNow).error, /File rỗng/);
  const wrongRoot = app.parseImportJson(JSON.stringify({ hello: 'world' }), exportNow);
  assert.equal(wrongRoot.ok, false);
  assert.match(wrongRoot.error, /entries/);
  const wrongEntries = app.parseImportJson(JSON.stringify({ version: 1, entries: 'sai' }), exportNow);
  assert.equal(wrongEntries.ok, false);
  assert.match(wrongEntries.error, /entries/);
});

test('Phiên bản file mới hơn phiên bản app → từ chối nhập', () => {
  const parsed = app.parseImportJson(JSON.stringify({ version: 99, entries: [] }), exportNow);
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /phiên bản mới hơn/i);
});

test('Entry thiếu tên sản phẩm → lỗi nêu rõ deal #1 và productName', () => {
  const entry = Object.assign({}, demoEntry(0), { productName: '   ' });
  const parsed = app.parseImportJson(JSON.stringify({ version: 1, entries: [entry] }), exportNow);
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /deal #1/);
  assert.match(parsed.error, /productName/);
});

test('Entry thứ 2 có giá sale không hợp lệ → từ chối toàn file và nêu deal #2', () => {
  const good = demoEntry(0);
  const bad = Object.assign({}, demoEntry(1), { salePrice: 0 });
  const parsed = app.parseImportJson(JSON.stringify({ version: 1, entries: [good, bad] }), exportNow);
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /deal #2/);
  assert.match(parsed.error, /salePrice/);
});

test('Entry có giá là chuỗi, URL Shopee sai hoặc unitsSold âm → đều bị từ chối', () => {
  const badPrice = app.validateImportEntry(Object.assign({}, demoEntry(0), { marketPrice: '2990000' }), 0, exportNow);
  const badUrl = app.validateImportEntry(Object.assign({}, demoEntry(0), { shopeeUrl: 'shopee.vn/abc' }), 0, exportNow);
  const badUnits = app.validateImportEntry(Object.assign({}, demoEntry(0), { unitsSold: -1 }), 0, exportNow);
  assert.equal(badPrice.ok, false);
  assert.match(badPrice.error, /marketPrice/);
  assert.equal(badUrl.ok, false);
  assert.match(badUrl.error, /shopeeUrl/);
  assert.equal(badUnits.ok, false);
  assert.match(badUnits.error, /unitsSold/);
});

test('Checklist sai kiểu hoặc readyToPost sai kiểu → bị từ chối', () => {
  const badChecklist = app.validateImportEntry(Object.assign({}, demoEntry(0), {
    checklist: { variantMatch: 'true' }
  }), 0, exportNow);
  const badReady = app.validateImportEntry(Object.assign({}, demoEntry(0), {
    readyToPost: 'yes'
  }), 0, exportNow);
  assert.equal(badChecklist.ok, false);
  assert.match(badChecklist.error, /checklist\.variantMatch/);
  assert.equal(badReady.ok, false);
  assert.match(badReady.error, /readyToPost/);
});

test('readyToPost = true nhưng checklist chưa đủ 4 mục bị hạ về false khi nhập', () => {
  const entry = demoEntry(0, {
    checklist: Object.assign({}, allChecked, { shippingChecked: false }),
    readyToPost: true
  });
  const parsed = app.validateImportEntry(entry, 0, exportNow);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.entry.readyToPost, false);
  assert.equal(parsed.entry.checklist.shippingChecked, false);
});

test('Nhập mảng entry thô được chấp nhận; trường tùy chọn có mặc định an toàn', () => {
  const raw = {
    productName: 'Deal tối giản',
    shopeeUrl: 'https://shopee.vn/deal-toi-gian-i.1.2',
    salePrice: 100000,
    strikePrice: 200000,
    marketPrice: 250000
  };
  const parsed = app.parseImportJson(JSON.stringify([raw]), exportNow);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].isDemo, false);
  assert.equal(parsed.entries[0].unitsSold, 0);
  assert.equal(parsed.entries[0].shippingFee, 0);
  assert.equal(parsed.entries[0].voucherDiscount, 0);
  assert.equal(parsed.entries[0].marketSourceUrl, '');
  assert.equal(parsed.entries[0].marketSourceDate, '');
  assert.equal(parsed.entries[0].checkCount, 1);
  assert.deepEqual(parsed.entries[0].checklist, app.defaultChecklist());
  assert.equal(parsed.entries[0].readyToPost, false);
  assert.match(parsed.entries[0].id, /^deal-/);
});

test('File JSON version 1 cũ thiếu phí ship/voucher/ngày nguồn vẫn nhập được với mặc định an toàn', () => {
  const oldEntry = Object.assign({}, demoEntry(0), {
    shippingFee: undefined,
    voucherDiscount: undefined,
    marketSourceDate: undefined
  });
  const parsed = app.parseImportJson(JSON.stringify({ version: 1, entries: [oldEntry] }), exportNow);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].shippingFee, 0);
  assert.equal(parsed.entries[0].voucherDiscount, 0);
  assert.equal(parsed.entries[0].marketSourceDate, '');
  const result = app.evaluateDeal(
    parsed.entries[0].salePrice,
    parsed.entries[0].marketPrice,
    parsed.entries[0].strikePrice,
    parsed.entries[0].shippingFee,
    parsed.entries[0].voucherDiscount
  );
  assert.equal(result.finalPrice, 1690000);
});

test('Ngày nguồn sai kiểu/định dạng trong file nhập → từ chối toàn file, nêu deal #N và tên trường', () => {
  const badType = app.validateImportEntry(Object.assign({}, demoEntry(0), { marketSourceDate: 20261220 }), 0, exportNow);
  const badDate = app.validateImportEntry(Object.assign({}, demoEntry(1), { marketSourceDate: '2026-02-30' }), 1, exportNow);
  assert.equal(badType.ok, false);
  assert.match(badType.error, /marketSourceDate/);
  assert.equal(badDate.ok, false);
  assert.match(badDate.error, /marketSourceDate/);

  const file = app.parseImportJson(JSON.stringify({
    version: 3,
    entries: [demoEntry(0), Object.assign({}, demoEntry(1), { marketSourceDate: '20/12/2026' })]
  }), exportNow);
  assert.equal(file.ok, false);
  assert.match(file.error, /deal #2/);
  assert.match(file.error, /marketSourceDate/);
});

test('Phí ship/voucher sai kiểu hoặc âm → từ chối toàn file và nêu đúng trường, deal #N', () => {
  const badShipping = app.validateImportEntry(Object.assign({}, demoEntry(0), { shippingFee: '30000' }), 0, exportNow);
  const badVoucher = app.validateImportEntry(Object.assign({}, demoEntry(1), { voucherDiscount: -1 }), 1, exportNow);
  assert.equal(badShipping.ok, false);
  assert.match(badShipping.error, /shippingFee/);
  assert.equal(badVoucher.ok, false);
  assert.match(badVoucher.error, /voucherDiscount/);

  const file = app.parseImportJson(JSON.stringify({
    version: 2,
    entries: [demoEntry(0), Object.assign({}, demoEntry(1), { shippingFee: '25000' })]
  }), exportNow);
  assert.equal(file.ok, false);
  assert.match(file.error, /deal #2/);
  assert.match(file.error, /shippingFee/);
});

test('Voucher lớn hơn giá sale + phí ship vẫn nhập được; tính giá cuối cùng kẹp 0', () => {
  const raw = Object.assign({}, demoEntry(0), {
    salePrice: 300000,
    shippingFee: 50000,
    voucherDiscount: 500000
  });
  const parsed = app.validateImportEntry(raw, 0, exportNow);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.entry.shippingFee, 50000);
  assert.equal(parsed.entry.voucherDiscount, 500000);
  const result = app.evaluateDeal(
    parsed.entry.salePrice,
    parsed.entry.marketPrice,
    parsed.entry.strikePrice,
    parsed.entry.shippingFee,
    parsed.entry.voucherDiscount
  );
  assert.equal(result.finalPrice, 0);
  assert.equal(result.voucherCapped, true);
});

test('Hai deal khác phí ship hoặc voucher không bị merge coi là trùng nội dung', () => {
  const base = demoEntry(0);
  const differentShipping = Object.assign({}, base, { shippingFee: 45000 });
  const differentVoucher = Object.assign({}, base, { voucherDiscount: 150000 });
  assert.notEqual(app.entrySignature(base), app.entrySignature(differentShipping));
  assert.notEqual(app.entrySignature(base), app.entrySignature(differentVoucher));

  const merged = app.mergeImportedHistory([base], [differentShipping, differentVoucher]);
  assert.equal(merged.added, 2);
  assert.equal(merged.duplicates, 0);
  assert.equal(merged.history.length, 3);
});

test('Hai deal khác ngày nguồn không bị merge coi là trùng nội dung', () => {
  const base = demoEntry(0);
  const differentDate = Object.assign({}, base, { marketSourceDate: '2026-12-15' });
  assert.notEqual(app.entrySignature(base), app.entrySignature(differentDate));

  const merged = app.mergeImportedHistory([base], [differentDate]);
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 0);
  assert.equal(merged.history.length, 2);
});

test('Merge bỏ qua entry trùng nội dung dù khác id và không nhân đôi lịch sử', () => {
  const existing = [demoEntry(0), demoEntry(1)];
  const duplicateDifferentId = Object.assign({}, demoEntry(0), { id: 'id-khac-hoan-toan' });
  const merged = app.mergeImportedHistory(existing, [duplicateDifferentId]);
  assert.equal(merged.added, 0);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.history.length, 2);
  assert.equal(merged.history.some((entry) => entry.id === 'demo-1'), true);
  assert.equal(merged.history.some((entry) => entry.id === 'id-khac-hoan-toan'), false);
});

test('Merge thêm deal mới, bỏ qua deal trùng và giữ nhãn demo cho entry demo nhập vào', () => {
  const importedDemo = demoEntry(2);
  const importedNew = {
    id: 'deal-moi-1',
    isDemo: false,
    productName: 'Deal mới cần nhập',
    shopeeUrl: 'https://shopee.vn/deal-moi-i.9.9',
    salePrice: 300000,
    strikePrice: 500000,
    marketPrice: 450000,
    marketSourceUrl: 'https://cellphones.com.vn/deal-moi.html',
    unitsSold: 12,
    createdAt: exportNow,
    updatedAt: exportNow,
    checkCount: 1,
    lastCheck: null,
    checklist: { variantMatch: true, shippingChecked: true, voucherChecked: false, sourceDateChecked: false },
    readyToPost: false
  };
  const merged = app.mergeImportedHistory([demoEntry(0), demoEntry(1)], [demoEntry(0), importedDemo, importedNew, importedNew]);
  assert.equal(merged.added, 2);
  assert.equal(merged.duplicates, 2);
  assert.equal(merged.history.length, 4);
  const addedDemo = merged.history.find((entry) => entry.id === 'demo-3');
  assert.ok(addedDemo);
  assert.equal(addedDemo.isDemo, true);
  const addedNew = merged.history.find((entry) => entry.id === 'deal-moi-1');
  assert.ok(addedNew);
  assert.equal(addedNew.isDemo, false);
  assert.equal(addedNew.checklist.shippingChecked, true);
});

test('Nhập cùng một file lần 2 không thêm duplicate', () => {
  const fileEntries = [demoEntry(2)];
  const first = app.mergeImportedHistory([demoEntry(0), demoEntry(1)], fileEntries);
  assert.equal(first.added, 1);
  const second = app.mergeImportedHistory(first.history, fileEntries);
  assert.equal(second.added, 0);
  assert.equal(second.duplicates, 1);
  assert.equal(second.history.length, 3);
});

test('Trùng id nhưng khác nội dung → thêm entry mới với id mới, không ghi đè entry cũ', () => {
  const existing = [demoEntry(0)];
  const differentContent = demoEntry(0, { productName: 'Phiên bản khác', salePrice: 1500000 });
  const merged = app.mergeImportedHistory(existing, [differentContent]);
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicates, 0);
  assert.equal(merged.history.length, 2);
  assert.equal(new Set(merged.history.map((entry) => entry.id)).size, 2);
  assert.equal(merged.history.some((entry) => entry.productName === 'Phiên bản khác' && entry.isDemo === true), true);
  assert.equal(merged.history.some((entry) => entry.id === 'demo-1' && entry.productName === app.DEMO_DEALS[0].productName), true);
});

test('Entry trùng nhưng bản nhập đã ready → cập nhật cờ ready cho entry hiện có', () => {
  const existing = [demoEntry(0, { checklist: allChecked, readyToPost: false })];
  const imported = [demoEntry(0, { checklist: allChecked, readyToPost: true })];
  const merged = app.mergeImportedHistory(existing, imported);
  assert.equal(merged.added, 0);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.history[0].readyToPost, true);
  assert.equal(existing[0].readyToPost, false);
});

test('Merge sắp xếp theo updatedAt mới nhất trước', () => {
  const older = demoEntry(0, { id: 'older', productName: 'Deal cũ', updatedAt: 1000 });
  const newer = demoEntry(1, { id: 'newer', productName: 'Deal mới', updatedAt: 5000 });
  const merged = app.mergeImportedHistory([older], [newer]);
  assert.equal(merged.history[0].id, 'newer');
  assert.equal(merged.history[1].id, 'older');
});

console.log('11. Bản build một file offline');

test('dealcheck-single.html tồn tại và khớp chính xác với nguồn hiện tại', () => {
  assert.equal(fs.existsSync(singleBuild.SINGLE_FILE), true);
  const onDisk = fs.readFileSync(singleBuild.SINGLE_FILE, 'utf8');
  assert.equal(onDisk, singleBuild.renderSingleHtml());
});

test('Bản một file nhúng CSS/JS inline, không còn tham chiếu styles.css hoặc app.js', () => {
  const single = fs.readFileSync(singleBuild.SINGLE_FILE, 'utf8');
  assert.match(single, /<style>[\s\S]*\.price-breakdown[\s\S]*<\/style>/);
  assert.match(single, /<script>[\s\S]*function evaluateDeal[\s\S]*<\/script>/);
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(single), false);
  assert.equal(/<script[^>]+src=/i.test(single), false);
  assert.equal(/href=["']styles\.css["']/i.test(single), false);
  assert.equal(/src=["']app\.js["']/i.test(single), false);
});

test('Bản một file chứa trường ngày nguồn và logic cảnh báo nguồn cũ', () => {
  const single = fs.readFileSync(singleBuild.SINGLE_FILE, 'utf8');
  assert.match(single, /id="marketSourceDate"/);
  assert.match(single, /stale-source-date/);
  assert.match(single, /SOURCE_STALE_DAYS = 3/);
  assert.match(single, /Ngày nguồn giá thị trường/);
});

console.log('\nTất cả ' + passed + ' kiểm tra đã PASS.\n');
