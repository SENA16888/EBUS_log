# Website Hành trình từ elog — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quản lý mục Hành trình của einsteinbus.vn trong elog; web đọc dữ liệu công khai từ Firestore.

**Architecture:** elog ghi collection công khai `webJourneys` qua một service có allowlist; web tĩnh
đọc collection đó bằng Firestore REST (không đăng nhập) và thay nội dung HTML hiện có, giữ
nguyên HTML cũ nếu lỗi.

**Tech Stack:** React 19 + TS + Firebase 12 (elog); HTML/JS thuần (ebus_web); test `node --test` + esbuild.

**Spec:** `docs/superpowers/specs/2026-12-10-website-journey-design.md`

## Global Constraints
- Collection: `webJourneys`; project Firestore `ebus-log`.
- Loại: `'school' | 'residential' | 'community'` (khớp `data-category` trên web).
- Quyền: `WEBSITE_VIEW`, `WEBSITE_EDIT`; tab key `website`, nhãn "Website".
- Chỉ ghi các trường trong allowlist; `albumUrl`/`coverImageUrl` chỉ chấp nhận `https:`.
- Web không bao giờ trắng trang khi lỗi mạng/rules.

## Review Focus
- Rules chưa mở → REST trả 403: web giữ HTML cũ, không lỗi console ồn ào (test `fallback on 403`).
- Link Drive dán kèm khoảng trắng / thiếu `https` → được chuẩn hóa hoặc bị từ chối (test `normalizeJourney`).
- Sự kiện 1 ngày (`endDate` rỗng) → dùng `startDate` (test `nextStop`).
- Tên chứa ký tự HTML (`<`, `&`) → hiển thị như chữ, không chèn HTML (test `escape`).
- Nhập điểm cũ hai lần → không tạo trùng (id cố định `legacy-<slug>`).

---

### Task 1: Logic dữ liệu elog (`services/websiteJourneys.ts`)
**Files:** Create `services/websiteJourneys.ts`, `data/legacyWebJourneys.ts`; Modify `types.ts` (thêm `WebJourney`, `WebJourneyCategory`); Test `tests/websiteJourneys.test.mjs`.
**Produces:** `WEB_JOURNEYS = 'webJourneys'`; `normalizeJourney(input: Partial<WebJourney>): WebJourney` (trim, https-only, cắt độ dài, mặc định category `school`); `journeyFromEvent(event: Event): Partial<WebJourney>` (id `event-<id>`, title=name, locationLabel=location, ngày, cover=thumbnailUrl; KHÔNG lấy client/staff/giá); `LEGACY_WEB_JOURNEYS: WebJourney[]`.
- [ ] Test: `normalizeJourney` bỏ `javascript:` URL, trim, không giữ khóa lạ (`client`); `journeyFromEvent` không chứa `client`, `items`, `staff`.
- [ ] Implement, chạy `node --test tests/websiteJourneys.test.mjs` → PASS.

### Task 2: Lưu trữ elog (`services/websiteJourneysPersistence.ts`)
**Produces:** `loadWebJourneys(): Promise<WebJourney[]>`, `saveWebJourney(j): Promise<WebJourney>` (normalize + `updatedAt`), `deleteWebJourney(id)`, `importLegacyWebJourneys(existingIds): Promise<number>` (bỏ qua id đã có). Dùng `initializeAuth` trước khi ghi.

### Task 3: Module UI "Website" (`components/WebsiteManager.tsx`)
Danh sách (lọc Sắp tới / Đã đi / Ẩn), form thêm/sửa, "Lấy từ sự kiện" (select từ `appState.events`), công tắc Hiện trên web, xóa, "Nhập điểm cũ". Đăng ký tab trong `App.tsx`, `Layout.tsx`, quyền trong `accessControl.ts` + `types.ts`.
- [ ] `npm run typecheck` không thêm lỗi so với baseline; `npm run build` OK.

### Task 4: Web đọc dữ liệu (`ebus_web/elog-data.js`)
**Produces:** `window.EbusElog = { parseDocs, nextStop, pastJourneys, escapeHtml, load }`. Trang chủ thay `#diem-dung-tiep-theo` (sau logic cũ trong `script.js`), `case-studies.html` thay lưới `.journey-card`. Test `ebus_web` logic bằng `tests/webJourneysSite.test.mjs` (load file với `globalThis.window`).
- [ ] Test `nextStop` (sớm nhất còn hạn, endDate rỗng), `pastJourneys` (mới nhất trước, chỉ published), `escapeHtml`, `load` trả `null` khi 403.

### Task 5: Kiểm tra
Typecheck, test, chạy dev elog + web tĩnh trong trình duyệt; ghi hướng dẫn rules vào spec.
