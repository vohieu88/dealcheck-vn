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
    strikePrice: demo.strikePrice,
    marketPrice: demo.marketPrice,
    marketSourceUrl: demo.marketSourceUrl,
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
  assert.equal(payload.version, 1);
  assert.equal(payload.exportedAt, new Date(exportNow).toISOString());
  assert.equal(payload.entries.length, 2);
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
  assert.equal(parsed.entries[0].marketSourceUrl, '');
  assert.equal(parsed.entries[0].checkCount, 1);
  assert.deepEqual(parsed.entries[0].checklist, app.defaultChecklist());
  assert.equal(parsed.entries[0].readyToPost, false);
  assert.match(parsed.entries[0].id, /^deal-/);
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

console.log('\nTất cả ' + passed + ' kiểm tra đã PASS.\n');
