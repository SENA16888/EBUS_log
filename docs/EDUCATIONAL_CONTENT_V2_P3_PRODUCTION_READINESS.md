# Quyết định nghiệm thu Phase 3 — Nội dung giáo dục V2

**Ngày bàn giao 30/11/2026. GO cho nghiệm thu staging giới hạn sau khi chủ hệ thống duyệt môi trường và nhóm thử. NO-GO cho production.** V2 chạy trong tab Nội dung GD của EBUS. Phương án A đã qua kiểm thử với Firebase Admin SDK và Firestore Emulator. Chưa có bản triển khai trên Vercel Preview hoặc production.

## Kết quả bàn giao

| Hạng mục | Trạng thái | Bằng chứng hoặc điều kiện còn thiếu |
|---|---|---|
| Kiến trúc và 8 module EBUS | Đã triển khai đường API staging cùng origin, adapter Firestore và projection nguồn chuẩn. SQLite tiếp tục dùng được cho pilot. | [So sánh A/B/C, chi phí và bảng tích hợp từng module](EDUCATIONAL_CONTENT_V2_P3_ARCHITECTURE.md) |
| Xác thực và phân quyền | Đã triển khai xác minh token, kiểm tra binding, quyền EBUS, tài khoản đang hoạt động, quyền nguồn và quyền từng lệnh. | Đã kiểm thử logic bằng fixture, HTTP và Emulator. Chờ danh tính thử, IAM, Rules và đăng nhập Google thực trên preview. [Rà soát bảo mật](EDUCATIONAL_CONTENT_V2_P3_AUTH_SECURITY.md) |
| Migration | Đã triển khai xuất chỉ đọc có thời điểm, đối soát nguồn/đích và diễn tập phục hồi. | 2 album, 3 dự án mẫu, 0 sai lệch. Số production chưa xác định. Mốc 40 dự án/4 album là quan sát lịch sử. [Báo cáo dữ liệu](EDUCATIONAL_CONTENT_V2_P3_MIGRATION_REPORT.md) |
| UX và vận hành | Đã chạy nhập ý tưởng, biên tập, đóng gói và truy phản hồi về dự án R&D. | 6 ảnh Chrome trên 3 khổ màn hình. Chờ UAT với nhân viên và thiết bị thật. [Ảnh và kịch bản nghiệp vụ](EDUCATIONAL_CONTENT_V2_P3_UX_ACCEPTANCE.md) |
| Hồi quy | Đạt 36/36 test Educational Content, 24/24 test R&D, 1/1 kịch bản Firestore Emulator. Chrome V1/V2 đạt. Hai bản build Vite thành công. | [Đầu ra kiểm thử, build và chẩn đoán TypeScript](evidence/education-p3/regression.txt) |
| Độ bền | Đã kiểm tra hai lệnh cùng version trả 200/409, rollback dữ liệu cùng audit, ngắt mạng khi đang lưu và khôi phục sau restart. | Emulator mới phục hồi 2 album, 3 dự án legacy, 1 snapshot sự kiện, 1 phản hồi và 23 audit. Backup SQLite được phục hồi vào file mới. Chờ diễn tập dịch vụ backup cloud. |
| Production | Bị chặn ở định danh thật, dữ liệu thật, năng lực phục vụ và quyết định vận hành. | Cổng API staging mặc định đóng. Chưa push, deploy, ghi dữ liệu production, thay quyền tài khoản thật, bật V2 toàn hệ thống hoặc đăng ký dịch vụ trả phí. |

Toàn repo còn 66 lỗi TypeScript. Danh sách trước/sau khớp từng dòng kể cả file, vị trí và mã lỗi. Phân bố gồm App 8, AccessManager 1, Dashboard 2, EventManager 2, OrderManager 3, ReportManager 3 và SalesManager 47. Hai build thành công bằng Vite vẫn có cảnh báo bundle lớn. Khi kiểm thử trung gian, bộ R&D phát hiện việc gắn UI xác minh vào service Firebase dùng chung làm hỏng mock. Đã tách mã đăng nhập V2 ra file riêng và chạy lại đủ 24 test R&D.

## Đối chiếu 22 acceptance tests với đặc tả gốc

Mỗi dòng dưới đây là bằng chứng đã chạy ở local. Các dòng có yếu tố dữ liệu, thiết bị, tài khoản hoặc hệ thống nhận thật vẫn cần nghiệm thu trên staging. Các test sử dụng các lớp domain, HTTP và Chrome được ghi rõ để có thể chạy lại đúng phạm vi.

| ID | Điều kiện kiểm tra | Kết quả và giới hạn |
|---|---|---|
| AC-01 | Bảo toàn album và project sau migration | Đạt trên bản sao. Đối chiếu ID, thứ tự, trường thô, URL, bước, BOM và bài học trên SQLite và Emulator. Chờ số liệu thực. |
| AC-02 | Tên trùng, tên tạm, thời lượng lỗi và nhập lặp | Giữ ID riêng và cờ rà soát. Lần nhập thứ hai tạo 0 record. Gặp nguồn khác cùng ID sẽ dừng. |
| AC-03 | Lõi, hai biến thể, đổi tên | Quan hệ ID/revision và mã ổn định trong test domain. |
| AC-04 | Một biến thể trong hai bộ sưu tập | Bỏ một membership vẫn đọc được record và bộ sưu tập kia. Đường ghim chương trình được kiểm tra riêng ở AC-16/17. |
| AC-05 | Tìm tiếng Việt, lọc và reset | Test domain kiểm tra kết hợp các bộ lọc và giá trị thiếu. Chrome tìm không dấu, kiểm tra URL và reset. |
| AC-06 | Nháp thiếu thông tin sau mở lại | Lưu nháp tối thiểu và đọc lại trên SQLite. Chrome tạo ý tưởng bằng tên và mở đúng bản nháp. |
| AC-07 | Từ chối duyệt khi thiếu điều kiện | Máy chủ kiểm tra an toàn, minh chứng và người duyệt độc lập. Form có phần điều kiện còn thiếu. |
| AC-08 | Sửa nháp sau khi đã duyệt | Nhân viên tiếp tục đọc revision đã duyệt. Bản đang biên tập thuộc luồng riêng. |
| AC-09 | Duyệt revision lõi mới | Revision đã ghim của hoạt động giữ ID cũ và hiển thị trạng thái cần rà lại. |
| AC-10 | Nhân viên chỉ đọc gọi lệnh ghi | Đã kiểm tra HTTP, lọc nháp/chi phí/tài nguyên riêng, từ chối account ngừng hoạt động trên Emulator. |
| AC-11 | Cạnh tranh ghi, autosave lỗi | HTTP và Emulator trả 200/409. Chrome giữ nháp khi lỗi 503 và khi offline, lưu lại sau kết nối rồi reload thành công. |
| AC-12 | BOM rời/gói, định mức và tồn | Đã kiểm tra trẻ/nhóm/ca, cách tính khi vật tư chồng nhau, chi phí thiếu và bảo toàn tồn nguồn. |
| AC-13 | Archive, hạn chế chọn mới và restore | Đã kiểm tra lịch sử và khôi phục nháp từ dữ liệu trước đó. |
| AC-14 | Preview, mobile, ảnh hỏng | Chrome kiểm tra preview nhân viên, phần an toàn và fallback ảnh. Ảnh 390×844 kiểm tra tràn ngang. |
| AC-15 | Điều hướng và liên kết EBUS | Chrome mở lại Nội dung GD sau Kho, Elearning và các tab liên quan, mở bài fixture. R&D có bộ hồi quy riêng. |
| AC-16 | Ba slot và thời gian chuyển | Tổng 64 phút trên fixture chuẩn. Chỉ chọn được bản đã duyệt và ghim đúng revision. |
| AC-17 | Điều chỉnh cho lần triển khai | Snapshot giữ hướng dẫn riêng, feedback trỏ đúng revision và hiển thị dự án R&D liên quan. |
| AC-18 | Thiếu thiết bị đồng thời hoặc lệch tổng lịch | Test cảnh báo, phân biệt nhu cầu dự kiến và tồn lúc đọc. Số tồn trong nguồn được đối chiếu trước/sau. |
| AC-19 | Đình chỉ hoạt động đã dùng | Chặn triển khai mới, cảnh báo trên gói, đọc lại được lần triển khai cũ. |
| AC-20 | Xuất đúng đối tượng | Đã kiểm tra projection API, quyền kênh, lọc dữ liệu riêng, từ chối nháp và thu hồi. Chưa có bên nhận thật. |
| AC-21 | Đề xuất của agent | Ghi nhận đề xuất có nguồn và quyết định của người có quyền. Kiểm tra audit và revision đã duyệt. |
| AC-22 | Quay về V1 và đối chiếu migration | Chrome mở thư viện V1 khi tắt cờ. Dry-run và nhập lặp giữ record V2. Dữ liệu tạo riêng trên V2 được giữ ở V2. |

## Checkpoint và phạm vi thay đổi

Nhánh cục bộ **education/v2-phase3-readiness** tách từ `main` ở `85a6653cb90ee2181a80ddb729822aa6edd0e99b`. Tại đầu P3, working tree và index sạch. Toàn bộ mã đã có ở mốc này, gồm Phase 0/P0/P1/P2 và các thay đổi nghiệp vụ trước đó, được coi là baseline. Không quy tác giả cho các thay đổi quá khứ chỉ dựa vào tên file. Phần diff sau mốc này trên nhánh riêng do agent thực hiện cho P3.

- `2101d91` lưu adapter, định danh, migration, UX và kiểm thử.
- `357d033` lưu liên kết phản hồi sự kiện với dự án R&D cùng kiểm thử xuyên suốt.
- Commit bàn giao kế tiếp trên cùng nhánh lưu năm báo cáo, sáu ảnh PNG và log kiểm thử. Có thể tra mã đầy đủ bằng `git log -3 --oneline education/v2-phase3-readiness`.

| Vị trí | File thay đổi ngoài bộ báo cáo và bằng chứng |
|---|---|
| Gốc và API | App.tsx, vite.config.ts, vercel.json, package.json, package-lock.json, api/education-v2.mjs |
| components/education/ | Distribution.tsx, Library.tsx, Programs.tsx, Record.tsx, client.ts, education.css |
| scripts/ | edu-export.mjs, edu-migrate.mjs, edu-reconcile.mjs, edu-references.mjs |
| server/education/ | api.mjs, distribution.mjs, domain.mjs, firebase-identity.mjs, firestore.mjs, native.mjs, pilot.mjs, programs.mjs, resources.mjs, staging.mjs, store.mjs, workflow.mjs |
| services/ | accessControl.ts, education/model.mjs, education/staffLogin.ts |
| tests/ | education-browser.mjs, education-firestore-emulator.mjs, education-firestore-restore.mjs, education-p3.test.mjs, education-scenario.mjs, fixtures/education-emulator.rules, fixtures/education-emulators.json |

## Tái hiện kiểm thử và rollback

Trên máy có Node 24 và Chrome, tại gốc repo, chạy `npm.cmd run test:education`, `npm.cmd run test:rnd`, `node tests/education-browser.mjs --evidence` và `node tests/education-browser.mjs --legacy`. Hai lệnh Chrome dùng loopback và Firebase fixture. Cờ `--evidence` chụp lại ảnh trong thư mục bằng chứng. Firebase CLI cùng Java tương thích cần thiết cho bài tập Firestore. Dưới đây là lệnh cho **project demo cục bộ**, dùng thư mục bản sao mới chưa tồn tại:

```powershell
firebase.cmd emulators:exec --only firestore --project demo-education-p3 --export-on-exit .edu-p3.local/new-rehearsal --config tests/fixtures/education-emulators.json "node --test tests/education-firestore-emulator.mjs"
firebase.cmd emulators:exec --only firestore --project demo-education-p3 --import .edu-p3.local/new-rehearsal --config tests/fixtures/education-emulators.json "node tests/education-firestore-restore.mjs"
```

**Quay về baseline local.** Từ working tree sạch, dùng `git switch main` và kiểm tra `git rev-parse HEAD` nếu muốn trở về đúng mốc trên. Nếu main đã tiến thêm, dùng `git switch --detach 85a6653` để đọc đúng checkpoint. Quay lại bằng `git switch education/v2-phase3-readiness`. Khi lockfile thay đổi giữa các nhánh, cài phụ thuộc của nhánh cần chạy bằng `npm.cmd ci`. Các lệnh chuyển nhánh giữ nguyên checkpoint P3.

**Rollback ở staging nếu sau này pilot được duyệt.** Dừng nhận ghi V2, xuất và kiểm tra bản sao, đóng `EDU_STAGING_API`, tắt hai cờ build `VITE_EDUCATION_V2` và `VITE_EDUCATION_STAFF_AUTH`, build V1 từ commit đã chọn. Người vận hành đã được duyệt kiểm tra đăng nhập, thư viện và các tab liên quan. Giữ dữ liệu V2 để đối soát, đặc biệt các revision và feedback tạo trong pilot. V1 đọc cấu trúc legacy. Khi cần phục hồi dữ liệu, restore vào DB/file tách biệt trước, đối chiếu rồi mới xin duyệt chuyển nguồn. Hoàn tác commit hoặc rollback UI tự thân không phục hồi DB.

## Điều cần chủ hệ thống phê duyệt

1. **Staging và ngân sách.** Chọn project Firebase tách biệt, Vercel Preview, khu vực chạy, danh tính dịch vụ và trần chi phí. Xác nhận cổng API, xác thực frontend và IAM/Rules bằng tài khoản staging.
2. **Tài khoản và nhóm pilot.** Duyệt UID–EBUS ID, provider, quyền nội dung và danh mục từng người. Có ít nhất người biên tập, người kiểm chứng và điều phối viên cho UAT.
3. **Dữ liệu.** Cấp bản xuất đã duyệt hoặc danh tính chỉ đọc, thời điểm chốt dữ liệu, vị trí giữ bản sao và người xử lý sai lệch. Đối chiếu số thật, liên kết và tài liệu vượt ngưỡng trước khi đề nghị nhập.
4. **Vận hành.** Thống nhất ngưỡng độ trễ, tải, mức đọc/chi phí và thời gian/mức mất dữ liệu tối đa chấp nhận được khi khôi phục (RTO/RPO). Đo thực tế trên staging, đặc biệt khi danh mục có thể vượt giới hạn 600 bản ghi mỗi loại đang được liệt kê. Diễn tập rollback và nghiệm thu với nhân viên.
5. **Quyết định phát hành riêng.** Sau kết quả staging, duyệt hoặc từ chối migration production, quyền thật và phạm vi mở cờ. Quyết định hiện tại là **NO-GO cho production**.
