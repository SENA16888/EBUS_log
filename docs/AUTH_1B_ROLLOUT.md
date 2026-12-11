# Phase 1B: chuyển sang đăng nhập Google và khóa dữ liệu

Tài liệu cho người quản trị elog. Làm theo đúng thứ tự: đổi rules trước khi mọi người có email sẽ khóa người dùng ra ngoài.

## Đã có trong code (nhánh `feat/auth-1b`)

- **Đăng nhập:** nút "Đăng nhập với Google". Ô số điện thoại vẫn hiện tới khi tắt bằng biến môi trường `VITE_LEGACY_PHONE_LOGIN=false`. Tài khoản dev `0000` chỉ chạy ở `npm run dev`.
- **Phân quyền:** mỗi tài khoản có thêm ô **Email Google**. Khi người có quyền "Quản lý phân quyền" mở elog, app tự ghi bản sao quyền vào `staffAccess/{email}`. Đó là danh sách Firestore rules dùng để biết ai là nhân sự.
  - Chỉ ADMIN tạo hoặc sửa được mục của tài khoản ADMIN.
  - Mục tạo tay trong Firebase Console (không có trường `managedBy`) không bao giờ bị app sửa hay xóa.
- **Rules mới (`firestore.rules`):**
  - Người chưa đăng nhập hoặc ẩn danh chỉ đọc được các trang công khai: LIVE, thẻ in 3D, catalog workshop, hành trình đã đăng, bảng giá công khai.
  - Bảng giá nội bộ cần quyền `PRICING_VIEW`.
  - `quotes` / `quoteRequests` chỉ server ghi.
  - Kiểm bằng `npm run test:rules` (Firestore giả lập trên máy, không chạm dự án thật).
- **Trang LIVE công khai (`?ehLive=`):** đọc bản rút gọn `publicLive/{eventId}`, không còn tải cả cơ sở dữ liệu.
  - Nhân sự có quyền sửa sự kiện mở elog là app tự đăng bản rút gọn cho các sự kiện từ 2 ngày trước tới 30 ngày tới.
  - Bản rút gọn không có tiền, liên hệ, số điện thoại hay ghi chú nội bộ.

## Bước 1: Bật Google trong Firebase (một lần)

1. Firebase Console → dự án `ebus-log` → **Authentication → Sign-in method → Add new provider → Google → Enable**. Chọn email hỗ trợ, bấm Save.
2. **Authentication → Settings → Authorized domains** → thêm:
   - `ebus-log.vercel.app`
   - tên miền Preview của nhánh, dạng `ebus-log-git-feat-auth-1b-<tên-team>.vercel.app` (xem trong Vercel → Deployments). Tên miền này cố định theo nhánh, nên chỉ cần thêm một lần.

## Bước 2: Chạy thử trên Preview (rules cũ vẫn giữ nguyên)

Preview dùng chung Firebase với production, nhưng chỉ ghi thêm hai collection mới (`staffAccess`, `publicLive`). Dữ liệu cũ không bị sửa.

1. Đẩy nhánh lên GitHub, Vercel tự tạo link Preview.
2. Admin đăng nhập bằng số điện thoại → **Cài đặt** (Phân quyền) → nhập **Email Google** cho từng người.
   - Dòng "Đã có email Google: X/Y" cho biết còn thiếu bao nhiêu người.
   - Nếu có cảnh báo vàng (email trùng, cần ADMIN), xử lý trước.
3. Từng người bấm "Đăng nhập với Google" và kiểm tra vào đúng tài khoản, đúng quyền.
4. Kiểm thử một link LIVE của sự kiện sắp tới.

## Bước 3: Đưa code lên production (vẫn cho đăng nhập số điện thoại)

Merge nhánh vào `main`. Lúc này cả hai cách đăng nhập đều chạy; rules chưa đổi.

## Bước 4: Khóa (làm cùng lúc)

1. Firebase Console → **Firestore → Rules**: chép rules đang chạy vào `firestore.rules.legacy` trong repo, để rollback đúng bản thật.
2. Dán nội dung `firestore.rules` → **Publish**. Hoặc chạy `firebase deploy --only firestore:rules --project ebus-log`.
3. Vercel → Project `ebus-log` → **Settings → Environment Variables** → thêm `VITE_LEGACY_PHONE_LOGIN` = `false` cho Production → **Redeploy**.
4. Kiểm tra lại:
   - mở elog ở cửa sổ ẩn danh, chưa đăng nhập thì không thấy dữ liệu;
   - đăng nhập Google thì vào bình thường;
   - link LIVE và trang phụ huynh in 3D vẫn mở được;
   - website einsteinbus.vn vẫn hiện hành trình.

## Rollback

1. Firestore → Rules: dán lại `firestore.rules.legacy` → Publish.
2. Vercel: xóa biến `VITE_LEGACY_PHONE_LOGIN` (hoặc đặt `true`) → Redeploy.

Không có dữ liệu nào bị xóa trong quá trình này. `staffAccess` và `publicLive` có thể để nguyên.

## Chưa làm trong 1B (ghi lại để làm sau)

- **Firebase Storage rules:** chưa đổi. File âm thanh phát thanh vẫn tải lên được khi chỉ đăng nhập ẩn danh. Nên khóa giống Firestore ở bước sau.
- **Quyền chi tiết theo module:** rules hiện coi mọi nhân sự đang hoạt động là đọc/ghi được dữ liệu vận hành, như app đang làm. Riêng giá nội bộ, phân quyền và báo giá từ server là được khóa chặt hơn. Muốn tách lương, khách hàng theo quyền thì cần tách việc tải dữ liệu theo module trước.
- **Đăng xuất phiên cũ:** người bị tắt tài khoản mất quyền đọc/ghi ngay. Màn hình đang mở chỉ báo lỗi khi họ lưu.
