// S41 M264: một chỗ cho mỗi việc, phạm vi rõ — chip "Đang sửa: …" (RightCore.scope), chỗ nối thư viện Chuyển cảnh áp vào
// (RightCore.joinTarget / nearJoin), mẫu nhãn áp mọi "Áp cho mọi <đối tượng> (N)", và các nhãn đổi tên.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../../studio/features/68_right.core.js');
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('chip phạm vi: clip, chỗ nối, chữ, nhóm, element', () => {
  assert.deepEqual(R.scope({ kind: 'clip', idx: 2 }), { kind: 'clip', label: 'Clip 3' });
  assert.deepEqual(R.scope({ kind: 'clip', idx: 2, junc: true }), { kind: 'join', label: 'Chỗ nối 2→3' });
  assert.deepEqual(R.scope({ kind: 'clip', idx: 0, junc: true }), { kind: 'clip', label: 'Clip 1' }, 'clip đầu không có chỗ nối vào');
  assert.deepEqual(R.scope({ kind: 'line', text: 'Giảm 50%' }), { kind: 'text', label: 'Chữ “Giảm 50%”' });
  assert.equal(R.scope({ kind: 'cap', text: '  một   câu phụ đề rất dài hơn hai mươi bốn ký tự ' }).label, 'Chữ “một câu phụ đề rất dài…”');
  assert.deepEqual(R.scope({ grp: 4 }), { kind: 'grp', label: 'Nhóm 4 element' });
  assert.deepEqual(R.scope({ kind: 'scene', label: 'Thẻ giá' }), { kind: 'elem', label: 'Thẻ giá' });
  assert.equal(R.scope({ kind: 'scene' }).label, 'Element');
  assert.equal(R.scope(null), null);
});

test('chỗ nối thư viện Chuyển cảnh áp vào: đang chọn, chưa chọn thì gần playhead', () => {
  const starts = [0, 3, 7.5, 12];
  assert.equal(R.nearJoin(starts, 0), 1);
  assert.equal(R.nearJoin(starts, 6), 2);
  assert.equal(R.nearJoin(starts, 5.25), 1, 'hoà thì chỗ nối trước');
  assert.equal(R.nearJoin(starts, 99), 3);
  assert.equal(R.nearJoin([0], 1), -1, 'một clip: không có chỗ nối');
  assert.equal(R.nearJoin([], 1), -1);
  assert.equal(R.joinTarget(2, starts, 0), 2, 'clip đang chọn thắng playhead');
  assert.equal(R.joinTarget(0, starts, 11), 3, 'chọn clip đầu → chỗ nối gần playhead');
  assert.equal(R.joinTarget(null, starts, 4), 1);
  assert.equal(R.joinTarget(9, starts, 4), 1, 'chỉ số hỏng → gần playhead');
  assert.equal(R.joinLabel(2), 'Chỗ nối 2→3');
});

test('mẫu nhãn áp mọi: "Áp cho mọi <đối tượng> (N)"', () => {
  assert.equal(R.allLabel('chỗ nối', 3), 'Áp cho mọi chỗ nối (3)');
  assert.equal(R.allLabel('clip', 0), 'Áp cho mọi clip (0)');
  assert.equal(R.allLabel('phụ đề', -2), 'Áp cho mọi phụ đề (0)');
  // không còn nhãn cũ ở cột phải / thư viện
  for (const f of ['../../studio/features/81_clipanim.js', '../../studio/features/82_color.js', '../../studio/features/83_transui.js', '../../studio/studio.js', '../../studio/library.js']) {
    const s = read(f);
    assert.doesNotMatch(s, /Áp cho tất cả|Áp dụng cho mọi clip|Áp dụng bộ lọc này cho mọi clip|cho mọi phụ đề<\/button>/, f);
  }
  const lib = read('../../studio/library.js');
  assert.doesNotMatch(lib, /data-trall|data-flall/, 'thư viện không có nút áp mọi');
  assert.match(read('../../studio/features/83_transui.js'), /S\.allLabel\('chỗ nối'/);
});

test('đổi tên nhãn, bỏ trùng, ⌘K', () => {
  const wf = read('../../studio/features/01_workflow.js'), lib = read('../../studio/library.js'), ck = read('../../studio/features/04_cmdk.js');
  assert.match(wf, /\['aibroll', 'Stock & ảnh AI'\]/);
  assert.match(wf, /\['fx', 'Hiệu ứng khung'\]/);
  assert.match(wf, /\['celem', 'Element Claude tạo'\]/);
  assert.match(wf, /'wf-engines', 'ti-cpu', 'Mô hình AI & giọng đọc'/);
  assert.match(wf, /S\.publishPanel\(\$\('#libbody'\)\)/, 'panel Đăng vẽ thẳng nội dung');
  assert.match(read('../../studio/features/30_audio.js'), /'audioplus', 'ti-adjustments-alt', 'Giọng & trộn'/);
  assert.match(read('../../studio/features/40_reframe.js'), /'dub', 'ti-language', 'Dịch & lồng tiếng'/);
  assert.match(read('../../studio/features/46_agent.js'), /'agent', 'ti-robot-face', 'Telegram & phản hồi'/);
  assert.match(read('../../studio/features/17_longform.js'), /'longform', 'ti-scissors', 'Tách từ video dài'/);
  assert.match(read('../../studio/features/91_fxcat.core.js'), /name: 'Lớp phủ chớp \/ gạt'/);
  assert.doesNotMatch(lib, /'B-roll động'\]/, 'Media không còn tab B-roll động');
  assert.match(lib, /\['kho', 'Từ Kho thương hiệu'\]/);
  assert.match(ck, /NO_CK = new Set\(\['comp', 'wf-mode'\]\)/);
  assert.match(ck, /'Lớp \(danh sách element\)'/);
  const TG = require('../../studio/features/92_tlgroup.core.js');
  const f = Object.fromEntries(TG.FILTERS.map(x => [x[0], x[1]]));
  assert.equal(f.grp, 'Nhóm'); assert.equal(f.media, 'B-roll');
  assert.match(read('../../studio/studio.js'), /noteBlock = o => sect\(`Chú thích cho Claude/);
});
