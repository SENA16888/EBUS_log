# Định danh và phân quyền — Phase 3

**Kết luận.** Luồng nhập số điện thoại hiện tại của EBUS chưa đủ để cấp quyền API biên tập, phê duyệt và phát hành. Phase 3 bổ sung xác minh nhân viên cho V2 trên staging, tái sử dụng danh bạ EBUS, Firebase Auth và quy tắc quyền hiện có.

## Luồng hiện tại và thay đổi

- `App.tsx` chuẩn hóa số điện thoại, tra `userAccounts`, kiểm tra isActive và lưu ID đã chọn trong localStorage. `services/accessControl.ts` tính quyền theo role, phiên bản danh sách quyền và quyền xem phụ thuộc. `services/firebaseService.ts` gọi signInAnonymously khi chưa có Firebase user. Phiên Firebase đó chỉ nhận diện một phiên ứng dụng.
- Khi bật xác thực staging, client dùng token Firebase của người đã xác minh. Nếu cần xác minh bổ sung, nhân viên chọn **Xác minh tài khoản nhân viên** trong tab Nội dung GD. Google popup dùng một Auth instance phụ và bộ nhớ trong tab. Các module đang mở tiếp tục dùng phiên hiện hành. Reload có thể yêu cầu xác minh lại. Chưa nghiệm thu popup hoặc SSO với tài khoản thật.
- Function gọi `verifyIdToken(token,true)` với project đã cấu hình, kiểm tra thu hồi, đối chiếu UID và provider theo binding do máy chủ quản lý. Trường quyền trong token ứng dụng, role hoặc userId do trình duyệt tự gửi đều không cấp quyền. Header tài khoản EBUS chỉ kiểm tra sự khớp nhau. Phiên không hợp lệ trả 401. Danh tính ẩn danh, sai provider, thiếu binding hoặc sai tài khoản trả 403. [Firebase Admin Auth](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- Mỗi transaction đọc lại `userAccounts/{binding.id}` và tính giao của quyền EBUS với rights/sources trong binding. Khóa tài khoản hoặc bỏ quyền module có hiệu lực ở yêu cầu tiếp theo. Xem chi phí và dùng chính sách giá cần quyền máy chủ tương ứng và quyền xem Báo giá. Nguồn R&D, Kho, lớp, sự kiện và các nguồn khác kiểm tra quyền xem riêng. Tài khoản kỹ thuật nếu được duyệt phải ánh xạ provider custom và chỉ có thể đề xuất.
- SQLite pilot chạy loopback với diễn viên giả lập và cookie ký. Function staging không đọc cookie pilot. HMAC/OIDC của dịch vụ SQLite cũ vẫn là đường tương thích local.

## Ma trận quyền tại API

| API | Kiểm tra |
|---|---|
| catalog, detail | view, chọn dữ liệu nhân viên hoặc bản nháp theo quyền/người sở hữu, ẩn dữ liệu riêng |
| change | view + edit/review/test theo lệnh, người sở hữu, version, lý do và kiểm chứng độc lập |
| resources, history | Đọc tài nguyên biên tập cần edit, ghi tài nguyên cần review, history chỉ reviewer hoặc tác giả có quyền. Hạn chế giá vốn. |
| programs, program, estimate | Xem cần view, dự toán cần edit, lưu/gắn cần edit, duyệt độc lập cần review, gửi nhận xét cần feedback và đúng revision trong snapshot |
| delivery-export | view, bản hướng dẫn nhân viên của một lần triển khai |
| distribution | view cùng quyền edit/publish/review/finance thích hợp, tách người soạn và duyệt. Lệnh suggest cần suggest. |
| published/{scope}/{id}, usage | Chỉ bản đã phát hành và còn hiệu lực. Web/family là projection công khai có chủ đích. Kênh khác cần quyền theo phạm vi. Ghi lượt dùng kiểm tra usage và quyền đọc bản phát hành. |

POST yêu cầu JSON và kiểm tra Origin khi có. API giới hạn 256.000 byte cho lệnh, kiểm tra version và ghi audit cùng transaction. Download nội bộ dùng fetch cùng token. Snapshot có thể chứa hướng dẫn vận hành mà nhóm được cấp EDUCATION_VIEW có quyền đọc. Nếu nghiệp vụ yêu cầu tách quyền theo từng đoàn hoặc từng lớp, cần bổ sung ACL đối tượng trước khi triển khai phạm vi đó.

## Thiết lập để nghiệm thu staging sau khi được duyệt

1. Chọn project demo hoặc ID kết thúc bằng `-staging` và xác nhận đây là project tách biệt. Dùng Node 24. Frontend đặt `VITE_EDUCATION_V2=true`, `VITE_EDUCATION_STAFF_AUTH=true` cùng project ID, API key, authDomain và storageBucket của staging. Build chặn cấu hình xác thực thiếu hoặc trỏ sai vùng staging đã quy định trong mã. Đối chiếu appId và sender ID theo web app staging.
2. Đặt `EDU_STAGING_API=true`, `EDU_STAGING_PROJECT_ID` trên function. Dùng Application Default Credentials của service identity được phê duyệt, chỉ trên server. Đề xuất dùng danh tính liên kết ngắn hạn khi cấu hình Vercel. Cần quyền đọc trạng thái Firebase user cho kiểm tra thu hồi, đọc tài khoản/nguồn chuẩn và transaction cho vùng V2. Kiểm chứng quyền thực tế của IAM trên staging. Admin SDK truy cập bằng IAM, độc lập với Firestore client Rules.
3. Chủ hệ thống duyệt danh sách UID, EBUS ID, provider, rights và sources. Đặt JSON của danh sách trong biến server `EDU_STAGING_BINDINGS`. Ví dụ cấu trúc hư cấu cho người chỉ đọc:

```json
[{"subject":"uid-fixture","provider":"google.com","id":"account-fixture","active":true,"rights":["view"],"sources":[]}]
```

4. Xác minh provider được phép, authorized domain của preview và chính sách bảo vệ preview. Rules staging cần bảo vệ userAccounts và ngăn truy cập SDK trình duyệt vào educationV2 và educationV2Audit. Rules trong tests/fixtures chỉ phục vụ emulator cô lập. Tài liệu FIREBASE_SETUP.md trong repo là hướng dẫn, chưa xác minh cấu hình đang áp dụng.

## Bằng chứng và phần chờ

Đã kiểm thử hợp đồng gọi Admin SDK với kiểm tra thu hồi, từ chối anonymous, sai provider, quyền từ client và binding ngừng hoạt động. Emulator kiểm tra thu hẹp quyền nguồn, tài khoản bị khóa, lệnh trái quyền, xung đột 200/409 và rollback cả record lẫn audit. HTTP test bao phủ các nhóm route nội bộ, cùng quy tắc bản phát hành công khai. Chrome kiểm tra lỗi 503, mất kết nối, kết nối lại và dữ liệu nháp. [Kết quả kiểm thử](evidence/education-p3/regression.txt)

Chưa kiểm thử bắt tay Google thực, token đã thu hồi trên tenant thật, IAM/Rules hiện hành, rotation danh tính dịch vụ hay thời gian hết hạn phiên trên thiết bị nhân viên. Chưa có tài khoản/credentials staging được duyệt. Cần chủ hệ thống và người chịu trách nhiệm bảo mật xác nhận các mục này trước pilot có người dùng thật.
