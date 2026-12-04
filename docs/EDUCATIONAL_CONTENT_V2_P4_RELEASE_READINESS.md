# Phase 4 · Nghiệm thu và chuẩn bị phát hành Nội dung giáo dục V2

**Ngày 30/11/2026 · NO-GO đưa nhân viên vào staging hôm nay · NO-GO production.** Đã xác thực và liên kết workspace với project Vercel `ebus-log`. Chưa xác minh được Firebase staging, IAM của API và danh sách người thử. **URL staging để nghiệm thu hiện chưa có.** Không có deployment, migration, cấp quyền tài khoản thật hay đăng ký gói trả phí trong đợt này.

| Phần | Đã thực hiện và kiểm tra | Còn thiếu để nghiệm thu |
|---|---|---|
| P4A · Preview | Đọc cấu hình Vercel thật. Đã build giao diện staging và kiểm tra trang đăng nhập ở ba khổ màn hình. | Project ID Firebase staging, xác thực Google Cloud, IAM, nhóm Vercel được phép truy cập, áp dụng Rules staging và kiểm tra URL thực tế. |
| P4B · Dữ liệu | Có công cụ xuất chỉ đọc, lập kế hoạch, backup, nhập nguyên tử, đối soát và khôi phục. Đã chạy trên bản sao giả lập. | Chấp thuận đọc production, danh tính chỉ đọc, kiểm kê thực tế, danh mục tham chiếu staging và đối soát trên cloud. |
| P4C · UAT | Bốn vai trò trên Auth Emulator, kiểm tra quyền API và Rules với client Firebase, thu hồi phiên, đóng kênh phát hành; đã chạy ba luồng nghiệp vụ. | Đăng nhập Google thật của bốn người được mời, thử từ ngoài nhóm, thu hồi phiên thật trên tài khoản UAT, kiểm tra thiết bị và ký nghiệm thu. |
| P4D · Release | Có cấu hình đích production riêng, danh sách tài khoản cho V2 và cổng API phía máy chủ. Chrome đã xác nhận người trong nhóm thấy V2 và người ngoài nhóm thấy V1. | IAM, quyền `userAccounts` trên đích thật, dữ liệu, tải, ngân sách, phương án vận hành và phê duyệt phát hành riêng. |

## P4A · Hạ tầng đã xác minh và cách đưa staging lên

Vercel trả về project `ebus-log` trong team `einstein-bus-verrs-projects`, gói Hobby, framework Vite, Node 24.x, production branch `main`. Đã ghi liên kết project vào `.vercel/project.json` cục bộ. Vercel Authentication có cấu hình `all_except_custom_domains`; OIDC đang bật. Sáu biến thiết lập Firebase Web hiện có cùng phạm vi Preview và Production. Các thông tin này mới xác minh cấu hình project. Chưa kiểm tra được thành viên thực tế của nhóm, quyền trên URL cụ thể, hạn mức còn lại hay khả năng API truy cập Firestore bằng danh tính staging.

**Cập nhật vận hành sau nghiệm thu local, 30/11/2026.** Vercel đã ghi nhận một lần build Preview của nhánh `education/v2-phase3-readiness` tại `c159292`. Log lúc 09:44 giờ Việt Nam cho thấy bước đọc cấu hình Vite dừng vì Preview thiếu đích Firebase riêng và `VITE_EDUCATION_TARGET=staging`. Deployment ở trạng thái `ERROR`. Chưa có URL dùng để nghiệm thu.

Google Cloud và Firebase CLI đã xác thực lại thành công. Google Cloud liệt kê 11 project; Firebase CLI liệt kê 3 project Firebase. Rà Project ID, tên hiển thị và nhãn môi trường chưa xác định được đích UAT riêng. Lọc chính xác chuỗi `ebus-log` trong ID và tên hiển thị được một kết quả trên cả hai dịch vụ: `ebus-log` (EBUS-log, ACTIVE), là project production. Máy này chưa phát hiện ADC cục bộ.

Quản trị viên đối chiếu Project ID trong Firebase Console hoặc tạo project riêng nếu chưa có, dùng ID duy nhất kết thúc bằng `-staging`, ví dụ `ebus-log-staging` nếu còn trống. Bắt đầu với Spark, tạo Firestore Standard / Native `(default)` ở chế độ bảo mật Production mode của **project staging**, đăng ký Web App và bật Authentication → Google. Sau khi chọn đích, chạy `firebase apps:list --project ID_STAGING`. Dùng danh tính staging cho ADC khi chạy công cụ roster hoặc rehearsal. Nếu dịch vụ yêu cầu liên kết billing, dừng để chủ tài khoản duyệt. [Thiết lập project Firebase](https://firebase.google.com/docs/projects/learn-more) · [Các gói Firebase](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)

Công cụ roster và rehearsal dùng ADC trên máy vận hành. Khi đã có quyền impersonation cho service account staging, chạy `gcloud auth application-default login --impersonate-service-account=EMAIL_SERVICE_ACCOUNT_STAGING` với email thật của service account. API trên Vercel cần credential máy chủ riêng gắn đúng Preview và staging như bước 4. [Hướng dẫn ADC của Google](https://docs.cloud.google.com/docs/authentication/use-service-account-impersonation)

Danh sách đề xuất gồm Nhân (Admin), Đạt (Editor), Châm (Reviewer) và Tâm (Coordinator). Đã chuẩn bị roster cục bộ tại `.edu-p4.local/uat-roster.local`; trước khi gán vai trò cần quản trị viên đối chiếu đúng danh tính Google và điền UID Firebase staging đã xác minh. Chưa gán quyền cho người thật.

**Thứ tự triển khai khi có quyền**

1. Đối chiếu ID từ Firebase Console, Firestore database `(default)`, Google provider, ứng dụng Web và ngân sách hiện có. Quy tắc mặc định từ chối mọi truy cập Firestore trực tiếp của client chỉ phù hợp cho project staging dành riêng. Nếu project dùng chung, dừng bước áp dụng Rules và rà soát ảnh hưởng với chủ project.
2. Mục 4 của điều khoản Vercel dành Hobby cho mục đích cá nhân hoặc phi thương mại. Với UAT phục vụ hệ thống vận hành doanh nghiệp EBUS, chọn team Pro đã được chủ tài khoản duyệt. Phiên hiện tại chỉ thấy team Hobby. Phương án một suất triển khai có phí nền tảng 20 USD/tháng, đã bao gồm suất đó và 20 USD tín dụng sử dụng. Viewer miễn phí có thể mở Preview. Nếu một người trong nhóm đã là chủ suất triển khai thì ba người khác dùng Viewer, nếu quản trị hạ tầng là người riêng thì dùng bốn Viewer. Thuế, usage vượt mức và add-on có thể tính thêm. Chủ tài khoản duyệt gói, đối chiếu quyền mở project với nhóm UAT và quản lý lời mời. Ưu tiên project staging trong team Pro hiện có nếu cần giữ riêng V1; sử dụng URL Preview mặc định có Vercel Authentication. [Điều khoản Vercel, mục 4](https://vercel.com/legal/terms) · [Giá và quyền Viewer](https://vercel.com/docs/plans/pro-plan) · [Bảo vệ Preview](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)
3. Điền sáu giá trị của **ứng dụng Web staging** và các cờ trong [mẫu Preview](../config/education-staging/preview.env.example). Dùng override dành cho Preview của nhánh này hoặc cho deployment thử, tránh chỉnh giá trị chung của môi trường đang hoạt động. Build đối chiếu project, auth domain, bucket, App ID và sender ID. API đối chiếu thêm target, `VERCEL_ENV`, project đích và cờ bật riêng. Chỉ mount thư viện EBUS và xác thực Google trên Preview để tránh các luồng khởi tạo tự động của shell EBUS khi mở trang thử.
4. Cấp cho danh tính máy chủ quyền đọc danh tính cần thiết để xác minh/thu hồi phiên và quyền dữ liệu cần dùng trên Firebase staging. API dùng Firebase Admin với ADC đã cấu hình hoặc secret máy chủ `EDU_SERVICE_ACCOUNT_JSON` của đúng project. OIDC ở Vercel cần thêm trust và cầu nối credential phía Google; riêng cờ OIDC chưa đủ để dùng ADC. Tách credential vận hành roster/Rules khỏi runtime. Đối chiếu IAM thực tế vì Admin SDK hoạt động ngoài client Security Rules. [Vercel OIDC với Google Cloud](https://vercel.com/docs/oidc/gcp)
5. Sau khi đối chiếu đích staging và xác nhận Rules chỉ ảnh hưởng môi trường riêng, chạy `firebase deploy --only firestore:rules --project <staging-id> --config config/education-staging/firebase.json`. Đặt Google provider và authorized domain cho đúng hostname thử. Khởi tạo binding trống để đóng quyền ứng dụng trước khi mời người thử.
6. Sau khi xác minh ngân sách cùng bảo vệ truy cập, triển khai Preview từ commit đã nghiệm thu bằng `vercel deploy --target=preview --scope einstein-bus-verrs-projects`. Ghi lại deployment ID, URL mặc định và commit. Kiểm tra trình duyệt ngoài nhóm bị chặn trước khi nhận HTML, asset và API. Người đã qua Vercel nhưng chưa đăng nhập ứng dụng phải bị API từ chối. Khi kiểm tra đạt và roster đã áp dụng, bàn giao chính URL đó cho nhóm.
7. Mỗi người thử dùng Google staging để tạo danh tính Firebase Auth, sau đó quản trị đối chiếu UID với người được mời. File roster riêng chứa mảng đối tượng với `uid`, `accountId` bắt đầu bằng `edu-uat-`, và `profile` tương ứng `admin`, `editor`, `reviewer`, `coordinator`. Chạy `node scripts/edu-staging-roster.mjs <staging-id> roster.local --plan planned-bindings.local`, rồi `--apply applied-bindings.local` sau khi duyệt bản kế hoạch. Hai file đích phải mới. Đặt nội dung bindings đã duyệt vào secret máy chủ `EDU_STAGING_BINDINGS` của Preview, tái triển khai Preview để nhận cấu hình và kiểm tra lại URL bàn giao. Công cụ chỉ tạo tài khoản UAT còn thiếu, giữ bản trùng hoàn toàn và dừng nếu ID đang có dữ liệu khác.

## P4B · Diễn tập dữ liệu, giới hạn và khôi phục

| Chỉ tiêu | Kết quả trên dữ liệu mẫu | Trạng thái dữ liệu thật |
|---|---:|---|
| Album / dự án | 2 / 3, có hai dự án cùng tên với ID riêng | Chưa xuất. 4 album / 40 dự án là số đã quan sát trước đây. |
| Bản ghi sau chuyển đổi | 2 collection, 3 variant, 3 revision | Chờ kiểm kê theo album và ID. |
| Liên kết kho, gói, Elearning bị thiếu | Phát hiện 3 trước khi nạp danh mục mẫu, còn 0 sau khi nạp | Chờ danh mục được cấp phép trên staging. |
| Đối soát và chạy lại | 0 sai lệch. Nhập lần hai tạo 0 bản ghi. Hash sai bị từ chối, nguồn thay đổi cùng ID khiến plan chưa đạt. | Chưa chạy trên bản xuất production. |
| Kích thước | Hồ sơ JSON lớn nhất trong mẫu 773 byte. Vượt 950.000 byte bị từ chối. | Cần đo từng hồ sơ và phần overhead Firestore trên staging. |
| Khôi phục | 8 hồ sơ + 1 audit khôi phục vào database emulator thứ hai. Chạy lại tạo 0. Dừng nếu hash sai hoặc đích có dữ liệu khác. | Chưa diễn tập restore cloud, chưa đo RTO/RPO cloud. |
| Lượt đọc | 5 HTTP GET catalog liên tiếp có 9 yêu cầu đọc và 16 lượt đọc tài liệu ước tính mỗi lần, 93–158 ms, trung vị 133 ms. Danh mục 600 thiết bị mất 123 ms, 601 lượt đọc gồm tài khoản. Bản ghi thứ 601 làm API trả 503. | Chưa có latency theo vùng, chỉ số thanh toán hoặc đo tải đồng thời trên cloud. |

Giới hạn 600 áp dụng cho mỗi danh mục mà adapter đọc nguyên tập. Trang catalog trả ít mục hơn vẫn có thể cần đọc các tập nguồn. Công cụ rehearsal còn chặn trước giao dịch khi tổng số record chuyển đổi cộng audit vượt 450 hoặc JSON vượt 8.000.000 byte. Có thể gặp giới hạn nhập trước mốc 600. Nếu dữ liệu thực vượt ngưỡng thì dừng, thiết kế chia lô có checkpoint và đối soát hoặc truy vấn phân trang có chỉ mục, rồi thử lại trên bản sao trước quyết định phát hành. Số đọc trên emulator là bộ đếm ứng dụng, gồm cả lần đọc tài khoản và lần thử lại khi có. [Giới hạn Firestore](https://firebase.google.com/docs/firestore/quotas)

**Trình tự đối soát bản thật sau khi được cấp phép**

1. Dùng danh tính chỉ đọc mà chủ dữ liệu phê duyệt, Project ID nguồn được xác nhận và token ngắn hạn trong môi trường `EDU_FIRESTORE_READ_TOKEN`. Chạy `node scripts/edu-export.mjs <source-id> education-first.local`. Công cụ chỉ gọi GET trên `educationActivities`, giữ cùng `readTime` qua các trang, xuất vào file mới và báo tổng mỗi album, số chênh so với 4/40 và SHA-256. Giữ dữ liệu xuất trong vùng lưu trữ hạn chế, cùng nhật ký quyền truy cập và thời hạn lưu do chủ dữ liệu duyệt.
2. Gắn danh mục staging đã được cấp phép cho kho, gói và bài học theo đúng ID. Đặt `EDU_STAGING_PROJECT_ID` và `EDU_PRODUCTION_PROJECT_ID` tách biệt. Chạy `node scripts/edu-staging-rehearsal.mjs <staging-id> education-first.local --plan`. Lưu counts, SHA, kích thước, thiếu liên kết, xung đột, bản ghi nhập dư và số nội dung V2 tạo riêng. Giữ các bản cùng tên để người phụ trách đối chiếu.
3. Chốt cửa sổ ghi ở nguồn với chủ dữ liệu và tạm ngừng ghi ở đích rehearsal, kể cả các danh mục tham chiếu. Xuất lần hai vào file mới tại thời điểm chốt. So hai bản theo ID và nội dung, rà thay đổi, mục mới hoặc thiếu, thứ tự và membership. Nếu nguồn đổi, lập lại plan từ **file chốt**. Nếu ID đã nhập có nội dung khác, giữ nguyên bằng chứng và dùng bản sao staging sạch để diễn tập lại. Chỉ cho phép bước nhập khi danh mục, kích thước và số liệu đã đạt.
4. Chạy `node scripts/edu-staging-rehearsal.mjs <staging-id> education-final.local --apply <sha-plan> before-import.local`. Công cụ tạo backup record và audit trước ghi, ghi transaction và đối soát trong transaction. Kiểm tra lại `--plan` sau commit, so số lượng và nội dung từng album/dự án, toàn bộ dữ liệu gốc, thứ tự bước, URL tư liệu, BOM, ID track/lesson và revision. Lưu output, hash backup và kết quả từ lần nhập lặp. Backup module không bao gồm Auth, `userAccounts`, Rules hay danh mục của các module khác.
5. Để diễn tập phục hồi, dùng database/project staging riêng đã xác minh, có tham chiếu và IAM phù hợp. Chạy `node scripts/edu-staging-restore.mjs <restore-staging-id> before-import.local <sha-backup> --plan`, rồi `--apply`. Đặt biến môi trường đích theo project phục hồi. Công cụ so cả audit lẫn hồ sơ, chỉ tạo phần thiếu và dừng khi phát hiện dữ liệu mới hoặc khác. Khi production đã có lượt biên tập mới, giữ các lượt đó để đối soát trước khi chọn phiên bản phục hồi.

## P4C · Phân quyền, kiểm chứng và ba luồng nhân viên

API kiểm tra Firebase ID token kèm trạng thái thu hồi, ràng buộc UID/provider với tài khoản EBUS phía máy chủ, trạng thái và quyền trong `userAccounts`, cùng quyền của từng lệnh và từng nguồn. Đã xác minh coordinator dùng client Firebase thông thường bị từ chối khi đọc hoặc sửa `userAccounts`, role trên máy chủ vẫn là STAFF. Tài khoản không thuộc roster nhận 403, người chưa đăng nhập hoặc bị thu hồi phiên nhận 401. Đường phát hành `distribution`, lấy dữ liệu đã phát hành `published` và ghi lượt dùng ngoài `usage` trả 404 kể cả cho Admin; nút phát hành được ẩn. Export hồ sơ nội bộ theo quyền và phản hồi sự kiện vẫn có trong pilot. [Rules được kiểm ở emulator](../config/education-staging/firestore.rules) · [Hướng dẫn Firebase về kiểm tra Rules](https://firebase.google.com/docs/rules/unit-tests)

| Người thực hiện | Kịch bản đã chạy | Bằng chứng |
|---|---|---|
| Biên tập viên | Tạo ý tưởng gấp giấy bằng tên, mở nháp, kiểm tra autosave, mất mạng, thử lại và reload. | [Nhập nhanh](evidence/education-p4/04-quick-idea.png) · [Biên tập trên tablet](evidence/education-p4/03-tablet-editor.png) |
| Biên tập viên và người kiểm chứng khác | Tạo lõi về trục đối xứng, gửi rà soát khoa học, sư phạm, an toàn, quyền tư liệu. Tạo biến thể ghim revision lõi, ghi thử và duyệt. | [Thư viện desktop](evidence/education-p4/01-desktop-library.png) · [Chi tiết mobile](evidence/education-p4/02-mobile-detail.png) |
| Người lập chương trình, người kiểm chứng, điều phối viên | Ghép hoạt động 15 phút với phần mở và kết trong chương trình 25 phút cho 12 trẻ, duyệt, gắn sự kiện, đối chiếu revision và 12 đơn vị vật tư dự kiến. Gửi phản hồi về đúng hoạt động và dự án R&D. | [Chương trình và nhu cầu](evidence/education-p4/05-program-feedback.png) · [Phản hồi R&D](evidence/education-p4/06-review-feedback.png) |

Ảnh nghiệp vụ dùng thư viện EBUS với dữ liệu giả lập. Ảnh màn hình đăng nhập được chụp từ **bản build staging**, khi Chrome chặn kết nối ra Internet, trước OAuth. Chrome kiểm tra tràn ngang. Google provider trong Auth Emulator dùng danh tính mô phỏng. UAT thật cần chạy lại với tài khoản Google đã mời, xác minh người dùng chỉ có đúng các thao tác của vai trò mình, thu hồi phiên của một tài khoản UAT và kiểm tra yêu cầu API tiếp theo. [Desktop 1440×900](evidence/education-p4/07-staging-login-desktop.png) · [Tablet 834×1112](evidence/education-p4/07-staging-login-tablet.png) · [Mobile 390×844](evidence/education-p4/07-staging-login-mobile.png) · [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth)

## P4D · Phát hành theo nhóm, kiểm thử và rollback

[Mẫu cấu hình production](../config/education-production/production.env.example) có cohort rỗng, bindings rỗng và `EDU_PRODUCTION_API=false`. Build tách đích khỏi Preview. Tài khoản chỉ thấy V2 khi có quyền xem module và có ID đúng trong cohort; API kiểm tra membership độc lập. Trong EBUS, cờ này cũng điều khiển liên kết chương trình ở Sự kiện và Khóa học STEM. Preview thử riêng chỉ mở phần Nội dung GD. Hành vi điều hướng toàn bộ EBUS đã kiểm tra trên shell cục bộ.

| Kiểm thử | Kết quả lần bàn giao |
|---|---|
| `npm run test:education`, `npm run test:rnd` | 39/39 và 24/24 đạt. Bảng 22 AC và phạm vi từng tiêu chí được giữ ở báo cáo P3. AC-20 phát hành ra ngoài cố ý đóng trong pilot, logic gốc vẫn được kiểm thử ở bộ hồi quy. |
| Auth + Firestore Emulator | 1/1 kịch bản tích hợp đạt. Bao gồm phân quyền, migration, restore, nghiệp vụ, các giới hạn và đo đọc qua HTTP. |
| Chrome `--p4`, `--nonmember`, `--legacy` | Đạt ở cả ba chế độ. Kiểm tra điều hướng thư viện, liên kết module, V1/V2 và cổng đăng nhập ở ba kích thước. |
| Vite | Build V1 24,08 s, staging 6,86 s, đích production 16,61 s. Build đích dùng project ID cấu hình cùng thông số web giả lập và cohort mẫu. Chưa xác minh bộ biến môi trường, credential hay Vercel Function runtime trên cloud. Còn cảnh báo chunk trên 500 kB. |
| `npm run typecheck` | Mã thoát 2, còn 66 chẩn đoán. So theo file, mã lỗi, nội dung và số lần lặp, chênh lệch với P3 là 0 khi bỏ vị trí dòng/cột. |

[Bằng chứng kiểm thử và lần đo](evidence/education-p4/regression.txt) · [Đối chiếu đủ 22 acceptance tests tại P3](EDUCATIONAL_CONTENT_V2_P3_PRODUCTION_READINESS.md)

**Rollback vận hành.** Trong staging, ngừng nhận lượt thử và tắt API Preview, quay về bản Preview đã duyệt hoặc rút URL khỏi nhóm thử. Với production tương lai, sau khi được duyệt, ưu tiên phục vụ lại deployment V1 đã biết tốt; hoặc build và phát hành lại với cohort rỗng cùng cổng API production tắt. Cờ Vite được đóng vào bundle nên thay đổi env cần build/deployment tương ứng. Ghi lại checkpoint dữ liệu, hash, số revision và các cập nhật kể từ mốc chốt, phục hồi trên bản sao rồi đối soát trước khi đề xuất chuyển đích. Giữ nội dung mới và audit để truy vết. Chưa kích hoạt bất kỳ bước rollback production nào.

**Checkpoint.** Nhánh `education/v2-phase3-readiness` bắt đầu P4 ở `1f439d8`, working tree sạch. Commit `76d5c16` lưu mã nguồn, cấu hình và test P4. Commit tài liệu kế tiếp trên cùng nhánh lưu báo cáo này, log và chín ảnh. Lấy danh sách chính xác bằng `git diff --name-status 1f439d8..76d5c16` và `git log -2 --oneline education/v2-phase3-readiness`. Để xem lại P3 hoặc P4 khi đang có thay đổi cục bộ, mở worktree riêng ở checkpoint tương ứng.

### Điều kiện GO

- [x] Build, regression, cohort V1/V2, rehearsal và restore trên emulator đã có bằng chứng.
- [ ] Xác minh đúng Firebase staging, IAM, Web App, Google Auth, Rules, dung lượng và hạn mức hiện có. Chủ hệ thống cung cấp roster UAT và xác nhận người có quyền mở Preview.
- [ ] Có URL Preview hoạt động, kiểm tra chặn người ngoài nhóm và xác minh API từ trình duyệt của nhóm thử. Ghi kết quả OAuth, bốn vai trò, thu hồi phiên và ba luồng trên staging.
- [ ] Chủ dữ liệu duyệt quyền đọc production và phạm vi dữ liệu tham chiếu. Lập biên bản counts, hash, delta, restore, hiệu năng và lượt đọc trên staging thật.
- [ ] Chủ hệ thống nghiệm thu xử lý 66 chẩn đoán baseline, giới hạn quy mô và chi phí. Phê duyệt riêng cohort production, cửa sổ chốt, phương án rollback, RPO/RTO và người chịu trách nhiệm.
- [ ] Phê duyệt riêng trước mọi deployment/migration production, thay đổi quyền tài khoản thật hoặc chi phí mới.

**Quyết định hiện tại.** Nhóm sẵn sàng tiếp tục triển khai Preview có kiểm soát khi gỡ được blocker Firebase và quyền truy cập. Chưa có căn cứ để mở pilot cho nhân viên hoặc phát hành production.
