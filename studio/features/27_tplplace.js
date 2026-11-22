// S32 M231: sau "Dùng mẫu" (+ Bám lời thoại) graphic của mẫu né mặt đang nói và phụ đề (studio/routes/27_tplplace.mjs →
// scripts/place_auto.mjs --tpl, bộ giải của QC, nhóm grp dời nguyên khối). Mẫu chỉ biết khung, không biết video này. library.js gọi
// Studio.placeTemplate() khi mẫu không bám lời thoại; 27_tplfit.js gọi khi Bám lời thoại xong. Việc khoá timeline, xong thì tải lại.
'use strict';
(() => {
  const S = Studio;
  let busy = false;
  const done = async j => {
    const x = j.out || {};
    if (x.moved && S.TL) await S.reload();
    const left = (x.left || []).length;
    return { text: x.moved ? `Đã dời ${x.moved} graphic của mẫu khỏi mặt / phụ đề${left ? ` · còn ${left} chỗ nên xem lại` : ''} (quay lại bản trước: menu Lịch sử)` : 'Graphic của mẫu không che mặt hay phụ đề',
      toast: x.moved ? `Đã dời ${x.moved} graphic của mẫu né mặt và phụ đề` : '' };
  };
  const fail = j => ({ text: `${j.step || 'Chưa đặt lại được graphic của mẫu'}. Mẫu vẫn giữ vị trí gốc: bấm “Kiểm tra chất lượng” để xem chỗ che mặt / phụ đề.` });
  S.placeTemplate = async () => {
    if (busy) return;
    busy = true;
    try {
      if (!await S.saveNow()) return;
      return await S.jobs.start('/api/tplplace', {}, { kind: 'tplplace', note: 'Dời graphic của mẫu khỏi mặt đang nói và phụ đề, nhóm dời nguyên khối', onDone: done, onFail: fail });
    } finally { busy = false; }
  };
  S.jobs.resumable('tplplace', () => ({ onDone: done, onFail: fail }));
})();
