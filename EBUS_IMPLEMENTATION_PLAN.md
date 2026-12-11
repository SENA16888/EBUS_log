# EBUS — Kế hoạch triển khai hợp nhất (Phase 0)

**Căn cứ:** `EBUS_UNIFIED_SYSTEM_SPEC_V1.0.md` (Pricing Master V1.1, chốt 11/12/2026)
**Phạm vi khảo sát:** repo `EBUS_log` (ebus-log.vercel.app) và repo `ebus_web` (einsteinbus.vn), trạng thái ngày 11/12/2026
**Người lập:** Claude (kỹ thuật) · **Người duyệt:** Nhân (Product owner) và cấp có thẩm quyền

> Tài liệu này là đầu ra của Phase 0. Chưa có dòng code giá nào được viết. Giá V1.1 chưa công khai ở đâu.
> Mọi tên collection/API dưới đây là tên vật lý đề xuất sau khi đã đối chiếu repo thật.

---

## 1. Tóm tắt cho người duyệt

**Kết luận chính**

1. **Giữ nguyên nền tảng hiện có.** elog là React + Vite, dữ liệu trên Firebase Firestore, deploy Vercel. Đặc tả cho phép giữ công nghệ nếu đáp ứng được yêu cầu. Không cần backend thứ hai hay CSDL mới.
2. **Cần thêm một lớp máy chủ mỏng.** Hiện elog *không có server*: mọi phép tính chạy trên trình duyệt. Đặc tả bắt buộc giá phải tính ở server (khách không sửa được). Đề xuất: **Vercel Serverless Functions** trong chính project `ebus-log` (thư mục `api/`). Không tốn hạ tầng mới. Chúng dùng chung một bộ engine TypeScript với màn hình mô phỏng trong elog.
3. **Rủi ro bảo mật lớn nhất (đã có từ trước, không do đợt này gây ra):** elog đăng nhập bằng số điện thoại *kiểm tra ở trình duyệt*. Firestore chỉ yêu cầu "đã đăng nhập ẩn danh", nên **bất kỳ ai có khóa web công khai (nằm sẵn trong bundle JS) đều đọc/ghi được toàn bộ dữ liệu**: lương, khách hàng, báo giá, tài khoản. Nếu nhập cost V1.1 vào như hiện tại, cost cũng lộ theo. Đặc tả yêu cầu "không lộ cost" và "kiểm quyền ở DB rules, không chỉ ẩn nút". Vì vậy kế hoạch có một giai đoạn **bảo mật đăng nhập (Phase 1B)**, bắt buộc xong trước khi mở giá công khai.
4. **Web đang có giá cũ mâu thuẫn V1.1:**
   - Trang chủ và trang Dịch vụ ghi "từ 23,5 triệu, 3 giờ, đến 300 HS, 10 trạm + show". Theo V1.1, 300 HS ROTATION một đợt bị BLOCK (25 HS/nhóm > 15).
   - File `event-stations.js` (ai cũng tải được) chứa 22 trạm với giá cũ, ví dụ Năng lượng điện 1,5tr (V1.1: 1,0tr). Danh sách còn có các trạm đã bỏ: Drone, Rubik AI, Xe thế năng.
   - Các mục này phải được thay bằng dữ liệu từ elog khi giá V1.1 được duyệt công khai. Trước đó, đề xuất gỡ hoặc đổi thành "Gửi yêu cầu báo giá". Đây là quyết định của người duyệt (mục 9).
5. **Đã kiểm tay công thức đặc tả bằng số liệu đặc tả:**
   - G01: cost 6.350.521đ = phí xe đầy đủ 4.680.833 + 4 trạm 1.469.688 + phát sinh 200.000. Giá 9,7tr được nâng lên mức tối thiểu 9,9tr.
   - G03: cost 7.866.146đ.
   - Kết luận: các công thức mục 5 nhất quán với bảng mục 4 và mục 10.

**Cách cho các sếp test sớm mà không vi phạm "không công khai trước khi duyệt"**
- Mỗi giai đoạn deploy lên **Vercel Preview** bằng cách push nhánh lên GitHub. Mỗi nhánh có một URL riêng (dạng `ebus-log-git-<nhánh>-….vercel.app`) để các sếp mở và test thật.
- `einsteinbus.vn` và `ebus-log.vercel.app` (production) không đổi cho tới khi duyệt.
- Phía web có thêm cờ `pricing_public` (mặc định TẮT).

---

## 2. Hiện trạng — kết quả khảo sát

### 2.1. EBUS-LOG (repo `SENA16888/EBUS_log`, Vercel project `ebus-log`)

| Hạng mục | Hiện trạng |
|---|---|
| Kiến trúc | SPA React 19 + Vite 6 + TypeScript, không có thư mục `api/`, không có server. Build tĩnh trên Vercel. |
| Dữ liệu | Firebase project `ebus-log`. Toàn bộ `AppState` (31 khóa) được tải về trình duyệt khi đăng nhập và ghi lại theo kiểu đồng bộ diff từng collection (`services/firebaseService.ts`, `PERSISTED_COLLECTIONS`). Có ngoại lệ ghi riêng theo bản ghi: R&D, thẻ in 3D, Website Hành trình. |
| Đăng nhập | Firebase Anonymous Auth + chọn tài khoản theo số điện thoại trong `userAccounts`, so khớp ở client (`App.tsx handleLoginByPhone`). Không có mật khẩu, OTP hay token có vai trò. |
| Phân quyền | RBAC phía giao diện: `services/accessControl.ts`, khoảng 40 quyền `*_VIEW/_EDIT/_DELETE`, role ADMIN/MANAGER/STAFF, `ACCESS_PERMISSION_VERSION = 8`. Chỉ ẩn/hiện màn hình, không chặn ở DB. |
| Firestore rules | Không có trong repo. Thực tế suy ra từ hành vi (commit `838793f`, REST trả 403 khi chưa đăng nhập): mọi người dùng đã đăng nhập, kể cả ẩn danh, được đọc/ghi. |
| Mẫu public đã có | (1) `printing3dPublicCards`: bản lọc allowlist, đọc bằng token. (2) `services/workshop/publicCatalog.ts`: một document công khai đã lọc. (3) `webJourneys`: Hành trình, trên nhánh `feat/website-journeys`, **chưa merge vào main**. → Mẫu "collection công khai đã lọc" đã được dùng 3 lần; tận dụng cho catalog/giá công khai. |
| Test | `node --test` + esbuild (`tests/*.test.mjs`): R&D, in 3D, báo cáo, Hành trình. Typecheck còn 63 lỗi cũ (đã ghi baseline). |
| Deploy | Vercel nối GitHub `SENA16888/EBUS_log`. Production từ `main`. Env `VITE_FIREBASE_*` trên Vercel. |

**Các module nghiệp vụ liên quan tới đặc tả**

| Đặc tả cần | Đang có trong elog | Đánh giá |
|---|---|---|
| Thiết bị / tồn kho (`asset`) | `InventoryItem` (`inventory` → `inventoryItems`): total/available/inUse/maintenance/broken/lost, `busQuantity`, `rentalPrice`, lifecycle `DEPRECIATION/CONSUMABLE`; nhập kho, kiểm kho, giao dịch xuất/nhập (`transactions`) | **Giữ**. Thiếu nguyên giá, vòng đời, owner EBUS/EH → bổ sung trường tùy chọn ở Phase 2. |
| Gói thiết bị theo trạm (`module_asset_requirement`) | `ComboPackage` (`packages`): items = {itemId, qty}, `packageType EDUCATION/EVENT_SUPPORT`, `packagePrice` | **Giữ, nâng cấp**: mỗi module KS gắn 1 gói. `packagePrice` cũ không dùng làm giá V1.1. |
| Sự kiện, nhân sự, chi phí thực tế (`event`, `actual_cost`) | `Event`: items phân bổ, staff (giờ/ngày/rate, slot theo trạm), `expenses` (9 loại), `otherRevenues`, tạm ứng, checklist, timeline, layout gắn package, `quotationId` | **Giữ**. Đây là phần "actuals" của Phase 4. Chưa có `trip` (một chuyến nhiều sự kiện). |
| Báo giá (`quote`) | `Quotation` thủ công: dòng ITEM/PACKAGE, discount, tax, status DRAFT/SENT/ACCEPTED, liên kết hợp đồng; `services/pricing.ts` chỉ có hàm chiết khấu | **Giữ làm lịch sử** (báo giá cũ không đổi giá). Báo giá V1.1 là loại mới, có snapshot và version. |
| Nội dung trạm / DAVINCI (`workshop_sku`, `bom`) | `workshopProducts` (DV-SP-xxx, trạng thái Đang nhập/Chờ duyệt/Cần bổ sung/Đã duyệt, thời lượng, BOM theo `scope`, bước) + `workshopMaterials`; `standardModules` (MOD-01 Marble Run…, có cờ `published`, tài nguyên PUBLIC/INTERNAL) | **Giữ**. Map 6 SKU V1.1 vào `workshopProducts` theo mã. Đơn giá vật tư chưa có → kit giữ giá dự toán, REVIEW_ONLY. |
| Nhân sự / lương | `employees`, `staffCompensation.ts`, `payrollAdjustments` | Giữ. Engine chỉ dùng định mức CTV của version, không đọc lương cá nhân. |
| Báo cáo | `reportService.ts`, `ReportManager` (xuất Excel tổng hợp sự kiện) | Giữ. Phase 4 thêm so sánh dự toán và thực tế. |
| Website | `WebsiteManager` (Hành trình), nhánh chưa merge | Merge trước, rồi mở rộng thành "Website" chứa cả catalog/giá công khai. |

### 2.2. Einsteinbus.vn (repo `SENA16888/ebus_web`, Vercel project `ebus_web`)

| Hạng mục | Hiện trạng |
|---|---|
| Kiến trúc | HTML/CSS/JS tĩnh, 13 trang, `script.js` dùng chung, không build step. |
| Catalog trạm | `services.html#station-menu` render từ `event-stations.js` (22 trạm). Có trường `price` nhưng **không hiển thị**; file vẫn tải công khai được. |
| Giá đang công khai | Hero trang chủ và "Gói Ngày hội Khoa học tiêu chuẩn: từ 23.500.000đ, đến 300 HS, 10 trạm + show 30 phút" trên `services.html`. |
| Đặt lịch / liên hệ | Google Forms (`data-booking-form`), mailto. Không có yêu cầu nào ghi vào elog. |
| CMS | `admin.html` + `admin-editor.js`: bản nháp trong IndexedDB của trình duyệt; xuất file `event-stations.js` bằng tay. |
| Analytics | `dataLayer.push` (GTM): `open_request_form`, `click_phone`… → dùng làm số đo conversion pilot. |
| Dữ liệu từ elog | `elog-data.js` đọc `webJourneys` qua Firestore REST (nhánh `feat/elog-journeys`, chưa merge). |

### 2.3. Bảng map module (legacy KS ↔ web ↔ elog)

Cột "Gói elog" chưa điền được: dữ liệu `packages` trên production không có trong repo. Phase 1 có bước để OPS chọn gói cho từng mã KS trong giao diện; không tự đoán.

| KS (V1.1) | Tên V1.1 | id trên web hiện tại | Ghi chú |
|---|---|---|---|
| KS-001 | Năng lượng điện | `nang-luong-dien` | |
| KS-003 | Kính hiển vi | `sinh-hoc-tu-nhien`, `microscopy-quest` | 2 thẻ web → 1 module |
| KS-004 | IQ SmartGames | `toan-tri-tue-iq` | |
| KS-007 | Khoang trải nghiệm trên xe | `einstein-bus` | Web bán 2,2tr; V1.1 = cấu hình đã gồm trong phí xe, **không bán riêng** |
| KS-008 | Triển lãm khoa học | `trien-lam-khoa-hoc` | |
| KS-009 | Wood City & bàn rung | `wood-city` | |
| KS-011 | 3D Printing Lab | `3d-printing-lab` | |
| KS-013 | STEM Sports Arena | — | Web đã gỡ trạm này (commit `687ec9d`); V1.1 vẫn bán → cần nội dung web |
| KS-014 | VR – 2 kính | `vr-nghe-nghiep`, `kinh-vr-toan-the-thao` | 2 thẻ → 1 module; khóa dưới 10 tuổi |
| KS-015 | Cánh tay robot | `robot-arm-mini` | REVIEW_ONLY |
| KS-016 | Căn phòng ánh sáng | — | Chưa có trên web |
| KS-018 | AR – Orboot & thẻ 4D+ | `qua-cau-ar-orboot`, `the-ar-4d-plus` | 2 thẻ → 1 (KS-017 đã gộp) |
| KS-019 | Thư viện khoa học | `thu-vien-khoa-hoc-tuong-tac` | DISABLED |
| KS-020 | Science Show 30' | `wow-science-show` | |
| KS-021 | Tablet bổ sung | — | Addon |
| KS-022 | Robot Alpha 1E | `robot-alpha-1e` | |
| KS-023 | Robot Jimu | `jimu-robot-series` | |
| KS-024 | Robot UKit | `ukit-robot-advanced` | |
| KS-027 | Kính thiên văn | — | REVIEW_ONLY |
| KS-028 | Marble Run – MOD-01 | `thiet-ke-ki-thuat` | Gắn `standardModules` MOD-01 |
| KS-031 | Workshop DAVINCI | — | Gắn `workshopProducts` DV-SP-001/002/003/006/007/008 |
| *Đã bỏ* | KS-005 Xe thế năng, KS-025 Drone, KS-026 Rubik AI | `ki-su-che-tao`, `flycam-mini-drone`, `rubik-ai` | Không seed active; gỡ khỏi web khi chuyển catalog |

---

## 3. Giữ lại – nâng cấp – xây mới – tích hợp

| Loại | Thành phần |
|---|---|
| **Giữ nguyên** | Firestore + Vercel; Inventory, Package, Event (staff/expenses/revenue/checklist/layout), Workshop/StandardModule, Report, Quotation cũ (lịch sử), trang thương hiệu/media trên web |
| **Nâng cấp** | `accessControl` (thêm quyền PRICING_*, QUOTE_REVIEW, PRICING_PUBLISH); `ComboPackage` gắn mã KS; `InventoryItem` thêm owner/nguyên giá/vòng đời (tùy chọn); module Website (catalog + giá công khai); `services.html` đọc catalog từ elog; form đặt lịch → tạo yêu cầu trong elog |
| **Xây mới** | Engine giá + công suất (thuần TS, có test); dữ liệu version giá; Pricing Center trong elog; API serverless (public estimate/recommend/request, admin publish); hộp thư yêu cầu báo giá; trình cấu hình báo giá trên web; `trips` (chuyến nhiều sự kiện) ở Phase 4 |
| **Tích hợp** | Báo giá được chấp nhận → tạo `Event` (dùng luồng `quotationId`/`isOrderCreated` đã có) → phân bổ gói thiết bị và nhân sự như hiện nay → actuals qua `expenses`/`otherRevenues` |

---

## 4. Kiến trúc đích (ít thay đổi nhất)

```
einsteinbus.vn (tĩnh) ──fetch──► ebus-log.vercel.app/api/public/*  (Vercel Functions, Node)
                                          │ firebase-admin (service account, chỉ ở server)
EBUS-LOG (SPA) ──Firebase SDK + Auth────► Firestore ◄──┘
        │                                  ├─ pricingVersions/{code}      (nội bộ: tham số, cost, giá, rule)
        └─ /api/admin/* (token Firebase)   ├─ catalogModules/{ksCode}      (nội bộ: module + revisions + gói)
                                           ├─ publicPricing/active         (CÔNG KHAI: DTO allowlist, chỉ giá)
                                           ├─ quotes/{id}                  (server ghi; snapshot bất biến)
                                           └─ quoteRequests/{id}           (yêu cầu review + liên hệ)
```

- **Engine dùng chung**: `services/pricingEngine/` là TypeScript thuần, không phụ thuộc Firebase. Giao diện mô phỏng trong elog import trực tiếp, và `api/` cũng import. Mọi phép tính tiền dùng số nguyên VND; tỷ lệ lưu bps; làm tròn tường minh từng bước như đặc tả.
- **Public API** chỉ đọc version `PUBLISHED`, trả DTO đã lọc (không cost/margin/commission/kho thô/tên nhân sự). Payload khách gửi giá/chiết khấu bị bỏ qua và tính lại (S02).
- **Quote token**: 32 byte ngẫu nhiên; chỉ lưu hash. Link dạng `#q=<token>` để token không lọt vào log (giống thẻ in 3D).
- **Rate limit / idempotency**: giới hạn theo IP ở function, cộng `idempotencyKey` cho tạo quote/yêu cầu.
- **Vì sao không dùng Cloud Functions/Supabase**: Cloud Functions cần nâng gói Blaze, còn Supabase là CSDL thứ hai. Vercel Functions nằm sẵn trong project đang deploy, cùng repo, preview theo nhánh.

**Cần người dùng cung cấp:** một Firebase service account (JSON) đặt vào biến môi trường Vercel `FIREBASE_SERVICE_ACCOUNT` (Preview + Production). Đây là secret; Claude không tạo và không xem nội dung.

---

## 5. Kế hoạch theo giai đoạn

Ký hiệu: ☐ việc cần làm · **Phụ thuộc** · **Nghiệm thu**. Mỗi giai đoạn kết thúc bằng một Vercel Preview để các sếp test.

### Phase 0.5 — Dọn nền (nhỏ)
- ☐ Merge `feat/website-journeys` (elog) và `feat/elog-journeys` (web) sau khi chủ sở hữu duyệt; mở rule đọc `webJourneys`.
- ☐ Ghi baseline typecheck; thêm script `npm test` chạy toàn bộ `tests/*.test.mjs`.
- ☐ Thêm thư mục `api/` + `vercel.json` (rewrite SPA không nuốt `/api`), một endpoint `GET /api/health`.
- **Phụ thuộc:** service account trên Vercel (cho bước health đọc Firestore).
- **Nghiệm thu:** Preview chạy, `/api/health` trả version; app cũ không đổi hành vi.

### Phase 1A — Data master + engine thuần *(ưu tiên cao nhất)*
- ☐ Kiểu dữ liệu `PriceVersion`, `PricingParams` (toàn bộ khóa 4.1), `ModulePrice` (21 dòng 4.2), `ModuleRevision` (4.3, 4.4), `WorkshopSkuPrice` (4.5, phí cụm 900k/1,35tr/1,8tr), `ValidationIssue` (BLOCK/REVIEW/WARN/INFO + reason code + message public/internal).
- ☐ Seed V1.1 trạng thái `APPROVED_INTERNAL` (không `PUBLISHED`). Seed 10 mã bỏ/gộp làm alias không active. Không ghi đè dữ liệu cũ.
- ☐ Engine `quote()` theo pseudo-code 5.4:
  - cost xe nội thành và tỉnh (5.1, 5.3);
  - CTV theo giờ (130k/160k/310k);
  - station full cost = trực tiếp + trọng số × 206.250;
  - price lines (LAUNCH_LOCAL/PROVINCE, STATION, EXTRA_WAVE, SHOW, WORKSHOP_SERVICE/KIT, CUSTOM, ENGLISH, BILINGUAL, TABLET, RENTED_VR, GIFT_3D, EXTERNAL, ADJUSTMENT);
  - floor = cost/(1−margin−commission) làm tròn lên 100k;
  - min 9,9tr;
  - breakdown điều chỉnh không cộng trùng.
- ☐ Tách `publicDto()` khỏi snapshot nội bộ.
- ☐ Test tự động: **P01–P14**, fixture **G01–G08** (giá đúng bước 100k, cost lệch ≤1đ), biên đầu vào (HS 0/âm, tuổi đảo, ngày quá khứ, JSON sai).
- **Phụ thuộc:** không, chạy song song với 1B.
- **Nghiệm thu:** toàn bộ test xanh; G01 = 9.900.000 (điều chỉnh 200k), G03 = 14.000.000, G06 = 29.900.000 không có LAUNCH_LOCAL.

### Phase 1B — Bảo mật đăng nhập và rules *(bắt buộc trước khi công khai giá)*
Trạng thái: code xong trên nhánh `feat/auth-1b`. Còn bật Google trong Firebase, chạy thử, rồi khóa theo [docs/AUTH_1B_ROLLOUT.md](docs/AUTH_1B_ROLLOUT.md).
- ☑ Đăng nhập nhân sự bằng Google Sign-In (đã chốt). Map vào `userAccounts` qua trường `email` mới. Tài khoản dev `0000` chỉ ở `npm run dev`.
- ☑ Thay cho custom claims: collection `staffAccess/{email}` (vai trò, quyền, hoạt động) do elog tự đồng bộ khi người có `ACCESS_MANAGE` mở app. Không cần server hay service account; rules đọc trực tiếp.
  - ACCESS_MANAGE không tự nâng lên ADMIN được.
  - Mục tạo tay trong Console không bị app động tới.
- ☑ `firestore.rules` trong repo:
  - nội bộ chỉ cho nhân sự đang hoạt động;
  - `pricingVersions`/`catalogModules` cần `PRICING_VIEW`/`PRICING_EDIT`;
  - `publicPricing`, `publicLive`, thẻ in 3D, catalog workshop, `webJourneys` đã đăng cho mọi người đọc (chỉ theo id, không liệt kê được);
  - `quotes`/`quoteRequests` chỉ server ghi.
- ☑ Trang LIVE công khai đọc bản rút gọn `publicLive/{eventId}` thay vì toàn bộ dữ liệu.
- ☑ Chạy song song: đăng nhập số điện thoại còn tới khi đặt `VITE_LEGACY_PHONE_LOGIN=false`. Rules cũ để rollback ở `firestore.rules.legacy`.
- ☐ Storage rules (âm thanh phát thanh) chưa khóa: làm sau.
- **Nghiệm thu:** `npm run test:rules` (7 nhóm, Firestore emulator): ẩn danh không đọc được `employees`, `pricingVersions`, `quotations`; nhân viên STAFF không đọc được cost; trang công khai vẫn đọc được `publicPricing`, `publicLive`. *(Đạt.)*

### Phase 1C — Pricing Center trong elog (admin)
- ☐ Module mới "Bảng giá" (quyền `PRICING_VIEW/EDIT/APPROVE/PUBLISH`), gồm các tab:
  - Tham số;
  - 21 module (giá chốt, cost, billing unit, booking mode, public eligible);
  - Công suất & CSVC;
  - SKU DAVINCI;
  - Danh sách version (draft/approved/published, người duyệt, ngày áp dụng, lý do đổi).
- ☐ Sửa chỉ trên bản **draft** (tạo từ version có sẵn); version đã publish không sửa được. Ghi `auditLogs` với lý do.
- ☐ **Mô phỏng báo giá**: nhập HS/tuổi/thời lượng/địa điểm/trạm → bảng line + cost + biên + lý do BLOCK/REVIEW. Đây là công cụ để các sếp test V1.1 sớm nhất.
- ☐ Gắn mỗi mã KS với `ComboPackage` (gói thiết bị) và nội dung (`standardModules`/`workshopProducts`).
- **Phụ thuộc:** 1A. Với dữ liệu cost thật thì cần 1B trước khi nhập lên production.
- **Nghiệm thu:** 8 kịch bản G01–G08 nhập trong mô phỏng ra đúng giá đặc tả; sửa draft không ảnh hưởng version đang active.

### Phase 2 — Công suất, tài nguyên, giữ lịch
- ☐ Scheduler ROTATION: chia nhóm ≤ commit, lịch slot (20' + 2' đổi), chứng minh mọi nhóm qua đủ loại trạm, không trùng instance (Q04, Q05). FREE_FLOW (throughput, không cam kết đủ trạm), SHOW (≤300 auto, 301–500 review, >500 block), WORKSHOP (cụm ≤40, 1 CTV/10 HS, 1 bàn/2 HS), khoang xe ≤6.
- ☐ Kiểm pool dùng chung theo khoảng thời gian: tablet (10 EBUS; EH không tự cộng), VR (≤4 cặp), robot, bàn rung (Q07, C02, C03, C06).
- ☐ Luật an toàn không override được: VR <10 tuổi block (Q08), CSVC chưa xác nhận → REVIEW (Q12).
- ☐ Availability từ `InventoryItem` (available − đang phân bổ cho sự kiện trùng ngày) + lịch xe (sự kiện đã xác nhận). **MVP chỉ "gửi yêu cầu"; OPS duyệt lịch**, chưa giữ chỗ tự động (đặc tả 8.2 cho phép khi chưa có reservation atomic).
- ☐ Test C01–C12.
- **Phụ thuộc:** 1A; OPS map gói thiết bị và số lượng thật.
- **Nghiệm thu:** 100 HS/5 trạm → BLOCK kèm gợi ý (chia đợt/thêm trạm/chuyển FAIR); 11 tablet → BLOCK; lịch mẫu 75 HS khớp bảng 6.3.

### Phase 3 — Trình cấu hình báo giá trên einsteinbus.vn
- ☐ API: `GET /api/public/catalog`, `POST /api/public/quotes/estimate`, `POST /api/public/quotes/recommend` (tối đa 3 cấu hình: tiết kiệm/cân bằng/chuyên sâu), `GET /api/public/quotes/:token`, `POST /api/public/quotes/:token/request-review` (liên hệ + đồng ý xử lý dữ liệu).
- ☐ Web (HTML/JS thuần, giữ style hiện tại), trang mới `bao-gia.html`:
  - Hai cách bắt đầu: (A) tự chọn trạm, (B) nhập nhu cầu/ngân sách.
  - Kết quả hiển thị: line, tổng chưa VAT, giá/HS, cọc 50%, lịch mẫu, CSVC, lý do có thể hành động. Hỗ trợ in.
- ☐ `services.html` đọc catalog từ API. Gỡ `price` khỏi `event-stations.js`; thẻ của 3 trạm đã bỏ redirect sang trạm thay thế.
- ☐ Cờ `pricing_public`:
  - TẮT: trang báo giá chỉ mở trên Preview hoặc với `?preview=<mã>`; production hiện "Gửi yêu cầu báo giá".
  - BẬT: chỉ khi version được PUBLISHED.
- ☐ Hộp thư "Yêu cầu báo giá" trong elog: lọc BLOCK/REVIEW, duyệt/không duyệt có lý do, chuyển thành `Event` (luồng `quotationId` sẵn có).
- ☐ Test S01–S06; E2E mobile và desktop.
- **Phụ thuộc:** 1A, 1B (rules), 1C (publish), Phase 2 cho trạng thái khả thi.
- **Nghiệm thu:** Preview demo đủ 8 case, case lỗi có giải thích; sửa giá trong request bị bỏ qua; khách A không mở được báo giá của khách B.

### Phase 4 — Chuyến, actuals, pilot, phát hành
- ☐ `trips`: nhiều sự kiện một chuyến, phân bổ cost tuyến (tổng phân bổ = cost gốc), giảm chuyến sau ≤30% phí khởi hành (Q03, P13).
- ☐ So sánh dự toán và thực tế từ `expenses`/`staff`/`otherRevenues`; trạng thái UNKNOWN / ZERO_CONFIRMED / RECORDED (D01, D02). Báo cáo KPI 12.1.
- ☐ Pilot đơn thật; đo tỷ lệ estimate tự động, review, conversion, variance >10%.
- ☐ **Phát hành:** APPROVER bấm Publish V1.1 → bật `pricing_public` → merge vào `main` hai repo → production. Rollback: chuyển active về version trước hoặc tắt cờ (không cần deploy lại).
- **Nghiệm thu:** Definition of Done mục 12 của đặc tả.

### Thứ tự và phụ thuộc

```
0.5 ──► 1A ──► 1C ──► 2 ──► 3 ──► 4
         │      ▲            ▲
         └─ 1B ─┴────────────┘   (1B phải xong trước khi nhập cost thật lên production và trước 3)
```

**Ước lượng thô (tính theo phiên làm việc với Claude, chưa gồm thời gian duyệt và nhập dữ liệu của các bộ phận):** 0.5: 1 · 1A: 2–3 · 1B: 2–3 · 1C: 3–4 · 2: 3–5 · 3: 4–6 · 4: 3–5. Con số chỉ để xếp lịch; sẽ chỉnh sau mỗi giai đoạn.

---

## 6. Migration, an toàn dữ liệu, rollback

- Toàn bộ dữ liệu giá là **collection mới**; không sửa `quotations`, `packages`, `events` cũ. Gắn mã KS vào gói chỉ thêm trường (`ksCode?`), không đổi id.
- Seed chạy idempotent với id cố định (`V1.1`, `KS-001`…) và có chế độ dry-run in ra diff. Trước khi seed: export Firestore (Console → Export, hoặc `gcloud firestore export`).
- Đổi rules: lưu bản cũ trong repo (`firestore.rules.previous`) để dán lại khi lỗi.
- Báo giá cũ giữ nguyên giá. Báo giá V1.1 lưu snapshot bất biến (request, cấu hình, line, cost nội bộ, version).
- Preview và production dùng chung project Firebase (chỉ có một). Bản ghi tạo từ Preview gắn `environment: 'preview'`. Màn hình nội bộ lọc theo trường này. Nếu muốn tách hẳn → tạo project Firebase staging (mục 9).

---

## 7. Feature flags và trình tự deploy

| Cờ | Nơi lưu | Mặc định | Tác dụng |
|---|---|---|---|
| `pricing_public` | `publicPricing/active.enabled` | TẮT | Web hiện báo giá tự động hay chỉ "Gửi yêu cầu" |
| `pricing_center` | quyền `PRICING_VIEW` | chỉ ADMIN | Ẩn module Bảng giá với người khác |
| `auto_quote_modules` | `bookingMode` từng module | theo bảng 4.2 nhưng chưa publish | Module REVIEW_ONLY/DISABLED không vào cấu hình tự động |

Trình tự mỗi giai đoạn:
1. Code trên nhánh `feat/pricing-<phase>`, test xanh.
2. Push nhánh → Vercel Preview (elog + web) → gửi link các sếp test.
3. Duyệt → merge `main`. Cờ vẫn TẮT nên production không lộ giá.
4. Chỉ ở Phase 4: Publish + bật cờ.

---

## 8. Dữ liệu chưa có (không chặn viết code, chặn mở bán tự động)

1. Gói thiết bị thật cho từng KS trong elog (OPS map); số robot/bảng/LED/tablet UKit/bàn rung.
2. Nguyên giá, vòng đời tài sản; lương tài xế có trùng CORE không (Finance).
3. BOM Science Show và DAVINCI: đơn giá vật tư, mẫu thử; quà 3D.
4. Giá thuê VR, Anh ngữ, phòng, tuyến tỉnh thực tế.
5. Thời gian reset/vệ sinh đo thực tế; diện tích từng trạm.
6. Ngày hiệu lực công khai, chính sách VAT, điều khoản hủy/cọc, hạn báo giá (đề xuất 15 ngày, chưa chốt).
7. Nội dung web cho KS-013, KS-016, KS-021, KS-027 (chưa có thẻ).

---

## 9. Quyết định cần người duyệt chốt

1. **Phương thức đăng nhập nhân sự (Phase 1B):** Google Sign-In (miễn phí, cần mỗi nhân sự có Gmail) hay số điện thoại + OTP (quen thuộc, có phí SMS theo gói Firebase). *Đề xuất: Google Sign-In.*
2. **Giá cũ đang công khai trên web** ("từ 23,5 triệu, 300 HS"): giữ tới khi V1.1 publish, hay gỡ ngay thành "Gửi yêu cầu báo giá"? *Đề xuất: gỡ con số "300 HS" vì mâu thuẫn công suất V1.1; giữ "Liên hệ báo giá".*
3. **Môi trường test:** dùng chung Firebase với cờ `environment: 'preview'`, hay tạo project Firebase staging riêng (sạch hơn, cần tạo và cấu hình)? *Đề xuất: dùng chung cho tới Phase 3.*
4. **Service account cho Vercel Functions:** người có quyền Firebase tạo và dán vào Vercel env.
