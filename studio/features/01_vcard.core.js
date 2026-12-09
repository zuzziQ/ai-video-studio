// Lõi thuần của thẻ video dùng chung (S48 M368): trạng thái, lọc, sắp xếp, khổ thẻ, gom mục "không còn". Không DOM, không gọi server.
// features/01_vcard.js vẽ thẻ + thanh lọc rồi gọi các hàm ở đây; Trang chủ dùng trước, Kho / Thành phẩm / Kênh tự động dùng lại ở lát sau.
// Mục (item) là object phẳng: {name, edited|t (ISO), dur (giây), aspect 'v'|'h'|'s'|'', gone, current, open, exported, state, brand, kho, set}.
// `state` (nếu có) thắng các cờ: 'review' | 'run' | 'err' | 'done' | 'edit' | 'draft' | 'gone'.
// Chạy trong trình duyệt (window.VCardCore) và trong Node (module.exports) cho scripts/tests/s48_vcard.test.mjs.
'use strict';
(function (root) {
  // id → nhãn + tông màu (token ở CSS: ok / warn / bad / acc / mute)
  const STATUS = {
    edit: { label: 'Đang sửa', tone: 'acc' }, review: { label: 'Chờ duyệt', tone: 'warn' }, run: { label: 'Đang xử lý', tone: 'acc' },
    err: { label: 'Lỗi', tone: 'bad' }, done: { label: 'Đã xuất', tone: 'ok' }, draft: { label: 'Chưa xuất', tone: 'mute' }, gone: { label: 'Mất thư mục', tone: 'warn' },
    unused: { label: 'Chưa dùng', tone: 'mute' }, used: { label: 'Đã dùng', tone: 'ok' }, // video trong Kho (S48 M376)
    given: { label: 'Đã giao', tone: 'ok' }, ungiven: { label: 'Chưa giao', tone: 'mute' }, // bản xuất: giao Thành phẩm chưa (S48 M378)
    fresh: { label: 'Có video mới', tone: 'acc' }, idle: { label: 'Ổn', tone: 'ok' }, // kênh tự động (S48 M378)
    wait: { label: 'Đang chờ', tone: 'mute' }, rev: { label: 'Chờ duyệt', tone: 'warn' }, // việc hàng đợi Tự lái / video kênh
  };
  const ORDER = ['edit', 'review', 'run', 'err', 'draft', 'done', 'gone', 'unused', 'used', 'given', 'ungiven', 'wait', 'fresh', 'idle'];
  const SORTS = [['recent', 'Mới sửa'], ['oldest', 'Cũ nhất'], ['name', 'Tên A–Z'], ['dur', 'Dài nhất']];
  const VIEWS = ['grid', 'list'];

  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const when = it => { const t = Date.parse(it.edited || it.t || ''); return Number.isFinite(t) ? t : 0; };

  function statusOf(it) {
    it = it || {};
    if (STATUS[it.state]) return it.state;
    if (it.gone) return 'gone';
    if (it.current) return 'edit';
    if (it.exported) return 'done';
    return it.open ? 'edit' : 'draft';
  }
  const statusInfo = it => { const id = statusOf(it); return { id, ...STATUS[id] }; };

  // khổ ô ảnh theo khổ video: dọc 9:16, ngang 16:9, vuông 1:1; chưa biết thì ngang (ảnh bìa dự án hay là khung ngang)
  const ratioOf = it => ({ v: '9 / 16', s: '1 / 1', h: '16 / 9' })[it && it.aspect] || '16 / 9';

  // số mục theo trạng thái (chỉ trạng thái có mục), thứ tự cố định để chip không nhảy khi dữ liệu đổi
  function counts(items) {
    const n = {};
    for (const it of items || []) { const s = statusOf(it); n[s] = (n[s] || 0) + 1; }
    return ORDER.filter(s => n[s]).map(s => ({ id: s, label: STATUS[s].label, n: n[s] }));
  }

  // lọc theo chữ (không dấu, mọi từ phải có mặt), trạng thái ('*' = hết), thương hiệu ('*' = hết)
  function filter(items, { q = '', status = '*', brand = '*' } = {}) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return (items || []).filter(it => {
      if (status !== '*' && statusOf(it) !== status) return false;
      if (brand !== '*' && (it.brand || '') !== brand) return false;
      if (!words.length) return true;
      const hay = fold(`${it.name || ''} ${it.set || ''} ${it.kho || ''}`);
      return words.every(w => hay.includes(w));
    });
  }

  // sắp xếp ổn định (không đổi mảng gốc); mục không có giờ sửa xuống cuối khi sắp theo thời gian
  function sort(items, key = 'recent') {
    const k = SORTS.some(s => s[0] === key) ? key : 'recent';
    const a = (items || []).map((it, i) => [it, i]);
    const cmp = {
      recent: (x, y) => when(y[0]) - when(x[0]),
      oldest: (x, y) => (when(x[0]) || Infinity) - (when(y[0]) || Infinity),
      name: (x, y) => fold(x[0].name).localeCompare(fold(y[0].name), 'vi', { numeric: true }),
      dur: (x, y) => (+y[0].dur || 0) - (+x[0].dur || 0),
    }[k];
    return a.sort((x, y) => cmp(x, y) || x[1] - y[1]).map(p => p[0]);
  }

  // mục "không còn" gom riêng, không chiếm ô trong lưới
  const partition = items => { const live = [], gone = []; for (const it of items || []) (statusOf(it) === 'gone' ? gone : live).push(it); return { live, gone }; };

  // lựa chọn của người dùng: đọc từ chuỗi JSON lưu, giá trị lạ về mặc định
  function prefs(raw, defaults = {}) {
    let o = {}; try { o = typeof raw === 'string' ? JSON.parse(raw) : raw || {}; } catch { o = {}; }
    const d = { sort: 'recent', view: 'grid', status: '*', ...defaults };
    return {
      sort: SORTS.some(s => s[0] === o.sort) ? o.sort : d.sort,
      view: VIEWS.includes(o.view) ? o.view : d.view,
      status: o.status === '*' || STATUS[o.status] ? o.status : d.status,
    };
  }

  // 83 → "1:23", 3725 → "1:02:05"; không có thì ''
  function fmtDur(d) {
    d = Math.round(+d || 0); if (!(d > 0)) return '';
    const h = Math.floor(d / 3600), m = Math.floor(d / 60) % 60, s = String(d % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
  }

  const T = { STATUS, ORDER, SORTS, VIEWS, fold, statusOf, statusInfo, ratioOf, counts, filter, sort, partition, prefs, fmtDur };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.VCardCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
