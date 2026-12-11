// S50 M395: đầu vào cố định để so prompt của ai_edit.mjs với mẫu *.txt cạnh file này (chụp trước khi tách playbook).
// Chủ ý đổi lời prompt: UPDATE_GOLDEN=1 node --test scripts/tests/playbook.test.mjs
export async function prompts(E) {
  const word = (w, s) => ({ w, s, e: s + .4 });
  const caps = [{ t0: 0, t1: 4, words: ['Bạn', 'có', 'biết', '90%', 'người', 'mua', 'nhà', 'bị', 'hớ'].map((w, i) => word(w, i * .4)) },
    { t0: 4, t1: 9, words: ['Căn', 'hộ', 'chung', 'cư'].map((w, i) => word(w, 4 + i)) }];
  const cat = { captionStyles: ['slate', 'bubble'], packs: [
    { id: 'basic', name: 'Cơ bản', desc: '', caption: '', base: [], items: [{ type: 'text', label: 'Chữ', ex: { type: 'text', t0: 0, t1: 3, x: 360, y: 300, text: 'Xin chào' } }] },
    { id: 'slate', name: 'Slate', desc: 'Tối giản', caption: 'slate', base: [], items: [{ type: 'title_card', label: 'Tiêu đề', ex: { type: 'title_card', title: 'Mở đầu' } }] }] };
  const lib = { broll: [{ topic: 'nhà', template: 'chart' }], sfx: [{ name: 'whoosh_1', use: 'chuyển cảnh' }], music: [{ mood: 'tech', use: 'nhịp nhanh' }], tpls: [{ name: 'BĐS', pack: 'slate' }] };
  const script = { align: { mode: 'whisper' }, segments: [
    { kind: 'hook', say: 'Bạn có biết 90% người mua nhà bị hớ', t0: 0, t1: 4, mood: 'hồi hộp', screen: ['90% bị hớ'], broll: ['căn hộ'], sfx: [{ name: 'whoosh', at: 'dau' }] },
    { kind: 'cta', say: 'Theo dõi kênh nhé', t0: 4, t1: 9, screen: [], broll: [] }] };
  const sheet = { version: 1, rows: [
    { seg: 0, t0: 0, t1: 4, kind: 'hook', say: 'Bạn có biết', mood: { v: 'suspense', from: 'mark' }, music: { v: 'bed', from: 'auto' }, aroll: { frame: null, take: null, from: 'auto' }, broll: [], sfx: [], screen: [{ text: '90% bị hớ', kind: 'so', from: 'mark' }], lock: false }] };
  const tl = { width: 1080, height: 1920, duration: 9, scenes: [], brand: { name: 'Mẫu' } };
  const wide = { width: 1920, height: 1080, duration: 9, scenes: [], pack: 'slate', face: { x: 640, y: 300 } };
  const full = { goal: 'bán hàng', tone: 'vui', pack: 'keep', density: 'thua', extra: 'ít chữ', learned: { brand: 'Mẫu', extra: 'bỏ emoji' } };
  let shorten = '';
  await E.shortenCuts({ cuts: [{ cut: 'Một dòng…', text: 'Một dòng chữ rất dài', max: 10 }, { cut: 'Hai…', text: 'Hai dòng chữ rất dài', max: 8 }], scenes: [] }, async p => { shorten = p; return {}; });
  return {
    co_ban: E.buildPrompt({ tl, caps, cat, lib, o: { pack: 'auto', density: 'vua' } }),
    kich_ban: E.buildPrompt({ tl: wide, caps, cat, lib, o: full, script }),
    bang_dung: E.buildPrompt({ tl, caps, cat, lib, o: { pack: 'auto' }, script, sheet }),
    viet_ngan: shorten,
  };
}
