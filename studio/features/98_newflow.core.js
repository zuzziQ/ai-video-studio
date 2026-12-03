// Lõi thuần cho 98_newflow.js (S46 M362): thẻ "đang tạo dự án" ở trang chủ và nút Tiếp theo bước. Không đụng DOM, test ở Node.
(function (root) {
  /** Nút Tiếp của bước đang mở. steps: [[id, tên], …] theo thứ tự; left: số việc chính chưa đạt.
   *  → { id, label, hint, ready } hoặc null (bước cuối, Cài đặt, hàng đợi Tự lái). */
  function nextStep(steps, cur, left) {
    const list = Array.isArray(steps) ? steps : [], i = list.findIndex(s => s[0] === cur), nx = i >= 0 ? list[i + 1] : null;
    if (!nx) return null;
    const n = Math.max(0, Math.floor(+left || 0));
    const opt = cur === 'prep'; // Chuẩn bị không bắt buộc: không đếm việc còn thiếu
    return { id: nx[0], label: 'Tiếp: ' + nx[1], ready: opt || n === 0,
      hint: opt ? 'Không bắt buộc, có thể bổ sung sau.' : n ? `Còn ${n} việc nên làm ở bước này.` : 'Bước này đã đủ.' };
  }

  /** Thẻ dự án đang tạo từ danh sách thẻ khay việc (Studio.jobs.cards()); view: JobsCore.view.
   *  → { id, name, phase, line, pct } hoặc null. Chỉ việc tạo dự án đang chạy hoặc lỗi; xong thì trang tự mở dự án. */
  function newCard(cards, view) {
    const c = [...(Array.isArray(cards) ? cards : [])].reverse().find(x => x && x.kind === 'new');
    if (!c) return null;
    const v = view(c);
    if (v.phase !== 'run' && v.phase !== 'err') return null;
    return { id: c.id, name: c.name || 'Dự án mới', phase: v.phase, line: v.line, pct: v.pct };
  }

  const api = { nextStep, newCard };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NewFlowCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
