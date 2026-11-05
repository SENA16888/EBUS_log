# Nghiên cứu & phát triển — bàn giao đợt 1

Ngày kiểm tra: 05/11/2026. Nền triển khai: `main`, commit `82c45de03db84eb8f56fca464d9ac180afaf8b83`. Checkout sạch trước khi bắt đầu. Thay đổi hiện để trong working tree để review; chưa commit, push hoặc triển khai production.

## Chức năng

- Menu **Nghiên cứu & phát triển** trên desktop/mobile, ba tab **Điều hành**, **Dự án**, **Việc của đội**.
- Mục tiêu năm/quý/tháng, mục tiêu cấp trên, chỉ tiêu/kết quả, ưu tiên tháng tối đa ba mục hiển thị và cảnh báo khi chọn nhiều hơn.
- Tạo nhanh/sửa dự án; nhóm sản phẩm, người phụ trách từ danh mục nhân sự, đầu ra, hạn, tiêu chí nghiệm thu, mục tiêu liên kết, bước tiếp theo. Ý tưởng chưa chốt được để trống người/hạn.
- Công việc có người chịu trách nhiệm chính, người phối hợp, hạn giờ Việt Nam, trạng thái, vướng mắc, người theo dõi/ngày kiểm tra phản hồi, kết quả bàn giao và URL minh chứng. Nghiệm thu cần quyền riêng và thông tin xác nhận.
- Bộ lọc kỳ, nhóm, người phụ trách, mục tiêu, giai đoạn, trạng thái; phạm vi việc của tôi/theo người/toàn đội. Việc đến hạn, quá hạn, chờ phản hồi, chờ quyết định/nghiệm thu.
- Ghi nhận tiến độ/quyết định theo dự án; liên kết tham khảo tới dữ liệu hiện có bằng ID và tài liệu bằng URL. Liên kết không thay đổi kho, sự kiện hoặc chi phí của module khác.
- Xem trước và sao chép báo cáo text theo bộ lọc. Chỉ chọn dữ liệu R&D và tên người phụ trách; không lấy số điện thoại, hồ sơ học viên hoặc học phí từ các danh mục khác.
- Các ô tiền/giờ có thể bỏ trống; số 0 khác với chưa nhập. Chi phí nhập tay được ghi rõ phạm vi riêng của R&D.

Không tự nâng giai đoạn sản phẩm khi hoàn thành công việc hoặc kết thúc dự án. Xác nhận “Sẵn sàng triển khai”/“Đã kiểm chứng”, readiness nâng cao, nhập JSON và tích hợp AI thuộc đợt tiếp theo, chưa mở trong bản này.

## Lưu dữ liệu và phân quyền

Bốn collection: `rdGoals`, `rdProjects`, `rdTasks`, `rdUpdates`, mặc định rỗng. ID/thời điểm tạo được giữ ổn định. Dùng transaction và metadata phiên bản của cơ chế Firebase hiện có.

R&D tải từ máy chủ khi người được cấp quyền mở module; hiển thị thời điểm tải thành công. Tải lại chỉ áp dụng khi cả bốn collection tải thành công. Form có thao tác **Tải dữ liệu mới, giữ bản nháp**. Phiên bản của bản nháp không được tự thay bằng phiên bản mới, nên người dùng phải đối chiếu và mở lại bản ghi mới nhất khi có xung đột.

Lưu R&D chờ máy chủ xác nhận rồi mới cập nhật state/đóng form. Lỗi mạng, xung đột phiên bản và bản ghi bị xóa đều báo lỗi, giữ bản nháp. Hàng đợi autosave toàn app bỏ qua R&D để không ghi lại dữ liệu cũ. Khởi tạo/tải dữ liệu vận hành cũ cũng tách khỏi các collection R&D mới.

Quyền `RND_VIEW`, `RND_EDIT`, `RND_APPROVE`, `RND_ARCHIVE` được quản lý trong màn phân quyền hiện có. ADMIN theo quy ước hiện tại; MANAGER/STAFF không tự được cấp R&D. Sửa cần VIEW + EDIT; nghiệm thu cần thêm APPROVE; chuyển trạng thái lưu trữ cần thêm ARCHIVE. Bản đầu quản lý toàn module theo các quyền được cấp, chưa có chế độ bảo mật nhân viên chỉ sửa nhiệm vụ của mình.

## File thay đổi

| File | Nội dung |
| --- | --- |
| `App.tsx` | Nối tab/state, tải riêng R&D, handler kiểm tra quyền và lưu có xác nhận |
| `components/Layout.tsx` | Menu desktop/mobile, điều kiện quyền, cuộn sidebar |
| `components/ResearchDevelopmentManager.tsx` | Điều hành, danh sách, chi tiết, báo cáo và ghi nhận |
| `components/researchDevelopment/Editors.tsx` | Form mục tiêu/dự án/công việc, giữ bản nháp và báo lỗi |
| `components/researchDevelopment/common.tsx` | Thành phần form/modal, nhãn và định dạng |
| `types.ts` | Entity, quyền và AppState optional |
| `services/researchDevelopmentService.ts` | Chuẩn hóa, kiểm tra nghiệp vụ, lọc, xử lý hạn, báo cáo |
| `services/firebaseService.ts` | Đăng ký collection, tải server, transaction R&D và loại trừ autosave |
| `services/accessControl.ts` | Nhóm quyền R&D và phụ thuộc quyền |
| `tests/researchDevelopment*.test.mjs` | Kiểm thử nghiệp vụ và persistence bằng Firebase giả lập |
| `package.json` | Lệnh `typecheck` và `test:rnd`; không thêm dependency |

## Kết quả kiểm tra

- `npm run build`: đạt trước và sau thay đổi. Các cảnh báo bundle lớn, import động/tĩnh của thư viện PDF đã có từ baseline.
- `npm run test:rnd`: **24/24 đạt**. Bao gồm quyền, hạn theo múi giờ Việt Nam, phân biệt tiền trống/0 và Firestore null, chặn nâng giai đoạn, minh chứng/nghiệm thu, bộ lọc báo cáo, liên kết mất, lỗi lưu, hai phiên sửa cùng bản ghi, bản ghi bị xóa, tải lại và loại trừ autosave/khởi tạo.
- `npm run typecheck` (`tsc --noEmit`): **chưa đạt toàn dự án**. Baseline có 67 lỗi; sau thay đổi còn 66 lỗi cũ, không thêm lỗi mới. Lỗi kiểu danh sách tab của Layout được sửa trong phạm vi tích hợp. Các lỗi còn lại thuộc App/checklist và các module AccessManager, Dashboard, EventManager, OrderManager, ReportManager, SalesManager.
- Kiểm tra Chrome headless với toàn bộ App và lớp Firebase giả lập, chặn kết nối tới production: tạo/sửa mục tiêu/dự án/công việc; giao người/hạn; bàn giao/nghiệm thu/mở lại; lỗi lưu giữ bản nháp; tải dữ liệu giữ bản nháp; hai phiên sửa cùng dự án bị chặn ghi đè; reload vẫn có dữ liệu; xem trước và sao chép báo cáo; tên tiếng Việt dài; desktop 1440px/mobile 390px; không có lỗi JavaScript trong các luồng này.
- Mở các màn sự kiện, kho, nội dung giáo dục và khóa học trong môi trường giả lập: đạt. Đây là kiểm tra mở màn hình, không phải kiểm thử toàn bộ nghiệp vụ cũ.
- `git diff --check`: đạt.

## Giới hạn trước khi đưa vào sử dụng thực tế

Chưa có môi trường Firestore thử nghiệm/rules triển khai để xác minh trực tiếp. Các kiểm tra lưu và xung đột dùng Firebase giả lập, không khẳng định rules production đã cho phép hoặc bảo vệ đúng các collection mới.

Firebase hiện dùng Anonymous Auth, còn tài khoản/vai trò ở lớp ứng dụng. Cần xác minh ánh xạ danh tính và quyền ở lớp dữ liệu trước khi lưu chiến lược hoặc ngân sách hạn chế người xem. Không thay authentication, không mở rules công khai và không ghi dữ liệu kiểm thử vào production trong thay đổi này.

Bước tiếp theo: review diff, kiểm thử trên Firebase staging bằng hai tài khoản/phiên thực, xác minh quyền dữ liệu, rồi triển khai theo quy trình của dự án. Sau đó dùng dữ liệu mục tiêu/dự án đã được chốt để điều chỉnh đợt tiếp theo.
