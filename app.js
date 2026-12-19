/* ==========================================================================
   DealCheck VN — Kiểm tra deal lỗi giá Shopee
   Plain JavaScript, no dependencies, no build step, no network calls.

   Quy tắc bất biến:
   - Không scrape Shopee, không tự đọc giá, không bịa giá.
   - Mọi giá đều do người dùng tự nhập.
   - Giá thị trường phải đến từ nguồn ngoài Shopee.
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'dealcheck-vn:history:v1';
  const SEED_KEY = 'dealcheck-vn:demo-seeded:v1';

  const VERDICT_META = Object.freeze({
    'true-deal': {
      label: 'Lỗi giá thật',
      tone: 'true',
      icon: 'bolt',
      rule: '≥ 40%'
    },
    'normal': {
      label: 'Giảm thường',
      tone: 'normal',
      icon: 'check',
      rule: '10% đến dưới 40%'
    },
    'no-deal': {
      label: 'Không phải deal',
      tone: 'bad',
      icon: 'alert',
      rule: '< 10% hoặc cao hơn giá thị trường'
    }
  });

  // Khung giờ gợi ý đăng bài, tính theo giờ máy của người dùng.
  const GOLDEN_WINDOWS = Object.freeze([
    Object.freeze({ id: 'lunch', name: 'Trưa', start: 11 * 60 + 30, end: 13 * 60 }),
    Object.freeze({ id: 'evening', name: 'Tối', start: 20 * 60, end: 22 * 60 + 30 })
  ]);

  const DEMO_AGE_MS = Object.freeze([
    38 * 60 * 1000,
    (3 * 60 + 12) * 60 * 1000,
    26 * 60 * 60 * 1000
  ]);

  // Dữ liệu demo được ghi rõ là "Dữ liệu demo" trong UI.
  // Giá và link chỉ mang tính minh họa, không phải báo giá trực tiếp.
  const DEMO_DEALS = Object.freeze([
    Object.freeze({
      id: 'demo-1',
      isDemo: true,
      productName: 'Tai nghe Bluetooth chống ồn X1 Pro',
      shopeeUrl: 'https://shopee.vn/tai-nghe-bluetooth-chong-on-x1-pro-i.123456789.9876543210',
      salePrice: 1690000,
      strikePrice: 2490000,
      marketPrice: 2990000,
      marketSourceUrl: 'https://www.thegioididong.com/tai-nghe/tai-nghe-bluetooth',
      unitsSold: 128
    }),
    Object.freeze({
      id: 'demo-2',
      isDemo: true,
      productName: 'Nồi chiên không dầu 5.5L nồi đơn',
      shopeeUrl: 'https://shopee.vn/noi-chien-khong-dau-5-5l-i.234567891.8765432109',
      salePrice: 1190000,
      strikePrice: 1590000,
      marketPrice: 1490000,
      marketSourceUrl: 'https://cellphones.com.vn/noi-chien-khong-dau.html',
      unitsSold: 86
    }),
    Object.freeze({
      id: 'demo-3',
      isDemo: true,
      productName: 'Sạc dự phòng 20.000mAh sạc nhanh 22.5W',
      shopeeUrl: 'https://shopee.vn/sac-du-phong-20000mah-22-5w-i.345678912.7654321098',
      salePrice: 520000,
      strikePrice: 890000,
      marketPrice: 470000,
      marketSourceUrl: 'https://gearvn.com/pin-sac-du-phong',
      unitsSold: 214
    })
  ]);

  const DEMO_IDS = new Set(DEMO_DEALS.map(function (deal) { return deal.id; }));

  const SOURCE_LABELS = Object.freeze({
    'thegioididong.com': 'Thế Giới Di động',
    'cellphones.com.vn': 'CellphoneS',
    'gearvn.com': 'GearVN',
    'fptshop.com.vn': 'FPT Shop',
    'nguyenkim.com': 'Nguyễn Kim',
    'dienmayxanh.com': 'Điện Máy Xanh'
  });

  const FIELD_ORDER = Object.freeze([
    { key: 'shopeeUrl', inputId: 'shopeeUrl', errId: 'err-shopeeUrl' },
    { key: 'productName', inputId: 'productName', errId: 'err-productName' },
    { key: 'salePrice', inputId: 'salePrice', errId: 'err-salePrice' },
    { key: 'strikePrice', inputId: 'strikePrice', errId: 'err-strikePrice' },
    { key: 'marketPrice', inputId: 'marketPrice', errId: 'err-marketPrice' },
    { key: 'unitsSold', inputId: 'unitsSold', errId: 'err-unitsSold' }
  ]);

  const HISTORY_FILTERS = Object.freeze([
    { key: 'all', label: 'Tất cả' },
    { key: 'true-deal', label: 'Lỗi giá thật', tone: 'true' },
    { key: 'normal', label: 'Giảm thường', tone: 'normal' },
    { key: 'no-deal', label: 'Không phải deal', tone: 'bad' }
  ]);

  const ICON_PATHS = Object.freeze({
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    alert: '<path d="m10.3 3.9-8.1 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8.1-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    external: '<path d="M14 3h7v7"/><path d="M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    box: '<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    shieldCheck: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    receipt: '<path d="M4 3h16v18l-3-2-3 2-2-2-2 2-3-2-3 2V3Z"/><path d="M8 8h8M8 12h5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'
  });

  function icon(name, size) {
    const px = size || 16;
    return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>';
  }

  /* ------------------------------------------------------------------------
     Pure utilities
     ------------------------------------------------------------------------ */

  function toNumber(value) {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : 0;
    }
    if (value === null || value === undefined) {
      return 0;
    }
    const digits = String(value).replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  }

  function formatVndNumber(value) {
    const number = Math.round(Number(value) || 0);
    const sign = number < 0 ? '-' : '';
    return sign + String(Math.abs(number)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatVnd(value) {
    return formatVndNumber(value) + 'đ';
  }

  function formatPercent(value, digits) {
    const places = typeof digits === 'number' ? digits : 1;
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return (0).toFixed(places).replace('.', ',') + '%';
    }
    const rounded = Number(number.toFixed(places));
    const safe = Object.is(rounded, -0) ? 0 : rounded;
    return safe.toFixed(places).replace('.', ',') + '%';
  }

  // Tránh hiển thị "40,0%" cho một deal 39,999% (vẫn là Giảm thường)
  // hoặc "10,0%" cho một deal 9,999% (vẫn là Không phải deal).
  function formatDiscountPercent(value, verdictKey) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return '0,0%';
    }
    const rounded = Number(number.toFixed(1));
    if (verdictKey === 'normal' && rounded >= 40) {
      return (Math.floor(number * 100) / 100).toFixed(2).replace('.', ',') + '%';
    }
    if (verdictKey === 'no-deal' && number >= 0 && rounded >= 10) {
      return (Math.floor(number * 100) / 100).toFixed(2).replace('.', ',') + '%';
    }
    return formatPercent(number, 1);
  }

  function formatMultiplier(value) {
    return Number(value).toFixed(1).replace('.', ',');
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character];
    });
  }

  function truncate(value, maxLength) {
    const text = String(value || '').trim();
    if (text.length <= maxLength) {
      return text;
    }
    return text.slice(0, Math.max(0, maxLength - 1)).trimEnd() + '…';
  }

  function createId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return 'deal-' + global.crypto.randomUUID();
    }
    return 'deal-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function parseHttpUrl(value) {
    if (typeof value !== 'string') {
      return null;
    }
    const raw = value.trim();
    if (!/^https?:\/\//i.test(raw)) {
      return null;
    }
    try {
      const url = new URL(raw);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return null;
      }
      if (!url.hostname || url.hostname.indexOf('.') === -1) {
        return null;
      }
      return url;
    } catch (error) {
      return null;
    }
  }

  function isShopeeHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
    if (host === 'shp.ee' || host.endsWith('.shp.ee')) {
      return true;
    }
    return /(^|\.)shopee\.(vn|com|com\.vn|sg|co\.id|com\.my|co\.th|ph|tw|shop)$/.test(host);
  }

  function getDomain(urlOrString) {
    const url = urlOrString instanceof URL ? urlOrString : parseHttpUrl(String(urlOrString || ''));
    if (!url) {
      return '';
    }
    return url.hostname.toLowerCase().replace(/^www\./, '');
  }

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    return pad2(date.getDate()) + '/' + pad2(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  function formatExactDate(timestamp) {
    const date = new Date(timestamp);
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ' · ' + formatDate(timestamp);
  }

  function relativeTime(timestamp, now) {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts)) {
      return '';
    }
    const reference = typeof now === 'number' ? now : Date.now();
    const diff = Math.max(0, reference - ts);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) {
      return 'Vừa xong';
    }
    if (minutes < 60) {
      return minutes + ' phút trước';
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return hours + ' giờ trước';
    }
    if (hours < 48) {
      return 'Hôm qua';
    }
    const days = Math.floor(hours / 24);
    if (days < 8) {
      return days + ' ngày trước';
    }
    return formatDate(ts);
  }

  /* ------------------------------------------------------------------------
     Verdict math
     ------------------------------------------------------------------------ */

  function evaluateDeal(salePrice, marketPrice, strikePrice) {
    const sale = toNumber(salePrice);
    const market = toNumber(marketPrice);
    const strike = toNumber(strikePrice);

    if (!(sale > 0) || !(market > 0)) {
      return null;
    }

    const savings = market - sale;
    const trueDiscount = (savings / market) * 100;
    let verdictKey;

    // Dùng so sánh nhân để tránh sai số dấu phẩy động ở đúng ngưỡng 10% / 40%.
    if (sale > market) {
      verdictKey = 'no-deal';
    } else if (savings * 100 >= market * 40) {
      verdictKey = 'true-deal';
    } else if (savings * 100 >= market * 10) {
      verdictKey = 'normal';
    } else {
      verdictKey = 'no-deal';
    }

    const meta = VERDICT_META[verdictKey];
    const claimedDiscount = strike > 0 ? ((strike - sale) / strike) * 100 : null;

    return {
      salePrice: sale,
      marketPrice: market,
      strikePrice: strike > 0 ? strike : 0,
      savings: savings,
      trueDiscount: trueDiscount,
      claimedDiscount: claimedDiscount,
      verdictKey: verdictKey,
      verdictLabel: meta.label,
      tone: meta.tone,
      discountText: formatDiscountPercent(trueDiscount, verdictKey)
    };
  }

  function buildVerdictReason(result) {
    if (!result) {
      return '';
    }
    if (result.verdictKey === 'true-deal') {
      return 'Giảm thật ' + result.discountText + ' (≥ 40%) → Lỗi giá thật. Giá sale thấp hơn giá thị trường ' + formatVnd(result.savings) + '.';
    }
    if (result.verdictKey === 'normal') {
      return 'Giảm thật ' + result.discountText + ' (từ 10% đến dưới 40%) → Giảm thường. Giá sale thấp hơn giá thị trường ' + formatVnd(result.savings) + '.';
    }
    if (result.savings < 0) {
      return 'Giá sale ' + formatVnd(result.salePrice) + ' cao hơn giá thị trường ' + formatVnd(result.marketPrice) + ' (' + formatVnd(Math.abs(result.savings)) + ') → Không phải deal. Mức giảm thật là ' + result.discountText + '.';
    }
    return 'Giảm thật ' + result.discountText + ' (< 10%) → Không phải deal. Mức tiết kiệm chỉ ' + formatVnd(result.savings) + '.';
  }

  /* ------------------------------------------------------------------------
     Warnings: missing source + unreliable reference price heuristics
     ------------------------------------------------------------------------ */

  function getWarnings(data) {
    const warnings = [];
    const sourceRaw = String((data && data.marketSourceUrl) || '').trim();
    const sourceUrl = parseHttpUrl(sourceRaw);

    if (!sourceRaw) {
      warnings.push({
        code: 'missing-source',
        title: 'Thiếu link nguồn thị trường',
        message: 'Chưa có nguồn ngoài Shopee để đối chiếu. Hãy dán link trang bán lẻ đang niêm yết giá tham chiếu.'
      });
    } else if (!sourceUrl) {
      warnings.push({
        code: 'invalid-source',
        title: 'Link nguồn không hợp lệ',
        message: 'Cần URL bắt đầu bằng http:// hoặc https:// để có thể đối chiếu.'
      });
    } else if (isShopeeHost(sourceUrl.hostname)) {
      warnings.push({
        code: 'shopee-source',
        title: 'Nguồn tham chiếu đang là Shopee',
        message: 'Hãy dùng một trang bán lẻ ngoài Shopee để tránh lấy giá gạch ngang làm giá thị trường.'
      });
    }

    const sale = toNumber(data && data.salePrice);
    const market = toNumber(data && data.marketPrice);
    const strike = toNumber(data && data.strikePrice);

    if (sale > 0 && market > 0) {
      if (market > sale * 3) {
        warnings.push({
          code: 'inflated-market',
          title: 'Giá tham chiếu cao bất thường',
          message: 'Giá thị trường đang gấp ' + formatMultiplier(market / sale) + ' lần giá sale. Có thể giá bị thổi hoặc nhập sai đơn vị — hãy kiểm tra lại nguồn.'
        });
      }

      if (strike > 0 && market < strike * 0.5) {
        warnings.push({
          code: 'low-market-vs-strike',
          title: 'Giá tham chiếu thấp hơn 50% giá gạch ngang',
          message: 'Giá thị trường chỉ bằng ' + Math.round((market / strike) * 100) + '% giá gạch ngang. Có thể giá gạch ngang bị thổi hoặc giá thị trường nhập sai.'
        });
      }

      if (strike > 0 && strike < sale) {
        warnings.push({
          code: 'strike-below-sale',
          title: 'Giá gạch ngang thấp hơn giá sale',
          message: 'Giá gạch ngang không hợp lệ để tính mức giảm. Kiểm tra lại hai con số này.'
        });
      }
    }

    return warnings;
  }

  /* ------------------------------------------------------------------------
     Golden-hour hint
     ------------------------------------------------------------------------ */

  function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  }

  function formatClock(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function formatMinutes(totalMinutes) {
    const minutes = Math.round(totalMinutes);
    return pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
  }

  function windowRange(windowDef) {
    return formatMinutes(windowDef.start) + '–' + formatMinutes(windowDef.end);
  }

  function formatDuration(minutes) {
    const total = Math.max(0, Math.ceil(minutes));
    const hours = Math.floor(total / 60);
    const mins = total % 60;
    if (hours > 0 && mins > 0) {
      return hours + ' giờ ' + mins + ' phút';
    }
    if (hours > 0) {
      return hours + ' giờ';
    }
    return mins + ' phút';
  }

  function getGoldenHourHint(date) {
    const now = date instanceof Date ? date : new Date(date || Date.now());
    const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
    const minutes = minutesOfDay(safeNow);
    const clock = formatClock(safeNow);

    for (let i = 0; i < GOLDEN_WINDOWS.length; i += 1) {
      const windowDef = GOLDEN_WINDOWS[i];
      if (minutes >= windowDef.start && minutes < windowDef.end) {
        const left = Math.max(1, Math.ceil(windowDef.end - minutes));
        return {
          status: 'golden',
          windowId: windowDef.id,
          windowLabel: windowRange(windowDef),
          clock: clock,
          minutesUntil: 0,
          minutesLeft: left,
          title: 'Đang trong giờ vàng đăng bài',
          detail: 'Khung ' + windowDef.name.toLowerCase() + ' ' + windowRange(windowDef) + ' đang mở — đăng ngay khi deal đã được kiểm tra. Còn ' + formatDuration(left) + '.'
        };
      }
    }

    let next = null;
    for (let i = 0; i < GOLDEN_WINDOWS.length; i += 1) {
      const windowDef = GOLDEN_WINDOWS[i];
      let startAbsolute = windowDef.start;
      let isTomorrow = false;
      if (minutes >= windowDef.start) {
        startAbsolute += 1440;
        isTomorrow = true;
      }
      if (!next || startAbsolute < next.startAbsolute) {
        next = {
          id: windowDef.id,
          name: windowDef.name,
          startAbsolute: startAbsolute,
          isTomorrow: isTomorrow,
          range: windowRange(windowDef)
        };
      }
    }

    const untilNext = next.startAbsolute - minutes;
    const nextLabel = next.name.toLowerCase() + ' ' + next.range + (next.isTomorrow ? ' (ngày mai)' : '');

    if (untilNext <= 45) {
      return {
        status: 'soon',
        windowId: next.id,
        windowLabel: next.range,
        clock: clock,
        minutesUntil: Math.ceil(untilNext),
        minutesLeft: Math.ceil(untilNext),
        title: 'Sắp đến giờ vàng đăng bài',
        detail: 'Còn ' + formatDuration(untilNext) + ' nữa đến khung ' + nextLabel + '. Chuẩn bị sẵn bài viết và bình luận đầu tiên.'
      };
    }

    return {
      status: 'off',
      windowId: next.id,
      windowLabel: next.range,
      clock: clock,
      minutesUntil: Math.ceil(untilNext),
      minutesLeft: null,
      title: 'Chưa tới giờ vàng đăng bài',
      detail: 'Khung gần nhất: ' + nextLabel + ' — còn ' + formatDuration(untilNext) + '. Cứ đăng nếu deal thật sự gấp.'
    };
  }

  /* ------------------------------------------------------------------------
     Facebook composer
     ------------------------------------------------------------------------ */

  function sanitizeProductName(name) {
    let text = String(name || '').replace(/\s+/g, ' ').trim();
    // Loại mọi URL/domain lỡ bị dán vào tên sản phẩm để bài viết luôn sạch link.
    text = text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ');
    text = text.replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:vn|com|net|org|shop|me|ly|link|info|store|app|site)\b(?:\/\S*)?/gi, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    return text || 'Sản phẩm Shopee';
  }

  function containsUrl(text) {
    return /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:vn|com|net|org|shop|me|ly|link)\b/i.test(String(text || ''));
  }

  function generatePostText(data, evaluation) {
    const result = evaluation || evaluateDeal(data.salePrice, data.marketPrice, data.strikePrice);
    if (!result) {
      return '';
    }

    const name = sanitizeProductName(data.productName);
    const lines = [];
    const claimed = result.claimedDiscount;
    const trueDiscount = result.trueDiscount;
    const savings = result.savings;

    if (result.verdictKey === 'true-deal') {
      lines.push('🔥 LỖI GIÁ THẬT — ' + name);
    } else if (result.verdictKey === 'normal') {
      lines.push('✅ GIẢM THƯỜNG — ĐÁNG THAM KHẢO: ' + name);
    } else {
      lines.push('⚠️ KHÔNG PHẢI DEAL — CẨN THẬN GIÁ ẢO: ' + name);
    }

    lines.push('');
    lines.push('💰 Giá sale: ' + formatVnd(result.salePrice));
    lines.push('📊 Giá thị trường: ' + formatVnd(result.marketPrice));

    if (result.verdictKey === 'no-deal') {
      if (savings < 0) {
        lines.push('❌ Giảm thật: ' + result.discountText + ' (đắt hơn thị trường ' + formatVnd(Math.abs(savings)) + ')');
      } else if (savings > 0) {
        lines.push('❌ Giảm thật: ' + result.discountText + ' (tiết kiệm ' + formatVnd(savings) + ')');
      } else {
        lines.push('❌ Giảm thật: ' + result.discountText + ' (không tiết kiệm)');
      }
    } else {
      lines.push('📉 Giảm thật: ' + result.discountText + ' (tiết kiệm ' + formatVnd(savings) + ')');
    }

    if (claimed !== null) {
      lines.push('🏷️ Giá gạch ngang Shopee: ' + formatVnd(result.strikePrice) + ' (giảm ' + formatPercent(claimed) + ' theo niêm yết).');
    }

    if (data.unitsSold > 0) {
      lines.push('📦 Lượt bán tham khảo: ' + formatVndNumber(data.unitsSold) + '.');
    }

    lines.push('');

    if (result.verdictKey === 'true-deal') {
      if (claimed !== null && claimed + 5 < trueDiscount) {
        lines.push('Giá gạch ngang chưa phản ánh hết mức giảm — mình đã đối chiếu giá thị trường ngoài Shopee trước khi chia sẻ.');
      } else {
        lines.push('Mình đã đối chiếu giá thị trường ngoài Shopee, không chỉ nhìn giá gạch ngang.');
      }
      lines.push('Link mua ở bình luận đầu tiên nhé! 👇');
    } else if (result.verdictKey === 'normal') {
      if (claimed !== null && claimed > trueDiscount + 5) {
        lines.push('Giá gạch ngang trông giảm đậm hơn thực tế — mình đã đối chiếu giá thị trường ngoài Shopee.');
      } else {
        lines.push('Mình đã đối chiếu giá thị trường ngoài Shopee trước khi chia sẻ.');
      }
      lines.push('Link mua ở bình luận đầu tiên nhé! 👇');
    } else if (savings < 0) {
      lines.push('Giá gạch ngang không phản ánh giá thị trường. Mình đã kiểm tra trước khi mua — ai định chốt thì xem kỹ giá thị trường nhé!');
    } else {
      lines.push('Mức giảm quá nhỏ so với giá thị trường. Mình đã kiểm tra trước khi mua — ai định chốt thì xem kỹ giá thị trường nhé!');
    }

    return lines.join('\n');
  }

  function generateFirstComment(data, evaluation) {
    const url = parseHttpUrl(data.shopeeUrl);
    if (!url) {
      return '';
    }
    const result = evaluation || evaluateDeal(data.salePrice, data.marketPrice, data.strikePrice);
    const lead = result && result.verdictKey === 'no-deal'
      ? '🔎 Xem sản phẩm (cân nhắc kỹ trước khi mua): '
      : '🛒 Mua tại đây: ';
    return lead + url.href + '\nLink tiếp thị liên kết — bạn không mất thêm phí.';
  }

  /* ------------------------------------------------------------------------
     Storage + data normalization
     ------------------------------------------------------------------------ */

  function safeStorageGet(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      global.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      return false;
    }
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const salePrice = toNumber(raw.salePrice);
    const marketPrice = toNumber(raw.marketPrice);
    if (!raw.id || !(salePrice > 0) || !(marketPrice > 0)) {
      return null;
    }
    const createdAt = Number(raw.createdAt) || Date.now();
    const updatedAt = Number(raw.updatedAt) || createdAt;
    return {
      id: String(raw.id),
      isDemo: Boolean(raw.isDemo),
      productName: String(raw.productName || ''),
      shopeeUrl: String(raw.shopeeUrl || ''),
      salePrice: salePrice,
      strikePrice: Math.max(0, toNumber(raw.strikePrice)),
      marketPrice: marketPrice,
      marketSourceUrl: String(raw.marketSourceUrl || ''),
      unitsSold: Math.max(0, Math.round(toNumber(raw.unitsSold))),
      createdAt: createdAt,
      updatedAt: updatedAt,
      checkCount: Math.max(1, Math.round(toNumber(raw.checkCount)) || 1),
      lastCheck: raw.lastCheck && typeof raw.lastCheck === 'object' ? raw.lastCheck : null
    };
  }

  function loadStoredHistory() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map(normalizeEntry).filter(Boolean);
    } catch (error) {
      return [];
    }
  }

  function makeDemoEntries(now) {
    return DEMO_DEALS.map(function (demo, index) {
      const timestamp = now - DEMO_AGE_MS[index];
      return {
        id: demo.id,
        isDemo: true,
        productName: demo.productName,
        shopeeUrl: demo.shopeeUrl,
        salePrice: demo.salePrice,
        strikePrice: demo.strikePrice,
        marketPrice: demo.marketPrice,
        marketSourceUrl: demo.marketSourceUrl,
        unitsSold: demo.unitsSold,
        createdAt: timestamp,
        updatedAt: timestamp,
        checkCount: 1,
        lastCheck: null
      };
    });
  }

  function validateData(data) {
    const errors = {};
    if (!data.productName) {
      errors.productName = 'Nhập tên sản phẩm.';
    }
    if (!parseHttpUrl(data.shopeeUrl)) {
      errors.shopeeUrl = 'Dán link Shopee hoặc link affiliate hợp lệ (bắt đầu bằng http:// hoặc https://).';
    }
    if (!(data.salePrice > 0)) {
      errors.salePrice = 'Nhập giá sale lớn hơn 0.';
    }
    if (!(data.strikePrice > 0)) {
      errors.strikePrice = 'Nhập giá gạch ngang lớn hơn 0.';
    }
    if (!(data.marketPrice > 0)) {
      errors.marketPrice = 'Nhập giá thị trường lớn hơn 0.';
    }
    if (!Number.isInteger(data.unitsSold) || data.unitsSold < 0) {
      errors.unitsSold = 'Lượt bán cần là số nguyên không âm.';
    }
    return errors;
  }

  function serializeData(data) {
    return JSON.stringify([
      data.shopeeUrl,
      data.productName,
      data.salePrice,
      data.strikePrice,
      data.marketPrice,
      data.marketSourceUrl,
      data.unitsSold
    ]);
  }

  /* ------------------------------------------------------------------------
     App state + DOM
     ------------------------------------------------------------------------ */

  const state = {
    history: [],
    editingId: null,
    loadSource: null, // 'demo' | 'history' | null
    loadedSnapshot: null,
    historyFilter: 'all',
    showErrors: false,
    composerPost: '',
    composerComment: '',
    storageOk: true,
    goldenTimer: null,
    toastTimer: null
  };

  let dom = {};

  function cacheDom() {
    const ids = [
      'navHistoryCount', 'demoButtons', 'dealForm', 'formPanel',
      'contextBanner', 'contextBannerText', 'contextBannerAction',
      'shopeeUrl', 'productName', 'salePrice', 'strikePrice', 'marketPrice',
      'unitsSold', 'marketSourceUrl',
      'err-shopeeUrl', 'err-productName', 'err-salePrice', 'err-strikePrice',
      'err-marketPrice', 'err-unitsSold',
      'sourceHelper', 'formMessage', 'submitBtn', 'submitLabel', 'newCheckBtn',
      'resultContent', 'goldenCard', 'goldenTitle', 'goldenDetail', 'goldenClock',
      'composerAlert', 'postText', 'postMeta', 'copyPostBtn',
      'commentText', 'commentMeta', 'copyCommentBtn',
      'historyCount', 'restoreDemoBtn', 'historyFilters', 'storageNotice',
      'historyGrid', 'toastRegion', 'year'
    ];
    dom = {};
    ids.forEach(function (id) {
      dom[id] = document.getElementById(id);
    });
  }

  function readForm() {
    return {
      shopeeUrl: dom.shopeeUrl.value.trim(),
      productName: dom.productName.value.replace(/\s+/g, ' ').trim(),
      salePrice: toNumber(dom.salePrice.value),
      strikePrice: toNumber(dom.strikePrice.value),
      marketPrice: toNumber(dom.marketPrice.value),
      marketSourceUrl: dom.marketSourceUrl.value.trim(),
      unitsSold: toNumber(dom.unitsSold.value)
    };
  }

  function fillForm(data) {
    dom.shopeeUrl.value = data.shopeeUrl || '';
    dom.productName.value = data.productName || '';
    dom.salePrice.value = data.salePrice > 0 ? formatVndNumber(data.salePrice) : '';
    dom.strikePrice.value = data.strikePrice > 0 ? formatVndNumber(data.strikePrice) : '';
    dom.marketPrice.value = data.marketPrice > 0 ? formatVndNumber(data.marketPrice) : '';
    dom.marketSourceUrl.value = data.marketSourceUrl || '';
    dom.unitsSold.value = data.unitsSold > 0 ? formatVndNumber(data.unitsSold) : '';
  }

  function isDirty(data) {
    return !state.loadedSnapshot || serializeData(data) !== state.loadedSnapshot;
  }

  function persistHistory() {
    const ok = safeStorageSet(STORAGE_KEY, JSON.stringify(state.history));
    state.storageOk = ok;
    if (dom.storageNotice) {
      dom.storageNotice.hidden = ok;
    }
    return ok;
  }

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function scrollToForm(pulse) {
    if (!dom.formPanel) {
      return;
    }
    dom.formPanel.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
    if (pulse) {
      dom.formPanel.classList.remove('is-pulsing');
      void dom.formPanel.offsetWidth;
      dom.formPanel.classList.add('is-pulsing');
      global.setTimeout(function () {
        dom.formPanel.classList.remove('is-pulsing');
      }, 900);
    }
  }

  /* ------------------------------------------------------------------------
     Form rendering
     ------------------------------------------------------------------------ */

  function renderFieldErrors(errors) {
    let count = 0;
    FIELD_ORDER.forEach(function (field) {
      const input = dom[field.inputId];
      const errorElement = dom[field.errId];
      const message = state.showErrors ? (errors[field.key] || '') : '';
      if (message) {
        count += 1;
      }
      errorElement.textContent = message;
      const wrapper = input.closest('.field');
      if (wrapper) {
        wrapper.classList.toggle('has-error', Boolean(message));
      }
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    });

    if (state.showErrors && count > 0) {
      dom.formMessage.hidden = false;
      dom.formMessage.textContent = 'Còn ' + count + ' thông tin cần bổ sung trước khi lưu. Kiểm tra các ô được đánh dấu đỏ.';
    } else {
      dom.formMessage.hidden = true;
      dom.formMessage.textContent = '';
    }
  }

  function updateContextBanner(data) {
    const existing = state.editingId
      ? state.history.find(function (entry) { return entry.id === state.editingId; })
      : null;
    const name = data.productName || 'Deal chưa đặt tên';

    if (state.loadSource === 'demo') {
      dom.contextBanner.hidden = false;
      dom.contextBanner.className = 'context-banner';
      dom.contextBannerText.innerHTML = '<strong>Dữ liệu demo.</strong> “' + escapeHtml(name) + '” — giá minh họa để thử công cụ. ' + (existing ? 'Sửa giá để xem verdict cập nhật.' : 'Bấm lưu để thêm lại deal demo vào lịch sử.');
      return;
    }

    if (existing && state.loadSource === 'history') {
      dom.contextBanner.hidden = false;
      dom.contextBanner.className = 'context-banner context-banner--history';
      const prefix = existing.isDemo ? '<strong>Dữ liệu demo.</strong> ' : '';
      const message = isDirty(data)
        ? 'Đang kiểm tra lại: “' + escapeHtml(name) + '”. Cập nhật giá rồi bấm lưu để ghi kết quả mới.'
        : 'Đang mở deal trong lịch sử: “' + escapeHtml(name) + '”. Sửa bất kỳ thông tin nào để kiểm tra lại.';
      dom.contextBannerText.innerHTML = prefix + message;
      return;
    }

    dom.contextBanner.hidden = true;
    dom.contextBanner.className = 'context-banner';
    dom.contextBannerText.textContent = '';
  }

  function updateDemoButtons() {
    const activeId = state.loadSource === 'demo' ? state.editingId : null;
    dom.demoButtons.querySelectorAll('[data-demo-id]').forEach(function (button) {
      const isActive = button.dataset.demoId === activeId;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function updateSourceHelper(data) {
    const raw = data.marketSourceUrl.trim();
    const url = parseHttpUrl(raw);
    let className = 'field-help';
    let message;

    if (!raw) {
      message = 'Dùng link từ trang bán lẻ ngoài Shopee. Thiếu link vẫn tính được nhưng sẽ có cảnh báo.';
    } else if (!url) {
      className += ' is-bad';
      message = 'URL chưa hợp lệ — cần bắt đầu bằng http:// hoặc https://.';
    } else if (isShopeeHost(url.hostname)) {
      className += ' is-bad';
      message = 'Đây là link Shopee. Hãy dùng nguồn bán lẻ khác để đối chiếu.';
    } else {
      className += ' is-ok';
      const domain = getDomain(url);
      const label = SOURCE_LABELS[domain];
      message = 'Nguồn ngoài Shopee hợp lệ: ' + (label ? label + ' (' + domain + ')' : domain) + '. App không tự đọc giá từ link này.';
    }

    dom.sourceHelper.className = className;
    dom.sourceHelper.textContent = message;
  }

  function updateSubmitState(data) {
    const existing = state.editingId
      ? state.history.find(function (entry) { return entry.id === state.editingId; })
      : null;

    if (existing && !isDirty(data)) {
      dom.submitBtn.disabled = true;
      dom.submitLabel.textContent = existing.isDemo && state.loadSource === 'demo'
        ? 'Đã lưu deal demo'
        : 'Đã lưu — không có thay đổi';
      dom.submitBtn.title = 'Thay đổi ít nhất một thông tin để lưu cập nhật.';
      return;
    }

    dom.submitBtn.disabled = false;
    dom.submitBtn.title = '';
    if (existing) {
      dom.submitLabel.textContent = 'Lưu kết quả cập nhật';
    } else if (state.loadSource === 'demo') {
      dom.submitLabel.textContent = 'Lưu deal demo';
    } else {
      dom.submitLabel.textContent = 'Lưu vào lịch sử';
    }
  }

  /* ------------------------------------------------------------------------
     Result rendering
     ------------------------------------------------------------------------ */

  function renderPlaceholder(data) {
    const hasSale = data.salePrice > 0;
    const hasMarket = data.marketPrice > 0;
    const isHalfway = hasSale !== hasMarket;
    const title = isHalfway ? 'Cần thêm một con số' : 'Chưa có gì để phán xét';
    const description = isHalfway
      ? 'Nhập đủ giá sale và giá thị trường để xem mức giảm thật cùng verdict.'
      : 'Nhập giá sale và giá thị trường để xem mức giảm thật, verdict và cảnh báo. Hoặc chọn một deal demo ở phía trên.';

    dom.resultContent.innerHTML =
      '<div class="result-placeholder">' +
        '<div class="placeholder-art" aria-hidden="true">' + icon('receipt', 38) + '</div>' +
        '<p class="eyebrow">02 · Kết quả kiểm tra</p>' +
        '<h2>' + title + '</h2>' +
        '<p>' + description + '</p>' +
        '<div class="placeholder-rules" aria-label="Quy tắc verdict">' +
          '<span><i class="dot dot-true" aria-hidden="true"></i> ≥ 40% · Lỗi giá thật</span>' +
          '<span><i class="dot dot-normal" aria-hidden="true"></i> 10–39% · Giảm thường</span>' +
          '<span><i class="dot dot-bad" aria-hidden="true"></i> &lt; 10% · Không phải deal</span>' +
        '</div>' +
      '</div>';
  }

  function renderResult(data, evaluation) {
    if (!evaluation) {
      renderPlaceholder(data);
      return;
    }

    const meta = VERDICT_META[evaluation.verdictKey];
    const warnings = getWarnings(data);
    const existing = state.editingId
      ? state.history.find(function (entry) { return entry.id === state.editingId; })
      : null;
    const isDemo = state.loadSource === 'demo' || Boolean(existing && existing.isDemo);
    const productName = data.productName || 'Sản phẩm chưa đặt tên';
    const reason = buildVerdictReason(evaluation);
    const savings = evaluation.savings;

    let savingsText;
    if (savings > 0) {
      savingsText = 'Tiết kiệm ' + formatVnd(savings);
    } else if (savings < 0) {
      savingsText = 'Đắt hơn thị trường ' + formatVnd(Math.abs(savings));
    } else {
      savingsText = 'Không tiết kiệm so với thị trường';
    }

    let strikeHtml = '';
    if (evaluation.claimedDiscount !== null) {
      const claimed = evaluation.claimedDiscount;
      const trueDiscount = evaluation.trueDiscount;
      let insight = 'Giá gạch ngang khá sát giá thị trường.';
      if (claimed - trueDiscount >= 5) {
        insight = 'Giá gạch ngang đang vẽ mức giảm đẹp hơn thực tế.';
      } else if (trueDiscount - claimed >= 5) {
        insight = 'Giá thị trường còn cao hơn giá gạch ngang — mức giảm thật tốt hơn niêm yết.';
      }
      const claimedTag = claimed > 0 ? '-' + formatPercent(claimed) : formatPercent(claimed);
      const claimedWidth = clamp(claimed, 0, 100).toFixed(1);
      const trueWidth = clamp(trueDiscount, 0, 100).toFixed(1);

      strikeHtml =
        '<div class="strike-box">' +
          '<div class="strike-head">' +
            '<span>Giá gạch ngang nói gì?</span>' +
            '<strong>' + escapeHtml(insight) + '</strong>' +
          '</div>' +
          '<div class="compare-grid">' +
            '<div class="compare-item">' +
              '<span class="compare-label">Shopee gạch ngang</span>' +
              '<div class="compare-price"><s>' + formatVnd(evaluation.strikePrice) + '</s><em class="compare-tag">' + claimedTag + '</em></div>' +
              '<div class="compare-bar"><i style="width:' + claimedWidth + '%"></i></div>' +
            '</div>' +
            '<span class="compare-arrow" aria-hidden="true">→</span>' +
            '<div class="compare-item">' +
              '<span class="compare-label">Theo giá thị trường</span>' +
              '<div class="compare-price"><span>' + formatVnd(evaluation.marketPrice) + '</span><em class="compare-tag is-tone">' + evaluation.discountText + '</em></div>' +
              '<div class="compare-bar is-tone"><i style="width:' + trueWidth + '%"></i></div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    const sourceUrl = parseHttpUrl(data.marketSourceUrl);
    let sourceOkHtml = '';
    if (sourceUrl && !isShopeeHost(sourceUrl.hostname)) {
      const domain = getDomain(sourceUrl);
      const label = SOURCE_LABELS[domain] || domain;
      const sourceLabel = label !== domain ? label + ' · ' + domain : domain;
      sourceOkHtml =
        '<div class="source-ok">' +
          '<span class="source-icon" aria-hidden="true">' + icon('shieldCheck', 16) + '</span>' +
          '<div class="source-copy">' +
            '<span>Nguồn đối chiếu ngoài Shopee</span>' +
            '<a href="' + escapeHtml(sourceUrl.href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(sourceLabel) + ' ' + icon('external', 12) + '</a>' +
          '</div>' +
        '</div>';
    }

    let warningsHtml = '';
    if (warnings.length > 0) {
      warningsHtml =
        '<div class="warnings" role="list" aria-label="Cảnh báo kiểm tra">' +
          '<div class="warnings-head">' + icon('alert', 15) + '<span>' + warnings.length + ' cảnh báo cần xem lại</span></div>' +
          warnings.map(function (warning) {
            return '<div class="warning-item" role="listitem"><div><strong>' + escapeHtml(warning.title) + '</strong><span>' + escapeHtml(warning.message) + '</span></div></div>';
          }).join('') +
        '</div>';
    }

    dom.resultContent.innerHTML =
      '<div class="result-card result-card--' + evaluation.tone + '">' +
        '<div class="result-top">' +
          '<div class="result-title-wrap">' +
            '<div class="result-kicker"><span class="step-num step-num--sm" aria-hidden="true">02</span><span class="eyebrow">Kết quả kiểm tra</span></div>' +
            '<h2 class="' + (data.productName ? '' : 'is-untitled') + '">' + escapeHtml(productName) + '</h2>' +
            '<div class="result-meta">' +
              (isDemo ? '<span class="demo-chip">Dữ liệu demo</span>' : '') +
              (data.unitsSold > 0 ? '<span class="meta-chip">' + icon('box', 12) + ' ' + formatVndNumber(data.unitsSold) + ' lượt bán</span>' : '') +
            '</div>' +
          '</div>' +
          '<span class="verdict-badge verdict-badge--' + evaluation.tone + '">' + icon(meta.icon, 14) + ' ' + meta.label + '</span>' +
        '</div>' +
        '<div class="result-hero">' +
          '<p class="metric-label">Mức giảm thật so với giá thị trường</p>' +
          '<div class="discount-value">' + evaluation.discountText + '</div>' +
          '<div class="savings-pill">' + icon(savings >= 0 ? 'check' : 'alert', 14) + ' ' + escapeHtml(savingsText) + '</div>' +
        '</div>' +
        '<p class="verdict-reason">' + escapeHtml(reason) + '</p>' +
        '<div class="metric-grid">' +
          '<div class="metric-box"><span>Giá đang bán</span><strong>' + formatVnd(evaluation.salePrice) + '</strong></div>' +
          '<div class="metric-box"><span>Giá thị trường</span><strong>' + formatVnd(evaluation.marketPrice) + '</strong></div>' +
          '<div class="metric-box' + (savings < 0 ? ' is-negative' : '') + '"><span>Tiết kiệm thật</span><strong>' + formatVnd(savings) + '</strong></div>' +
        '</div>' +
        strikeHtml +
        sourceOkHtml +
        warningsHtml +
      '</div>';
  }

  /* ------------------------------------------------------------------------
     Composer rendering + copy
     ------------------------------------------------------------------------ */

  function resetCopyButton(button) {
    if (!button) {
      return;
    }
    if (button._copyTimer) {
      global.clearTimeout(button._copyTimer);
      button._copyTimer = null;
    }
    button.classList.remove('is-copied');
    const label = button.querySelector('.btn-label');
    if (label) {
      label.textContent = button.dataset.label || 'Sao chép';
    }
  }

  function renderComposer(data, evaluation) {
    const post = evaluation ? generatePostText(data, evaluation) : '';
    const comment = evaluation ? generateFirstComment(data, evaluation) : '';

    if (post !== state.composerPost) {
      resetCopyButton(dom.copyPostBtn);
    }
    if (comment !== state.composerComment) {
      resetCopyButton(dom.copyCommentBtn);
    }
    state.composerPost = post;
    state.composerComment = comment;

    if (!evaluation) {
      dom.postText.textContent = 'Nhập giá sale và giá thị trường để soạn bài đăng Facebook.';
      dom.postText.classList.add('is-empty');
      dom.commentText.textContent = 'Link affiliate sẽ xuất hiện riêng ở bình luận đầu tiên.';
      dom.commentText.classList.add('is-empty');
      dom.postMeta.textContent = 'Chưa có nội dung';
      dom.commentMeta.textContent = 'Chưa có link affiliate';
      dom.copyPostBtn.disabled = true;
      dom.copyCommentBtn.disabled = true;
      dom.composerAlert.hidden = true;
      dom.composerAlert.textContent = '';
      return;
    }

    dom.postText.classList.remove('is-empty');
    dom.postText.textContent = post;
    dom.postMeta.textContent = post.length + ' ký tự · Sạch link';
    dom.copyPostBtn.disabled = false;

    if (comment) {
      dom.commentText.classList.remove('is-empty');
      dom.commentText.textContent = comment;
      dom.commentMeta.textContent = 'Có link affiliate';
      dom.copyCommentBtn.disabled = false;
    } else {
      dom.commentText.classList.add('is-empty');
      dom.commentText.textContent = 'Dán link Shopee / affiliate hợp lệ để tạo bình luận đầu tiên.';
      dom.commentMeta.textContent = 'Thiếu link affiliate';
      dom.copyCommentBtn.disabled = true;
    }

    if (evaluation.verdictKey === 'no-deal') {
      dom.composerAlert.hidden = false;
      dom.composerAlert.textContent = 'Deal này đang ở mức “Không phải deal”. Nội dung bên dưới là bản cảnh báo để bạn cân nhắc trước khi đăng.';
    } else {
      dom.composerAlert.hidden = true;
      dom.composerAlert.textContent = '';
    }
  }

  async function copyToClipboard(text) {
    if (!text) {
      return false;
    }
    try {
      if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
        await global.navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      // Rơi xuống fallback bên dưới.
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      textarea.remove();
      return ok;
    } catch (error) {
      return false;
    }
  }

  async function handleCopy(kind) {
    const isPost = kind === 'post';
    const text = isPost ? state.composerPost : state.composerComment;
    const button = isPost ? dom.copyPostBtn : dom.copyCommentBtn;
    if (!text || !button || button.disabled) {
      return;
    }

    const ok = await copyToClipboard(text);
    if (!ok) {
      showToast('Không thể sao chép tự động. Hãy bôi đen nội dung để sao chép.', { duration: 3200 });
      return;
    }

    if (button._copyTimer) {
      global.clearTimeout(button._copyTimer);
    }
    button.classList.add('is-copied');
    const label = button.querySelector('.btn-label');
    if (label) {
      label.textContent = 'Đã sao chép';
    }
    button._copyTimer = global.setTimeout(function () {
      resetCopyButton(button);
    }, 2000);

    showToast(
      isPost
        ? 'Đã sao chép bài viết — không có link nào bên trong.'
        : 'Đã sao chép bình luận đầu tiên — có link affiliate.',
      { duration: 2400 }
    );
  }

  /* ------------------------------------------------------------------------
     Golden-hour UI
     ------------------------------------------------------------------------ */

  function updateGoldenHour() {
    const hint = getGoldenHourHint(new Date());
    dom.goldenCard.classList.remove('status-golden', 'status-soon', 'status-off');
    dom.goldenCard.classList.add('status-' + hint.status);
    dom.goldenTitle.textContent = hint.title;
    dom.goldenDetail.textContent = hint.detail;
    dom.goldenClock.textContent = hint.clock;
  }

  /* ------------------------------------------------------------------------
     History rendering
     ------------------------------------------------------------------------ */

  function renderHistoryCard(entry) {
    const evaluation = evaluateDeal(entry.salePrice, entry.marketPrice, entry.strikePrice);
    if (!evaluation) {
      return '';
    }

    const meta = VERDICT_META[evaluation.verdictKey];
    const warnings = getWarnings(entry);
    const sourceUrl = parseHttpUrl(entry.marketSourceUrl);
    const sourceRaw = String(entry.marketSourceUrl || '').trim();
    let sourceMeta;

    if (sourceUrl && !isShopeeHost(sourceUrl.hostname)) {
      const domain = getDomain(sourceUrl);
      const label = SOURCE_LABELS[domain] || domain;
      const displayDomain = label !== domain ? label + ' (' + domain + ')' : domain;
      sourceMeta = '<a href="' + escapeHtml(sourceUrl.href) + '" target="_blank" rel="noopener noreferrer" title="Mở nguồn ngoài Shopee">' + escapeHtml(displayDomain) + ' ' + icon('external', 11) + '</a>';
    } else if (!sourceRaw) {
      sourceMeta = '<span class="meta-warn">Thiếu nguồn</span>';
    } else if (sourceUrl && isShopeeHost(sourceUrl.hostname)) {
      sourceMeta = '<span class="meta-warn">Nguồn Shopee</span>';
    } else {
      sourceMeta = '<span class="meta-warn">Link nguồn lỗi</span>';
    }

    let deltaHtml = '';
    if (entry.lastCheck && typeof entry.lastCheck.trueDiscount === 'number') {
      const previousMeta = VERDICT_META[entry.lastCheck.verdictKey];
      deltaHtml = '<div class="history-delta">Lần trước: ' +
        (previousMeta ? escapeHtml(previousMeta.label) + ' · ' : '') +
        formatPercent(entry.lastCheck.trueDiscount) + ' → nay: ' + evaluation.discountText +
        '</div>';
    }

    const checkCount = Math.max(1, Number(entry.checkCount) || 1);
    const checkLabel = checkCount > 1 ? 'Đã kiểm tra ' + checkCount + ' lần' : 'Đã lưu 1 lần';
    const unitsHtml = entry.unitsSold > 0
      ? '<span>' + formatVndNumber(entry.unitsSold) + ' lượt bán</span>'
      : '';
    const warningHtml = warnings.length > 0
      ? '<div class="history-warning">' + icon('alert', 13) + '<span>' + warnings.length + ' cảnh báo cần xem lại</span></div>'
      : '';
    const safeName = entry.productName || 'Sản phẩm chưa đặt tên';
    const shortName = truncate(safeName, 52);

    return '<article class="history-card history-card--' + evaluation.tone + '">' +
      '<div class="history-top">' +
        '<div class="history-tags">' +
          '<span class="verdict-badge verdict-badge--' + evaluation.tone + '">' + icon(meta.icon, 12) + ' ' + meta.label + '</span>' +
          (entry.isDemo ? '<span class="demo-chip">Dữ liệu demo</span>' : '') +
        '</div>' +
        '<button type="button" class="icon-btn" data-action="delete" data-id="' + escapeHtml(entry.id) + '" aria-label="Xóa ' + escapeHtml(shortName) + ' khỏi lịch sử" title="Xóa deal">' + icon('trash', 16) + '</button>' +
      '</div>' +
      '<h3 class="history-name">' + escapeHtml(safeName) + '</h3>' +
      '<div class="history-metrics">' +
        '<div class="history-metric history-metric--tone"><span>Giảm thật</span><strong>' + evaluation.discountText + '</strong></div>' +
        '<div class="history-metric' + (evaluation.savings < 0 ? ' history-metric--negative' : '') + '"><span>Tiết kiệm thật</span><strong>' + formatVnd(evaluation.savings) + '</strong></div>' +
      '</div>' +
      '<div class="history-prices">' +
        '<span>Sale <b>' + formatVnd(evaluation.salePrice) + '</b></span>' +
        '<span class="sep" aria-hidden="true">•</span>' +
        '<span>Thị trường <b>' + formatVnd(evaluation.marketPrice) + '</b></span>' +
      '</div>' +
      deltaHtml +
      '<div class="history-meta">' +
        '<span title="' + escapeHtml(formatExactDate(entry.updatedAt)) + '">' + icon('clock', 11) + ' ' + escapeHtml(relativeTime(entry.updatedAt)) + '</span>' +
        unitsHtml +
        sourceMeta +
      '</div>' +
      warningHtml +
      '<div class="history-actions">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="recheck" data-id="' + escapeHtml(entry.id) + '" aria-label="Kiểm tra lại ' + escapeHtml(shortName) + '">' + icon('refresh', 14) + ' Kiểm tra lại</button>' +
        '<span class="history-check-count">' + checkLabel + '</span>' +
      '</div>' +
    '</article>';
  }

  function renderHistory() {
    const counts = { 'true-deal': 0, 'normal': 0, 'no-deal': 0 };
    state.history.forEach(function (entry) {
      const evaluation = evaluateDeal(entry.salePrice, entry.marketPrice, entry.strikePrice);
      if (evaluation) {
        counts[evaluation.verdictKey] += 1;
      }
    });

    dom.historyCount.textContent = String(state.history.length);
    dom.navHistoryCount.textContent = String(state.history.length);

    dom.historyFilters.innerHTML = HISTORY_FILTERS.map(function (filter) {
      const active = state.historyFilter === filter.key;
      const dot = filter.tone ? '<span class="dot dot-' + filter.tone + '" aria-hidden="true"></span>' : '';
      const count = filter.key === 'all' ? state.history.length : counts[filter.key];
      return '<button type="button" class="filter-pill' + (active ? ' is-active' : '') + '" data-filter="' + filter.key + '" aria-pressed="' + (active ? 'true' : 'false') + '" aria-label="' + filter.label + ': ' + count + ' deal">' +
        dot + filter.label + '<span class="count">' + count + '</span></button>';
    }).join('');

    const filtered = state.history.filter(function (entry) {
      if (state.historyFilter === 'all') {
        return true;
      }
      const evaluation = evaluateDeal(entry.salePrice, entry.marketPrice, entry.strikePrice);
      return evaluation && evaluation.verdictKey === state.historyFilter;
    });

    if (filtered.length === 0) {
      const noHistory = state.history.length === 0;
      dom.historyGrid.innerHTML =
        '<div class="history-empty">' +
          '<div class="history-empty-icon" aria-hidden="true">' + icon(noHistory ? 'history' : 'receipt', 26) + '</div>' +
          '<h3>' + (noHistory ? 'Chưa có deal nào trong lịch sử' : 'Không có deal nào ở mức này') + '</h3>' +
          '<p>' + (noHistory
            ? 'Kiểm tra một deal mới hoặc khôi phục 3 deal demo để xem cách hoạt động.'
            : 'Thử chọn “Tất cả” hoặc kiểm tra một deal mới.') + '</p>' +
          (noHistory
            ? '<button type="button" class="btn btn-secondary" data-action="restore-demo">' + icon('refresh', 15) + ' Khôi phục 3 deal demo</button>'
            : '<button type="button" class="btn btn-ghost" data-action="clear-filter">Xem tất cả</button>') +
        '</div>';
      return;
    }

    dom.historyGrid.innerHTML = filtered.map(renderHistoryCard).join('');
  }

  /* ------------------------------------------------------------------------
     Live refresh
     ------------------------------------------------------------------------ */

  function refreshLiveUI(data) {
    const formData = data || readForm();
    const evaluation = evaluateDeal(formData.salePrice, formData.marketPrice, formData.strikePrice);
    updateContextBanner(formData);
    updateDemoButtons();
    updateSourceHelper(formData);
    updateSubmitState(formData);
    renderResult(formData, evaluation);
    renderComposer(formData, evaluation);
  }

  function renderAll() {
    refreshLiveUI(readForm());
    renderHistory();
  }

  function handleFormChanged() {
    const data = readForm();
    if (state.showErrors) {
      const errors = validateData(data);
      if (Object.keys(errors).length === 0) {
        state.showErrors = false;
      }
      renderFieldErrors(errors);
    }
    refreshLiveUI(data);
  }

  /* ------------------------------------------------------------------------
     Form actions
     ------------------------------------------------------------------------ */

  function startNewCheck(options) {
    const settings = options || {};
    dom.dealForm.reset();
    state.editingId = null;
    state.loadSource = null;
    state.loadedSnapshot = null;
    state.showErrors = false;
    renderFieldErrors({});
    renderAll();
    if (settings.scroll !== false) {
      scrollToForm(false);
      dom.shopeeUrl.focus({ preventScroll: true });
    }
  }

  function loadDemo(id, options) {
    const settings = options || {};
    const demo = DEMO_DEALS.find(function (item) { return item.id === id; });
    if (!demo) {
      return;
    }
    fillForm(demo);
    const existing = state.history.find(function (entry) { return entry.id === demo.id; });
    state.editingId = demo.id;
    state.loadSource = 'demo';
    state.loadedSnapshot = serializeData(existing || demo);
    state.showErrors = false;
    renderFieldErrors({});
    renderAll();
    if (settings.scroll !== false) {
      scrollToForm(true);
    }
  }

  function recheckEntry(id) {
    const entry = state.history.find(function (item) { return item.id === id; });
    if (!entry) {
      return;
    }
    fillForm(entry);
    state.editingId = entry.id;
    state.loadSource = 'history';
    state.loadedSnapshot = serializeData(entry);
    state.showErrors = false;
    renderFieldErrors({});
    renderAll();
    scrollToForm(true);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const data = readForm();
    const errors = validateData(data);
    if (Object.keys(errors).length > 0) {
      state.showErrors = true;
      renderFieldErrors(errors);
      const firstField = FIELD_ORDER.find(function (field) { return Boolean(errors[field.key]); });
      if (firstField) {
        dom[firstField.inputId].focus();
      }
      return;
    }
    state.showErrors = false;
    renderFieldErrors({});
    saveCurrent(data);
  }

  function saveCurrent(data) {
    const now = Date.now();
    const existing = state.editingId
      ? state.history.find(function (entry) { return entry.id === state.editingId; })
      : null;
    const demoContext = state.loadSource === 'demo';
    let entry;
    let wasUpdate = false;

    if (existing) {
      const previousEvaluation = evaluateDeal(existing.salePrice, existing.marketPrice, existing.strikePrice);
      entry = {
        id: existing.id,
        isDemo: existing.isDemo || demoContext,
        productName: data.productName,
        shopeeUrl: data.shopeeUrl,
        salePrice: data.salePrice,
        strikePrice: data.strikePrice,
        marketPrice: data.marketPrice,
        marketSourceUrl: data.marketSourceUrl,
        unitsSold: data.unitsSold,
        createdAt: existing.createdAt,
        updatedAt: now,
        checkCount: (Number(existing.checkCount) || 1) + 1,
        lastCheck: previousEvaluation ? {
          salePrice: existing.salePrice,
          marketPrice: existing.marketPrice,
          strikePrice: existing.strikePrice,
          trueDiscount: previousEvaluation.trueDiscount,
          verdictKey: previousEvaluation.verdictKey,
          checkedAt: existing.updatedAt
        } : null
      };
      state.history = [entry].concat(state.history.filter(function (item) { return item.id !== entry.id; }));
      wasUpdate = true;
    } else {
      const id = state.editingId || createId();
      entry = {
        id: id,
        isDemo: demoContext,
        productName: data.productName,
        shopeeUrl: data.shopeeUrl,
        salePrice: data.salePrice,
        strikePrice: data.strikePrice,
        marketPrice: data.marketPrice,
        marketSourceUrl: data.marketSourceUrl,
        unitsSold: data.unitsSold,
        createdAt: now,
        updatedAt: now,
        checkCount: 1,
        lastCheck: null
      };
      state.history = [entry].concat(state.history.filter(function (item) { return item.id !== id; }));
    }

    state.editingId = entry.id;
    state.loadSource = demoContext ? 'demo' : 'history';
    state.loadedSnapshot = serializeData(data);
    state.historyFilter = 'all';
    const persisted = persistHistory();
    renderAll();

    if (wasUpdate) {
      showToast('Đã cập nhật kết quả kiểm tra trong lịch sử.', { duration: 2600 });
    } else if (persisted) {
      showToast('Đã lưu deal vào lịch sử kiểm tra.', { duration: 2600 });
    } else {
      showToast('Đã lưu tạm trong phiên này — trình duyệt đang chặn localStorage.', { duration: 3600 });
    }
  }

  function deleteEntry(id) {
    const index = state.history.findIndex(function (entry) { return entry.id === id; });
    if (index < 0) {
      return;
    }
    const removed = state.history.splice(index, 1)[0];

    if (state.editingId === id) {
      const wasDemo = state.loadSource === 'demo' || removed.isDemo;
      state.editingId = null;
      state.loadSource = wasDemo ? 'demo' : null;
      state.loadedSnapshot = null;
    }

    persistHistory();
    renderAll();

    const shortName = truncate(removed.productName || 'deal', 42);
    showToast('Đã xóa “' + shortName + '” khỏi lịch sử.', {
      undo: function () {
        if (state.history.some(function (entry) { return entry.id === removed.id; })) {
          return;
        }
        const insertAt = Math.min(index, state.history.length);
        state.history.splice(insertAt, 0, removed);
        if (state.editingId === null && serializeData(readForm()) === serializeData(removed)) {
          state.editingId = removed.id;
          state.loadSource = state.loadSource === 'demo' ? 'demo' : 'history';
          state.loadedSnapshot = serializeData(removed);
        }
        persistHistory();
        renderAll();
        showToast('Đã hoàn tác xóa.', { duration: 2200 });
      }
    });
  }

  function restoreDemos() {
    const now = Date.now();
    const demos = makeDemoEntries(now);
    const userEntries = state.history.filter(function (entry) { return !DEMO_IDS.has(entry.id); });
    state.history = demos.concat(userEntries);
    state.historyFilter = 'all';
    persistHistory();
    renderAll();
    showToast('Đã khôi phục 3 deal demo vào lịch sử.', { duration: 3000 });
  }

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */

  function hideToast() {
    if (state.toastTimer) {
      global.clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    const toast = dom.toastRegion.querySelector('.toast');
    if (toast) {
      toast.classList.remove('is-visible');
      global.setTimeout(function () {
        toast.remove();
      }, 220);
    }
  }

  function showToast(message, options) {
    const settings = options || {};
    if (state.toastTimer) {
      global.clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    dom.toastRegion.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.innerHTML = icon('check', 15);

    const text = document.createElement('span');
    text.className = 'toast-message';
    text.textContent = message;

    toast.appendChild(iconWrap);
    toast.appendChild(text);

    if (typeof settings.undo === 'function') {
      const undoButton = document.createElement('button');
      undoButton.type = 'button';
      undoButton.textContent = 'Hoàn tác';
      undoButton.addEventListener('click', function () {
        hideToast();
        settings.undo();
      });
      toast.appendChild(undoButton);
    }

    dom.toastRegion.appendChild(toast);
    global.requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });

    const duration = typeof settings.duration === 'number' ? settings.duration : (settings.undo ? 5500 : 2400);
    state.toastTimer = global.setTimeout(hideToast, duration);
  }

  /* ------------------------------------------------------------------------
     Currency input formatting
     ------------------------------------------------------------------------ */

  function attachCurrencyInputs() {
    ['salePrice', 'strikePrice', 'marketPrice', 'unitsSold'].forEach(function (key) {
      const input = dom[key];
      if (!input) {
        return;
      }
      input.addEventListener('input', function () {
        const rawCaret = input.selectionStart === null ? input.value.length : input.selectionStart;
        const digitsBeforeCaret = input.value.slice(0, rawCaret).replace(/\D/g, '').length;
        const maxDigits = key === 'unitsSold' ? 9 : 12;
        const digits = input.value.replace(/\D/g, '').slice(0, maxDigits).replace(/^0+(?=\d)/, '');
        const formatted = digits ? formatVndNumber(Number(digits)) : '';
        input.value = formatted;

        if (document.activeElement === input) {
          let position = 0;
          let seen = 0;
          while (position < formatted.length && seen < digitsBeforeCaret) {
            if (/\d/.test(formatted[position])) {
              seen += 1;
            }
            position += 1;
          }
          if (seen < digitsBeforeCaret) {
            position = formatted.length;
          }
          input.setSelectionRange(position, position);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Events + init
     ------------------------------------------------------------------------ */

  function bindEvents() {
    dom.dealForm.addEventListener('submit', handleSubmit);
    dom.dealForm.addEventListener('input', handleFormChanged);

    [dom.shopeeUrl, dom.marketSourceUrl].forEach(function (input) {
      input.addEventListener('blur', function () {
        const value = input.value.trim();
        if (value && !/^[a-z][a-z0-9+.-]*:/i.test(value)) {
          input.value = 'https://' + value.replace(/^\/+/, '');
          handleFormChanged();
        }
      });
    });

    dom.newCheckBtn.addEventListener('click', function () {
      startNewCheck({ scroll: true });
    });
    dom.contextBannerAction.addEventListener('click', function () {
      startNewCheck({ scroll: true });
    });

    dom.demoButtons.addEventListener('click', function (event) {
      const button = event.target.closest('[data-demo-id]');
      if (button) {
        loadDemo(button.dataset.demoId, { scroll: true });
      }
    });

    dom.copyPostBtn.addEventListener('click', function () {
      handleCopy('post');
    });
    dom.copyCommentBtn.addEventListener('click', function () {
      handleCopy('comment');
    });

    dom.restoreDemoBtn.addEventListener('click', restoreDemos);

    dom.historyFilters.addEventListener('click', function (event) {
      const button = event.target.closest('[data-filter]');
      if (!button) {
        return;
      }
      state.historyFilter = button.dataset.filter;
      renderHistory();
    });

    dom.historyGrid.addEventListener('click', function (event) {
      const button = event.target.closest('[data-action]');
      if (!button) {
        return;
      }
      const action = button.dataset.action;
      if (action === 'delete') {
        deleteEntry(button.dataset.id);
      } else if (action === 'recheck') {
        recheckEntry(button.dataset.id);
      } else if (action === 'restore-demo') {
        restoreDemos();
      } else if (action === 'clear-filter') {
        state.historyFilter = 'all';
        renderHistory();
      }
    });
  }

  function init() {
    cacheDom();
    attachCurrencyInputs();
    bindEvents();

    if (dom.year) {
      dom.year.textContent = String(new Date().getFullYear());
    }

    const now = Date.now();
    const stored = loadStoredHistory();
    const seeded = safeStorageGet(SEED_KEY) === '1';

    if (!seeded) {
      const demos = makeDemoEntries(now);
      state.history = demos.concat(stored.filter(function (entry) { return !DEMO_IDS.has(entry.id); }));
      persistHistory();
      safeStorageSet(SEED_KEY, '1');
      loadDemo('demo-1', { scroll: false });
    } else {
      state.history = stored;
      state.storageOk = safeStorageSet(STORAGE_KEY, JSON.stringify(state.history));
      if (dom.storageNotice) {
        dom.storageNotice.hidden = state.storageOk;
      }
      renderAll();
    }

    updateGoldenHour();
    state.goldenTimer = global.setInterval(updateGoldenHour, 30000);
  }

  /* ------------------------------------------------------------------------
     Exports for automated verification (Node) + browser boot
     ------------------------------------------------------------------------ */

  const api = {
    STORAGE_KEY: STORAGE_KEY,
    SEED_KEY: SEED_KEY,
    DEMO_DEALS: DEMO_DEALS,
    VERDICT_META: VERDICT_META,
    GOLDEN_WINDOWS: GOLDEN_WINDOWS,
    toNumber: toNumber,
    formatVndNumber: formatVndNumber,
    formatVnd: formatVnd,
    formatPercent: formatPercent,
    formatDiscountPercent: formatDiscountPercent,
    evaluateDeal: evaluateDeal,
    buildVerdictReason: buildVerdictReason,
    getWarnings: getWarnings,
    getGoldenHourHint: getGoldenHourHint,
    sanitizeProductName: sanitizeProductName,
    generatePostText: generatePostText,
    generateFirstComment: generateFirstComment,
    containsUrl: containsUrl,
    parseHttpUrl: parseHttpUrl,
    isShopeeHost: isShopeeHost,
    getDomain: getDomain,
    relativeTime: relativeTime,
    validateData: validateData,
    serializeData: serializeData
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
