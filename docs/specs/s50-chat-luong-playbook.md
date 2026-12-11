# Spec: chất lượng ổn định qua các khâu và playbook tự nâng cấp

> Loại: Spec. Cập nhật 2026-12-11. Mảng: qc, llm. Roadmap: S50.

Trạng thái: Đã duyệt (2026-12-11) · Cỡ: M · Rủi ro: Medium

## Mục tiêu

Chủ repo đo được chất lượng từng khâu dựng video (take, cắt, dựng, QC, sửa tay) và chỉ đổi playbook khi bộ 3–5 video mẫu có 0 ca kém đi.

## Không làm

- Không tự áp dụng thay đổi playbook khi chủ repo chưa duyệt.
- Không render video trong CI; `benchset.mjs` đợt này chưa tự dựng lại video.

## Tiêu chí xong

- [ ] Bảng điểm không tính khâu thiếu hoặc cũ là đạt — kiểm: `node --test scripts/tests/scorecard.test.mjs`
- [ ] So mốc thoát mã 1 khi có video mẫu kém đi — kiểm: `node --test scripts/tests/benchset.test.mjs`
- [ ] Các mục `M392`–`M397` ở `docs/ROADMAP.md` được đánh `[x]` — kiểm: `rg -n "M39[2-7]" docs/ROADMAP.md`
