# Kiến trúc Nội dung giáo dục V2 — Phase 3

**Đề xuất A cho đợt staging có giới hạn.** Nhân viên mở cùng tab Nội dung GD trong EBUS. Vercel chuyển yêu cầu cùng origin sang API Node. Firestore giữ hồ sơ V2 và cung cấp các danh mục chuẩn ngay trong giao dịch. SQLite tiếp tục phục vụ pilot ngoại tuyến và diễn tập migration. Chưa có triển khai cloud.

## Ba phương án

| Tiêu chí | A · Vercel + Firestore | B · Vercel + PostgreSQL quản lý riêng | C · Node + SQLite trên ổ lưu bền |
|---|---|---|---|
| Chi phí tham khảo/tháng, USD | Chi phí tăng thêm có thể là 0 trong hạn mức còn dư. Ví dụ gói Pro Vercel từ 20. Đọc/ghi, lưu trữ, egress, backup và phục hồi phụ thuộc vùng và tải. | Ví dụ Supabase Pro 25 cho một Micro với tín dụng compute đi kèm, cộng Vercel và phần vượt hạn mức. | Ví dụ VM DigitalOcean 1 GiB RAM, SSD 25 GiB giá 6. Backup VM hằng tuần thêm 20%, tổng ví dụ 7,20. Cần tính công trực vận hành và bản sao SQLite nhất quán. |
| Phù hợp EBUS | Cùng định danh Firebase, cùng ID tài liệu và nguồn chuẩn. Cần API vì thao tác gồm nhiều hồ sơ và quyền. | Quan hệ và SQL thuận tiện cho báo cáo. Danh mục EBUS ở Firestore nên cần tra hai nguồn hoặc tổ chức đồng bộ. | Dùng trực tiếp mã pilot. Cần máy chủ, TLS, giám sát và cập nhật tham chiếu. |
| Giao dịch, cạnh tranh | Transaction của SDK kiểm tra lại các lần đọc, thử lại khi tranh chấp. Kiểm tra version trong nghiệp vụ vẫn trả 409 cho bản cũ. | Transaction, khóa hàng, unique constraint, optimistic version. Không có transaction chung với Firestore. | WAL, BEGIN IMMEDIATE và version hỗ trợ nhiều người dùng trên một DB. Ghi tuần tự, chỉ một writer tại một thời điểm. |
| Quyền | Token Firebase đã xác minh + binding máy chủ + quyền tài khoản EBUS trong transaction. IAM và Rules cần kiểm tra riêng trên staging. | Cần kiểm chứng cùng token, role DB, kết nối riêng, kiểm tra RLS nếu mở đường truy cập trực tiếp. | Cookie ký hoặc OIDC của dịch vụ. Đội EBUS chịu trách nhiệm khóa, reverse proxy và quyền truy cập volume. |
| Revision, audit, snapshot | Hồ sơ, revision và audit commit cùng nhau. Bản sự kiện ghim revision và hướng dẫn riêng. | Có thể dùng bảng revision, bảng liên kết, audit append-only trong cùng transaction. | Có sẵn bảng records, audit và snapshot trong một transaction. |
| Backup và rollback | Emulator đã xuất và phục hồi trên tiến trình mới. Cloud cần duyệt backup/PITR và phục hồi sang DB tách biệt. Cờ UI cho phép quay về V1. | Backup hằng ngày trong ví dụ Pro, PITR có phí riêng. Cần thử restore và giữ ánh xạ sang Firestore. | SQLite Backup API cho bản sao đang chạy. Cần backup ngoài máy và thử restore, tránh chỉ sao chép file chính khi WAL còn mở. |
| Mở rộng và vận hành | Không cần server thường trực. Cần index, phân trang, quan sát read amplification và giới hạn snapshot. | Mạnh về truy vấn quan hệ, có thể tăng compute. Thêm schema, pool kết nối, secrets, đối soát liên hệ thống. | Phù hợp pilot nhỏ. HA, chuyển volume và mở rộng ghi đòi hỏi thiết kế riêng. |

Các con số trên minh họa cấu hình nhỏ, chưa gồm thuế, công vận hành, SLA hay chi phí hiện có của EBUS. Firestore có hạn mức cho một DB đủ điều kiện trong project gồm 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày, 1 GiB lưu trữ. Backup/PITR/restore tính riêng. Ví dụ 100 lượt tra cứu × 120 document reads × 30 ngày tạo 360.000 lượt đọc/tháng, phải xét thêm phân bố theo ngày và lưu lượng các module khác. Chưa đo mức đọc thực của khách hàng. [Firestore](https://firebase.google.com/docs/firestore/pricing) · [Vercel Pro](https://vercel.com/docs/plans/pro-plan) · [Supabase](https://supabase.com/pricing) · [DigitalOcean](https://www.digitalocean.com/pricing/droplets)

## Đường đi của dữ liệu đã triển khai

1. `App.tsx` chọn V1 hoặc V2. `components/education/client.ts` dùng cùng đường dẫn tương đối cho tra cứu, lệnh và tải JSON theo quyền.
2. `vercel.json` chuyển riêng `/api/education/:route*` sang `api/education-v2.mjs`. Function staging nạp Admin SDK, xác minh nhân viên rồi gọi cùng handler, workflow, programs và distribution như SQLite. Cổng staging mặc định đóng và từ chối môi trường Vercel production.
3. `server/education/firestore.mjs` cung cấp get/all/put/tx/log. Đọc theo ID dùng point read, tra danh sách có giới hạn, nạp trước các revision liên quan theo lô. Domain đồng bộ được đánh giá lại trong cùng transaction khi cần thêm dữ liệu. Chỉ kết quả cuối được ghi. Command body được đọc một lần để chạy lại an toàn. Domain không được thực hiện I/O bên ngoài trong callback này.
4. Mỗi record nằm tại `educationV2/{kind}/records/{sha256(id)}`, giữ nguyên ID nghiệp vụ trong JSON, kể cả ID có dấu gạch chéo. Audit dùng `educationV2Audit`. Nội dung lớn hơn 950.000 byte bị từ chối trước commit. Hành động duyệt, liên kết, phản hồi và phê duyệt giá tiếp tục qua các quyền riêng.
5. Các nguồn của module khác được chiếu thành trường cần thiết, đọc cùng transaction. Adapter từ chối ghi các loại tham chiếu. Phiên SQLite nhận snapshot từ bản xuất đã cấp phép. [Giao dịch Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions) · [Vercel Node runtime](https://vercel.com/docs/functions/runtimes/node-js)

## Tích hợp theo nguồn chuẩn

| Module | Nguồn và dữ liệu sử dụng | Kết quả kiểm chứng local |
|---|---|---|
| Kho hàng | `inventoryItems`, ID, tên, availableQuantity. Nhu cầu đồng thời được tính từ BOM. Snapshot ghi số khả dụng và thời điểm đọc. Kho hàng cung cấp số hiện hành. | Emulator đối chiếu 12 tờ dự kiến, 50 tờ khi đọc và vẫn 50 sau khi ghim. |
| Gói thiết bị | `packages`, ID và các cặp itemId/quantity, giải cấu phần khi dự toán. | Test gói chồng vật tư rời, projection và mở tab. |
| Thiết bị tương tác | `interactiveDevices`, chọn ID/tên trong hồ sơ. | Kiểm tra projection và mở tab. Không gửi lệnh phần cứng. |
| Elearning | `learningTracks`, trackId + lessonId. Mở bài qua callback EBUS, giữ liên kết legacy. | Chrome mở bài fixture và chuyển tab. |
| Nghiên cứu & phát triển | `rdProjects`, chọn dự án từ hồ sơ. Khi đọc phản hồi, truy theo revision hoạt động hoặc lõi để hiện dự án cho người rà có quyền. | Đối chiếu dự án mẫu và phản hồi từ sự kiện. R&D nhận xét trong hàng đợi của V2. Tạo task trong module R&D là quyết định nghiệp vụ riêng. |
| Khóa học STEM | `makerClasses`, ID lớp là nơi triển khai. Chi tiết lớp dùng DeliveryLinks. | Kiểm tra danh mục lớp, mở màn khóa học. Kịch bản xuyên suốt lần này dùng sự kiện. |
| Sự kiện & vận hành | `events`, ID sự kiện, gói đã duyệt và snapshot nội dung cho lần chạy. | Kiểm tra ghim, tải gói, phản hồi và mở màn sự kiện. |
| Báo giá | `quotations`, ID và tên sự kiện cho phép liên kết khi sử dụng chính sách giá đã duyệt. Thông tin khách, hợp đồng và giá nguồn nằm ở module Báo giá. | Kiểm tra danh mục bỏ trường riêng tư, quyền tài chính, chính sách theo revision và mở tab. Chưa thử với chính sách thương mại thật. |

Bản sao SQLite dùng `asOf` từ nguồn. Snapshot đầy đủ có `fullSnapshot:true` đánh dấu ID vắng mặt là ngừng dùng, nguồn bỏ qua trong bản xuất không bị cập nhật. Thời điểm không rõ được hiển thị trên UI. Dữ liệu trong bản chương trình phản ánh lần tính/lưu bản đó, có thể cũ vào ngày diễn ra sự kiện.

## Điểm quyết định tiếp theo

Tập danh sách bị chặn khi vượt 600 tài liệu mỗi loại được liệt kê. Catalog và một số báo cáo vẫn tính facet hoặc lọc trong bộ nhớ. Bản staging cần ghi số lượt đọc, kích thước phản hồi và p95 ở quy mô thật, kể cả lịch sử revision, feedback và danh mục kho. Nếu vượt ngưỡng, bổ sung trường truy vấn, index và cursor trên Firestore. Ghi nhận lại chi phí, độ trễ, xung đột và yêu cầu báo cáo trước khi cân nhắc B. Giữ C cho pilot phục hồi ngoại tuyến.

Chưa xác minh cold start, đóng gói Function trên Vercel, IAM, vùng triển khai, tải nhiều instance, giới hạn response hoặc đơn giá theo tài khoản. Cần phê duyệt ngân sách trước mọi tài nguyên tính phí.
