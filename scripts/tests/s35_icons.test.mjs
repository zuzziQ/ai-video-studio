// S35 M241: lưới icon gom nhóm chức năng, mỗi tên một lần, mọi tên có nhóm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const IC = createRequire(import.meta.url)('../../engine/icon.js');
const w = s => s.split(' ');
const sets = [
  { id: 're', label: 'Bất động sản', names: w('area bed bath compass doc building calendar pin phone house car chat key money') },
  { id: 'pod', label: 'Podcast', names: w('doc img vid chart clock bolt user shop link check folder phone laptop spark gear mic alert') },
  { id: 'bc', label: 'Truyền hình', names: w('mail chat feed phone clock book moon heart bolt cup video user star check bell text spark cursor cut chart money home play') },
];
test('mỗi tên một lần, bản của bộ đăng ký trước', () => {
  const all = IC.groups(sets).flatMap(g => g.items), names = all.map(i => i.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.length, new Set(sets.flatMap(s => s.names)).size);
  assert.equal(all.find(i => i.name === 'phone').value, 're:phone');
  assert.equal(all.find(i => i.name === 'mic').value, 'pod:mic');
});
test('có tiêu đề nhóm; tên lạ vào Khác', () => {
  const g = IC.groups([...sets, { id: 'x', label: 'X', names: ['zzz', 'phone'] }]);
  assert.equal(g[0].title, 'Liên lạc');
  assert.deepEqual(g.at(-1), { title: 'Khác', items: [{ name: 'zzz', value: 'x:zzz' }] });
  assert.equal(IC.groups(sets).some(g => g.title === 'Khác'), false);
});
