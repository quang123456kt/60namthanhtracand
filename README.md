# THANH TRA SỐ – LẮNG NGHE NHÂN DÂN
### Nâng cấp Full-Stack trên nền tảng Website Cuộc thi tìm hiểu 60 năm Ngày truyền thống lực lượng Thanh tra Công an nhân dân (28/5/1967 – 28/5/2027)

> **Thông điệp hệ thống:** *"Tiếp nhận trực tuyến – Xử lý kịp thời – Phản hồi minh bạch"*  
> **Trạng thái vận hành mặc định:** `STAGING` (Môi trường thử nghiệm máy chủ & CSDL thực tế để kiểm thử nghiệp vụ trước khi cấp có thẩm quyền phê duyệt đưa vào vận hành chính thức `PRODUCTION`).

---

## 1. Tổng quan & Nguyên tắc Tách bạch (Triển lãm 60 năm vs. Nghiệp vụ Thanh tra số)

Dự án kết hợp hai không gian độc lập nhưng liên thông điều hướng trong cùng một ứng dụng Full-stack:

1. **Không gian Triển lãm Lịch sử & Sản phẩm Dự thi 60 năm (Giữ nguyên 100%):**
   - Trang chủ triển lãm (`/`), *Dấu ấn 60 năm – Bảo tàng truyền thống số 6 phòng + Thuyết minh Web Speech API* (`/dau-an-60-nam`), *Những trang sử vàng* (`/nhung-trang-su-vang`), *Thư viện số* (`/thu-vien-so`), *Tài liệu tham khảo & Thư viện pháp lý 2025–2026* (`/tai-lieu`), *Kết nối bài dự thi & Tạo mã QR in ấn 9 hạng mục* (`/ket-noi-bai-du-thi`), *Thông tin tác giả* (`/tac-gia`).
   - Chuyên mục **Sáng kiến chuyển đổi số** (`/sang-kien`) giữ nguyên toàn bộ 11 phần thuyết minh, sơ đồ 10 bước và **10 tình huống mô phỏng AI** (`DEMO-TT-2027-000001..000024`) với nhãn *"DỮ LIỆU HƯ CẤU PHỤC VỤ TRÌNH DIỄN"*, tách biệt hoàn toàn khỏi cơ sở dữ liệu nghiệp vụ thực tế.

2. **Hệ thống Full-Stack "THANH TRA SỐ – LẮNG NGHE NHÂN DÂN":**
   - **Tiếp nhận thực tế (`/tiep-nhan`)**: Đăng nhập Công dân bắt buộc trước khi gửi đơn/lưu nháp; khóa nộp trực tuyến đối với `Khiếu nại`, `Tố cáo` theo quy định pháp luật hiện hành (chuyển hướng chỉ dẫn trực tiếp tại Trụ sở Tiếp công dân), mở nộp trực tuyến đối với `Phản ánh`, `Kiến nghị`; xuất **Phiếu biên nhận PDF** & **Mã QR tra cứu có khóa đăng nhập**.
   - **Cổng Công dân (`/cong-dan`) & Tra cứu tiến độ (`/tra-cuu`)**: Theo dõi chu trình 9 trạng thái, trao đổi hai chiều, bổ sung tài liệu khi có yêu cầu, xem kết quả chính thức (`citizen_viewed_at`) và đánh giá mức độ hài lòng 1–5 sao.
   - **Cổng Cán bộ / Lãnh đạo / Quản trị (`/can-bo/dang-nhap` → `/can-bo`)**: Xác thực hai lớp (Mật khẩu + TOTP RFC 6238), phân quyền tối thiểu 5 vai trò, không gian xử lý hồ sơ 3 cột, phê duyệt Lãnh đạo 2 cấp, thông báo thời gian thực qua WebSocket (`/ws`), báo cáo SQL trực tiếp & xuất Excel/Word/CSV có ghi nhật ký, sao lưu & phục hồi CSDL nguyên tử.

---

## 2. Kiến trúc Hệ thống & Công nghệ

- **Máy chủ Backend (`server.ts`, Express 4 + Node.js 22)**:
  - API REST dưới tiền tố `/api/*` (`authRoutes.ts`, `caseRoutes.ts`, `adminRoutes.ts`) tích hợp trực tiếp middleware của Vite ở chế độ dev (`npm run dev`) và phục vụ bản đóng gói tĩnh `dist/` ở chế độ chạy chính thức (`npm start`).
  - **WebSocket thời gian thực (`/ws`)**: Xác thực theo cookie phiên `HttpOnly`, gửi sự kiện `notification:created` tức thời tới công dân và cán bộ phụ trách khi trạng thái hồ sơ, phân công, tin nhắn hoặc phê duyệt thay đổi.
  - **Kho lưu trữ tệp mã hóa (`AES-256-GCM`)**: Mỗi tệp tải lên được kiểm tra kích thước, định dạng, magic bytes thực tế của tệp, rà quét dấu hiệu mã độc thử nghiệm (`EICAR`), tính hàm băm SHA-256, mã hóa từng khối trước khi lưu tại `VAULT_STORAGE_DIR` và chỉ giải mã khi tài khoản có quyền sở hữu/xử lý hợp lệ tải xuống.
- **Cơ sở dữ liệu**:
  - Môi trường `STAGING` chạy mặc định bằng **SQLite bền vững (`node:sqlite`, WAL mode)** khởi tạo tại `SQLITE_DB_PATH` (`./data/thanhtraso_staging.db`) với đầy đủ 20 bảng nghiệp vụ + bảng phiên/OTP/idempotency.
  - Kịch bản chuẩn **PostgreSQL** (`db/postgres/001_init.sql`) cung cấp sẵn toàn bộ 20 bảng, khóa ngoại, `CHECK` constraints và chỉ mục để triển khai trên hạ tầng máy chủ của đơn vị.
- **Frontend (`React 19 + TypeScript + Tailwind CSS + Recharts + qrcode.react + jsPDF`)**:
  - Xác thực hoàn toàn qua cookie `HttpOnly`, tự động gắn header `X-Requested-With: ThanhTraSoClient` để chống CSRF, giữ 0 mật khẩu hay khóa bí mật trên client.

---

## 3. Cấu trúc 20 Bảng Cơ sở dữ liệu & Hướng dẫn Chuyển sang PostgreSQL

Lược đồ SQL tại `db/postgres/001_init.sql` (và bản ánh xạ SQLite tại `src/server/db/sqliteRepository.ts`) bao gồm **20 bảng nghiệp vụ cốt lõi** cùng các bảng hỗ trợ phiên bảo mật (`sessions`, `otp_challenges`, `idempotency_keys`):

| STT | Tên bảng | Vai trò nghiệp vụ & Bảo mật |
| :-: | :--- | :--- |
| 1 | `roles` | Định nghĩa 5 vai trò cố định (`CONG_DAN`, `CAN_BO_TIEP_NHAN`, `CAN_BO_XU_LY`, `LANH_DAO`, `QUAN_TRI_VIEN`). |
| 2 | `permissions` | Danh mục mã quyền chi tiết theo từng phân hệ. |
| 3 | `role_permissions` | Bảng ánh xạ phân quyền giữa `roles` và `permissions`. |
| 4 | `departments` | Cơ cấu đơn vị thuộc lực lượng Thanh tra CAND. |
| 5 | `users` | Tài khoản người dùng, hàm băm `scrypt`, cờ MFA `mfa_enabled`, khóa bí mật TOTP mã hóa AES-256-GCM, đếm số lần đăng nhập sai (`failed_login_attempts`) & mốc khóa `locked_until`. |
| 6 | `citizen_profiles` | Hồ sơ công dân bổ sung (CCCD che một phần, địa chỉ, kênh liên hệ ưa thích). |
| 7 | `staff_profiles` | Hồ sơ cán bộ (số hiệu CAND, cấp bậc, chức vụ, đơn vị, quyền ký số). |
| 8 | `case_categories` | Danh mục loại đơn, căn cứ pháp lý, thời hạn SLA mặc định (ngày), cờ `online_enabled` khóa/mở nộp trực tuyến. |
| 9 | `legal_documents` | Danh mục văn bản quy phạm pháp luật tham chiếu từ máy chủ. |
| 10 | `cases` | Bảng hồ sơ phản ánh/kiến nghị gốc (bất biến nội dung công dân gửi, lưu mốc `submitted_at`, `received_at`, `due_at`, `completed_at`, `citizen_viewed_at`). |
| 11 | `case_attachments` | Siêu dữ liệu kho tệp mã hóa (`sha256_hash`, `storage_rel_path`, `encryption_iv`, `encryption_tag`, `scan_status`). |
| 12 | `case_assignments` | Lịch sử phân công cán bộ xử lý chính/phối hợp, ý kiến chỉ đạo của Lãnh đạo và thời hạn giao. |
| 13 | `case_history` | Nhật ký tiến trình bất biến (`append-only`), tách riêng `public_summary` (công dân thấy) và `internal_detail` (chỉ nội bộ). |
| 14 | `case_messages` | Kênh trao đổi 2 chiều công khai giữa Công dân và Cán bộ xử lý / tiếp nhận. |
| 15 | `internal_notes` | Ghi chú nghiệp vụ nội bộ giữa cán bộ & lãnh đạo — **tuyệt đối không trả về API cho Công dân hoặc Quản trị viên**. |
| 16 | `case_responses` | Dự thảo và văn bản kết quả chính thức trả lời công dân (`legal_basis_text`, `signature_mode`, `is_published_to_citizen`). |
| 17 | `approvals` | Quy trình thẩm định & phê duyệt của Lãnh đạo (`PENDING`, `APPROVED`, `REVISION_REQUESTED`). |
| 18 | `notifications` | Thông báo thời gian thực trên Web và hook tích hợp Email/SMS khi có cấu hình đơn vị. |
| 19 | `satisfaction_ratings` | Đánh giá mức độ hài lòng 1–5 sao & góp ý của Công dân sau khi có kết quả. |
| 20 | `audit_logs` | Nhật ký kiểm toán bảo mật (đăng nhập, thất bại, khóa/mở khóa, xem hồ sơ, xuất báo cáo, sao lưu/phục hồi CSDL). |

### Chuyển đổi sang PostgreSQL của đơn vị
1. Cấp cơ sở dữ liệu PostgreSQL (khuyến nghị `PGSSLMODE=require`), chạy tệp khởi tạo:
   ```bash
   psql -h <PGHOST> -U <PGUSER> -d <PGDATABASE> -f db/postgres/001_init.sql
   ```
2. Cập nhật `.env` trên máy chủ đơn vị (`DB_DRIVER=postgres`, `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `PGSSLMODE`) và cài đặt trình kết nối PostgreSQL chính thức (`pg`) thay thế lớp repository khi đóng gói triển khai nội bộ đơn vị.

---

## 4. Ma trận 5 Vai trò & Phân quyền RBAC

Hệ thống thực thi phân quyền tại **cả lớp API backend lẫn giao diện frontend**, tuân thủ nguyên tắc tối thiểu và chống truy cập chéo (IDOR):

| Chức năng / Dữ liệu | Công dân (`CONG_DAN`) | Cán bộ Tiếp nhận (`CAN_BO_TIEP_NHAN`) | Cán bộ Xử lý (`CAN_BO_XU_LY`) | Lãnh đạo (`LANH_DAO`) | Quản trị viên (`QUAN_TRI_VIEN`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Nộp `Phản ánh` / `Kiến nghị` & lưu nháp | Chỉ hồ sơ của mình | — | — | — | — |
| Tra cứu hồ sơ & Xem kết quả chính thức | Chỉ hồ sơ mình sở hữu | Hồ sơ tiếp nhận / đơn vị | Chỉ hồ sơ được phân công | Toàn bộ hồ sơ phạm vi | **Cấm (HTTP 403)** |
| Xem ghi chú nội bộ (`internal_notes`) | **Cấm tuyệt đối** | Trong phạm vi | Hồ sơ được phân công | Có | **Cấm (HTTP 403)** |
| Kiểm tra điều kiện & Tiếp nhận / Yêu cầu bổ sung | Trả lời bổ sung | Có | Yêu cầu bổ sung | Có | — |
| Phân công cán bộ & Thiết lập hạn (SLA) | — | Chuyển đơn / tiếp nhận | — | Có | — |
| Soạn dự thảo kết quả & Trình Lãnh đạo | — | — | Hồ sơ được phân công | Có | — |
| Thẩm định, Yêu cầu sửa & Phát hành trả lời | — | — | — | **Duy nhất Lãnh đạo** | — |
| Đánh giá hài lòng 1–5 sao | Hồ sơ đã có KQ của mình | — | — | — | — |
| Quản lý tài khoản, danh mục SLA, Sao lưu/Phục hồi DB | — | — | — | Chỉ xem Audit Log | **Có (không xem nội dung đơn)** |

---

## 5. Cấu hình Môi trường `STAGING` vs. `PRODUCTION`

- Biến môi trường máy chủ `APP_ENV` mặc định là `STAGING`.
- Endpoint `PATCH /api/admin/settings/APP_ENV` bị **khóa cứng từ máy chủ (HTTP 403)** để không ai có thể tự ý chuyển chế độ thử nghiệm sang chính thức thông qua giao diện web.
- Để vận hành `PRODUCTION`, quản trị hạ tầng phải cấu hình trực tiếp trên máy chủ:
  - `APP_ENV="PRODUCTION"`
  - `PRODUCTION_APPROVAL_CODE` (mã phê duyệt đưa vào vận hành chính thức của đơn vị)
  - `SESSION_SECRET` và `VAULT_MASTER_KEY` đủ độ dài ngẫu nhiên an toàn (hệ thống từ chối khởi động `PRODUCTION` nếu thiếu hai khóa bí mật này)
  - `ENABLE_STAGING_OTP_PREVIEW="false"` (tắt hiển thị mã OTP/TOTP thử nghiệm trên giao diện)
  - `ALLOWED_ORIGINS` giới hạn đúng tên miền chính thức của đơn vị.

---

## 6. Đăng nhập quản trị lần đầu

### Dùng thử riêng trên GitHub Codespaces

1. Trong nhánh có tệp `.devcontainer/devcontainer.json`, chọn **Code → Codespaces → New with options**.
2. Điền **INITIAL_ADMIN_PASSWORD** bằng mật khẩu mới chỉ dùng cho bản thử. Dùng ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số. Chọn **Create codespace**.
3. Khi bản dựng hoàn tất, mở **Ports → Thanh tra số (3000)** nếu trang chưa tự mở. Giữ chế độ **Private**. Chọn **Cán bộ** và đăng nhập bằng `doquang` cùng mật khẩu vừa đặt.

Chỉ dùng dữ liệu giả lập. Mỗi Codespace có cơ sở dữ liệu riêng. Muốn xem lại dữ liệu, hãy mở đúng Codespace cũ. Dừng Codespace sau khi dùng. Xóa Codespace sẽ xóa cả dữ liệu của bản thử đó. Có thể gỡ bí mật khởi tạo trong cài đặt Codespaces sau lần đăng nhập thành công.

### Vận hành máy chủ cho trang web

- Dùng Node.js 24, cài thư viện theo `bun.lock` và chạy `bun run build`. Gắn ổ lưu trữ lâu dài vào thư mục `data/` cho SQLite và tệp tải lên. Dùng một máy chủ cho cơ sở dữ liệu này.
- Trên máy chủ, đặt riêng `INITIAL_ADMIN_PASSWORD` rồi chạy `NODE_ENV=production APP_ENV=STAGING node server.ts`. Máy chủ tạo `doquang` thuộc Học viện Cảnh sát nhân dân khi chưa có quản trị viên và tên đăng nhập còn trống. Nếu đã có tài khoản trùng tên, kiểm tra tài khoản đó trước. Hệ thống giữ nguyên mật khẩu và quyền của mọi tài khoản hiện có.
- Mở `/can-bo/dang-nhap` qua HTTPS để đăng nhập. Sau khi kiểm tra thành công, gỡ `INITIAL_ADMIN_PASSWORD` rồi khởi động lại, giữ nguyên ổ lưu dữ liệu. Không đặt mật khẩu trong mã nguồn, biến `VITE_*`, nhật ký hoặc đối số dòng lệnh.
- Nếu chỉ triển khai giao diện trên Vercel, hãy trỏ `VITE_API_BASE_URL` tới địa chỉ HTTPS của máy chủ trên (không thêm `/api`), thêm đúng địa chỉ giao diện vào `ALLOWED_ORIGINS` của máy chủ và dựng lại giao diện. Kiểm tra `/api/auth/bootstrap-status` trên máy chủ trả về JSON có `initialized` bằng `true`. Lỗi 404 khi gọi API cần kiểm tra đường dẫn và dịch vụ trước khi thử mật khẩu.
- Chỉ khi cần thiết lập thủ công qua web, gỡ `INITIAL_ADMIN_PASSWORD` và đặt mã bí mật riêng `ADMIN_BOOTSTRAP_PASSCODE` trên máy chủ. Mã này cũng cho phép khôi phục quản trị viên. Gỡ mã sau khi hoàn tất. Khi đã có quản trị viên, hệ thống từ chối tạo tài khoản đầu tiên lần nữa.
- Kiểm tra tự động với `node --import tsx --test src/server/*.test.ts src/utils/*.test.ts tests/*.test.mjs`.

---

## 7. Các Biện pháp Bảo mật Cốt lõi

1. **Mật khẩu & Xác thực 2 lớp (MFA)**:
   - Băm mật khẩu bằng `crypto.scryptSync` với salt ngẫu nhiên 16 byte và so sánh bằng `crypto.timingSafeEqual`.
   - Mọi tài khoản nội bộ (`CAN_BO_*`, `LANH_DAO`, `QUAN_TRI_VIEN`) bắt buộc xác thực 2 bước bằng **TOTP RFC 6238** (SHA-1, bước 30 giây, dung sai ±1 bước); khóa bí mật TOTP được mã hóa `AES-256-GCM` trước khi lưu CSDL.
2. **Phiên làm việc & Cookie**:
   - Token ngẫu nhiên 32 byte lưu dưới dạng SHA-256 trong bảng `sessions`.
   - Cookie phiên thiết lập cờ `HttpOnly`, `SameSite=None`, `Secure`, `Partitioned` (tương thích an toàn cả truy cập trực tiếp lẫn iframe xem trước).
3. **Chống CSRF, Brute-Force & Lỗ hổng truy cập**:
   - Các phương thức thay đổi dữ liệu (`POST`/`PATCH`/`PUT`/`DELETE`) trên API yêu cầu header tùy chỉnh `X-Requested-With: ThanhTraSoClient`.
   - Chặn đăng nhập sai quá **5 lần liên tiếp** trong 15 phút (`locked_until`, HTTP 423) và ghi nhận sự kiện vào `audit_logs`; Quản trị viên có thể mở khóa thủ công khi xác minh xong.
   - Kiểm tra quyền sở hữu/phân công trên từng truy vấn hồ sơ & tải tệp đính kèm (chống IDOR).
4. **Kho tệp đính kèm & Làm sạch dữ liệu**:
   - Kiểm tra **Magic Bytes** thực tế của PDF (`%PDF`), PNG, JPEG, DOCX (`PK`), từ chối tệp giả mạo phần mở rộng.
   - Phát hiện chuỗi kiểm thử mã độc (`EICAR-STANDARD-ANTIVIRUS-TEST-FILE`) và đưa ngay vào trạng thái `QUARANTINED` (không cho phép tải xuống).
   - Toàn bộ tệp sạch được mã hóa `AES-256-GCM` kèm IV 12 byte và AuthTag 16 byte.

---

## 8. Quy trình Nghiệp vụ 9 Trạng thái & Phê duyệt Lãnh đạo 2 cấp

Hồ sơ thực tế đi qua vòng đời chặt chẽ được kiểm soát chuyển trạng thái tại `src/server/workflow.ts`:

1. `NHAP` (Công dân lưu nháp) → 2. `DA_GUI` (Công dân nộp chính thức, cấp mã `PA-YYYY-XXXXXX` hoặc `KN-YYYY-XXXXXX`)
3. `CHO_BO_SUNG` (Cán bộ yêu cầu bổ sung hồ sơ; Công dân gửi phản hồi/tệp bổ sung sẽ tự chuyển về `DA_TIEP_NHAN`)
4. `DA_TIEP_NHAN` (Cán bộ tiếp nhận kiểm tra điều kiện hợp lệ) hoặc `CHUYEN_CO_QUAN_THAM_QUYEN` (nếu ngoài thẩm quyền)
5. `DANG_XU_LY` (Lãnh đạo phân công cán bộ xử lý chính/phối hợp + thiết lập hạn SLA; cán bộ cập nhật tiến độ & ghi chú nội bộ)
6. `CHO_PHE_DUYET` (Cán bộ xử lý trình dự thảo văn bản kết quả & căn cứ pháp lý lên Lãnh đạo)
7. `YEU_CAU_CHINH_SUA` (Lãnh đạo yêu cầu cán bộ hoàn thiện lại dự thảo nếu chưa đạt)
8. `DA_CO_KET_QUA` (**Chỉ Lãnh đạo** có quyền bấm *Phê duyệt & Trả kết quả cho Công dân*, chọn hình thức xác nhận `WEB_APPROVAL` hoặc đã gắn văn bản ký số `DIGITAL_SIGNATURE`; hệ thống đẩy thông báo thời gian thực tới Công dân và tự động ghi nhận `citizen_viewed_at` lần đầu Công dân mở xem kết quả)
9. `HOAN_THANH` (Công dân gửi đánh giá hài lòng 1–5 sao hoặc khép hồ sơ sau phản hồi).

---

## 9. Báo cáo Thống kê SQL Thực tế & Xuất tệp có Nhật ký

- Endpoint `GET /api/analytics/overview` truy vấn trực tiếp bảng `cases`, `departments`, `satisfaction_ratings` theo bộ lọc (loại đơn, đơn vị, khoảng ngày) để tính KPI thực: tổng tiếp nhận, tỷ lệ đúng hạn SLA, quá hạn, mức độ hài lòng bình quân, cơ cấu theo loại đơn và xu hướng theo tháng.
- Endpoint `GET /api/analytics/export?format=xls|doc|csv` cho phép cán bộ tiếp nhận & lãnh đạo xuất báo cáo Excel (`.xls` HTML table UTF-8 BOM), Word (`.doc`), hoặc CSV có dấu phẩy đầy đủ tiếng Việt. Mọi lượt xuất báo cáo đều ghi sự kiện `REPORT_EXPORTED` vào `audit_logs`.

---

## 10. Sao lưu & Phục hồi Cơ sở dữ liệu Nguyên tử

- **Sao lưu (`POST /api/admin/backup`)**: Tạo bản sao nhất quán từ SQLite bằng `backup()` API gốc của SQLite/Node (an toàn khi đang bật WAL), tính mã kiểm tra toàn vẹn `X-Backup-Sha256`, trả tệp `.sqlite` cho Quản trị viên tải về và ghi `audit_logs`.
- **Phục hồi (`POST /api/admin/restore`)**: Kiểm tra tệp tải lên, chạy `PRAGMA integrity_check` trên tệp tạm trước khi thay thế cơ sở dữ liệu hiện hành; tự động khôi phục kết nối repository không làm mất lịch sử kiểm toán.

---

## 11. Phiếu Biên nhận PDF & Mã QR Tra cứu Bảo mật

- Ngay sau khi nộp hồ sơ thành công tại `/tiep-nhan`, công dân nhận được:
  - **Mã hồ sơ duy nhất** (`PA-2026-...` / `KN-2026-...`) và thời điểm tiếp nhận UTC+7.
  - **Mã QR tra cứu thật (`QRCodeSVG`)** trỏ tới `/tra-cuu?code=<MÃ_HỒ_SƠ>`. Trang `/tra-cuu` **bắt buộc đăng nhập đúng chủ tài khoản đã gửi** mới hiển thị chi tiết nội dung và kết quả, bảo vệ dữ liệu cá nhân theo Luật 91/2025/QH15.
  - **Nút tải Phiếu biên nhận PDF** tạo trực tiếp bằng `jsPDF` (chuẩn tiếng Việt không dấu/Unicode bảng mã sạch, kèm căn cứ tiếp nhận và hướng dẫn tra cứu).

---

## 12. Hướng dẫn Chạy cục bộ & Cấu hình Biến môi trường

### Biến môi trường mẫu (`.env.example`)
Sao chép `.env.example` thành `.env` khi chạy máy chủ riêng và điều chỉnh theo nhu cầu:
- `APP_ENV="STAGING"` (`STAGING` hoặc `PRODUCTION`)
- `APP_URL="http://localhost:3000"`
- `SESSION_SECRET`, `VAULT_MASTER_KEY` (bắt buộc trong `PRODUCTION`)
- `INITIAL_ADMIN_PASSWORD` (khởi tạo tự động một lần trên máy chủ)
- `ADMIN_BOOTSTRAP_PASSCODE` (tùy chọn để thiết lập thủ công hoặc khôi phục trên web)
- `PRODUCTION_APPROVAL_CODE`, `ALLOWED_ORIGINS` (cho `PRODUCTION`)
- `DB_DRIVER="sqlite"`, `SQLITE_DB_PATH`, `VAULT_STORAGE_DIR`, `BACKUP_STORAGE_DIR`

### Câu lệnh vận hành
```bash
# 1. Cài đặt thư viện phụ thuộc
npm install

# 2. Chạy ứng dụng Full-stack (Express + WebSocket + Vite SPA) trên cổng 3000
npm run dev

# 3. Kiểm tra kiểu TypeScript và đóng gói sản xuất (dist/)
npm run lint
npm run build

# 4. Chạy máy chủ ở chế độ sản xuất (đã build dist/)
npm start

# 5. Chạy toàn bộ bộ kiểm thử tự động (40 ca kiểm thử: Unit + Integration + End-to-End API/WS)
npx --yes tsx --test src/utils/*.test.ts src/server/*.test.ts
```

---

## 13. Bảo toàn 100% Nội dung Cuộc thi 60 năm & Sáng kiến `/sang-kien`

- Toàn bộ dữ liệu lịch sử 60 năm (Quyết định số `295/QĐ-BCA` ngày 28/5/1967, 6 giai đoạn phát triển, anh hùng & phần thưởng cao quý, thư viện văn bản pháp quy 2025–2026 như Luật 136/2025/QH15, Thông tư 176/2026/TT-BCA...) được bảo toàn nguyên vẹn.
- Phân hệ **Sáng kiến chuyển đổi số (`/sang-kien`)** giữ nguyên 10 tình huống AI mô phỏng 8 bước xử lý văn bản, tách biệt bằng mã hồ sơ `DEMO-TT-2027-*` và thanh ghi chú mô phỏng, không ghi vào cơ sở dữ liệu nghiệp vụ thật.

---

## 14. Kết quả Kiểm thử Thực tế (`TEST 01 – TEST 17`)

Toàn bộ kịch bản từ **TEST 01 đến TEST 17** đã được kiểm chứng tự động bằng `node:test` (`src/server/workflow.test.ts`, `src/server/fullStackWorkflow.test.ts`, `src/utils/*.test.ts`: **40/40 ca đạt, 0 lỗi**) kết hợp kiểm tra trình duyệt thật Playwright trên `http://localhost:3000` (desktop `1440×900` & mobile `390×844`, **0 lỗi Console / 0 cảnh báo**):

| Mã kiểm thử | Hạng mục kiểm chứng | Phương thức thực hiện thực tế | Kết quả xác nhận |
| :--- | :--- | :--- | :--- |
| **TEST 01** | Khởi tạo Quản trị viên lần đầu (`/can-bo/dang-nhap`), tự khóa sau bootstrap & bắt buộc TOTP MFA | `fullStackWorkflow.test.ts` + Playwright Round 2 (`quantri_r2`) | **Đạt** (Lần gọi 2 trả `409`; đăng nhập cần đủ mật khẩu + TOTP RFC 6238) |
| **TEST 02** | Đăng ký Công dân không thể leo thang vai trò, xác thực OTP thử nghiệm STAGING | `fullStackWorkflow.test.ts` + Playwright Round 2 (`congdan_r2`) | **Đạt** (Luôn gán `CONG_DAN`; hồ sơ cá nhân tách biệt) |
| **TEST 03** | RBAC & chống IDOR: Công dân B bị chặn xem đơn A; Quản trị viên bị chặn xem nội dung đơn; Cổng công dân/cán bộ tách biệt | `workflow.test.ts` + `fullStackWorkflow.test.ts` | **Đạt** (`HTTP 403` cho công dân khác, Quản trị viên và sai cổng đăng nhập) |
| **TEST 04** | Khóa nộp trực tuyến `Khiếu nại`, `Tố cáo` theo pháp luật; mở nộp `Phản ánh`, `Kiến nghị` | `fullStackWorkflow.test.ts` + Playwright `/tiep-nhan` | **Đạt** (`HTTP 400` khi gửi `Khiếu nại`/`Tố cáo`; cấp mã `PA-2026-...`) |
| **TEST 05** | Lưu nháp cá nhân (`NHAP`) & Chống gửi trùng (`Idempotency-Key`) | `fullStackWorkflow.test.ts` + Playwright Round 2 | **Đạt** (Gửi 2 lần cùng `Idempotency-Key` chỉ tạo duy nhất 1 hồ sơ) |
| **TEST 06** | Kho tệp mã hóa `AES-256-GCM` trên đĩa & cách ly mẫu `EICAR` | `fullStackWorkflow.test.ts` | **Đạt** (Nội dung tệp trên đĩa là ciphertext không đọc được; tệp EICAR bị gắn `QUARANTINED`, chặn tải về) |
| **TEST 07** | Cán bộ tiếp nhận phân loại / yêu cầu bổ sung (`CHO_BO_SUNG`) & Công dân gửi phản hồi mở lại hàng đợi | `fullStackWorkflow.test.ts` + Playwright (`cb_tiepnhan`) | **Đạt** (Cập nhật tiến trình hai chiều và chuyển trạng thái `DA_TIEP_NHAN`) |
| **TEST 08** | Lãnh đạo phân công Cán bộ xử lý A; Cán bộ B không được giao bị chặn `403`; Cán bộ A ghi nhận tiến độ | `fullStackWorkflow.test.ts` + Playwright (`lanhdao_tt` → `cb_xuly`) | **Đạt** (Cán bộ B nhận `403`; Cán bộ A lưu tiến độ và `internal_notes`) |
| **TEST 09** | Quy trình phê duyệt 2 cấp Lãnh đạo (`REVISION_REQUESTED` → trình lại → `APPROVED` & trả công dân) | `fullStackWorkflow.test.ts` + Playwright (`lanhdao_tt`) | **Đạt** (Chỉ `LANH_DAO` được phát hành `DA_CO_KET_QUA`) |
| **TEST 10** | Công dân xem kết quả chính thức trên `/tra-cuu`, `internal_notes` bị ẩn hoàn toàn, gửi đánh giá 5 sao (`HOAN_THANH`) | `fullStackWorkflow.test.ts` + Playwright (`PA-2026-ZSM87T`) | **Đạt** (Ghi nhận `citizen_viewed_at`, bền vững sau khi `reload`, lưu đánh giá 5/5) |
| **TEST 11** | Đẩy thông báo thời gian thực qua WebSocket (`/ws`) khi có thay đổi trạng thái hồ sơ | `fullStackWorkflow.test.ts` | **Đạt** (Client WS nhận sự kiện `notification:created` tức thì) |
| **TEST 12** | Báo cáo thống kê tính trực tiếp từ SQL & xuất Excel/Word/CSV ghi nhận `REPORT_EXPORTED` | `fullStackWorkflow.test.ts` | **Đạt** (Khớp số lượng hồ sơ SQL; tạo audit log khi xuất) |
| **TEST 13** | Khóa tài khoản sau 5 lần đăng nhập sai (`HTTP 423`) & Quản trị viên mở khóa | `fullStackWorkflow.test.ts` | **Đạt** (Lần thứ 6 trả `423`; mở khóa xong đăng nhập lại bình thường) |
| **TEST 14** | Bền vững dữ liệu khi khởi động lại máy chủ & Phiên trình duyệt không mất trạng thái | `fullStackWorkflow.test.ts` + Playwright `page.reload()` | **Đạt** (Tạo instance server mới trên cùng file SQLite, toàn bộ dữ liệu và phiên giữ nguyên) |
| **TEST 15** | Sao lưu CSDL nguyên tử (`POST /api/admin/backup`) & Phục hồi có kiểm tra toàn vẹn (`POST /api/admin/restore`) | `fullStackWorkflow.test.ts` | **Đạt** (Khớp `X-Backup-Sha256`, khôi phục dữ liệu chính xác và ghi `DB_RESTORED`) |
| **TEST 16** | Khóa chuyển `APP_ENV` từ giao diện web (`PATCH /api/admin/settings/APP_ENV`) & Môi trường `STAGING` | `fullStackWorkflow.test.ts` + Playwright | **Đạt** (Trả `HTTP 403`; banner header hiển thị rõ `STAGING`) |
| **TEST 17** | Bảo toàn toàn bộ 23 kiểm thử Cuộc thi 60 năm + kiểm tra giao diện Desktop `1440×900` & Mobile `390×844` | `src/utils/*.test.ts` (23/23 đạt) + Playwright Round 1 & 2 | **Đạt** (Không tràn ngang trên di động, 0 lỗi Console, đầy đủ 9 đích QR và 6 phòng bảo tàng số) |

> **Phạm vi hạ tầng ngoài phạm vi bản STAGING hiện tại:** Tích hợp đăng nhập VNeID SSO thật, chứng thực chữ ký số PKI Ban Cơ yếu Chính phủ, tổng đài SMS/SMTP thực tế và kết nối PostgreSQL tập trung đã có sẵn lớp giao diện/schema chờ (`db/postgres/001_init.sql`, `signatureMode`, `SMTP_*`, `SMS_*`) và sẽ kích hoạt khi đấu nối hạ tầng chính thức của đơn vị.

---

## 15. Danh sách Tệp nguồn Chính

### Backend (`server.ts` & `src/server/`)
- `server.ts` — Khởi tạo máy chủ Express, WebSocket `/ws`, phục vụ API `/api/*`, tích hợp Vite/tĩnh & bảo mật header.
- `src/server/db/sqliteRepository.ts` — Lớp truy cập dữ liệu SQLite bền vững ánh xạ 20 bảng nghiệp vụ + backup/restore.
- `src/server/routes/authRoutes.ts` — Khởi tạo Admin lần đầu, đăng ký/đăng nhập Công dân & Cán bộ (MFA TOTP), đổi mật khẩu, thông báo.
- `src/server/routes/caseRoutes.ts` — CRUD hồ sơ, lưu nháp, idempotency, tải/giải mã tệp vault, phân công, tiến độ, phê duyệt Lãnh đạo, đánh giá.
- `src/server/routes/adminRoutes.ts` — Thống kê SQL, xuất Excel/Word/CSV, quản trị tài khoản/danh mục/cấu hình, audit log, sao lưu & phục hồi.
- `src/server/workflow.ts`, `src/server/security.ts`, `src/server/httpContext.ts`, `src/server/realtime.ts`, `src/server/types.ts` — Máy trạng thái, mã hóa `AES-256-GCM`/`scrypt`/TOTP, RBAC & đẩy sự kiện WebSocket.
- `db/postgres/001_init.sql` — Lược đồ 20 bảng chuẩn PostgreSQL.

### Frontend (`src/`)
- `src/context/AuthContext.tsx` & `src/utils/apiClient.ts` — Phiên đăng nhập cookie HttpOnly, kết nối WebSocket `/ws` và gọi API kèm CSRF header.
- `src/pages/SubmitPetitionPage.tsx` — Cổng Tiếp nhận phản ánh, kiến nghị thực tế (`/tiep-nhan`), kiểm tra pháp lý, tải tệp, QR & PDF biên nhận.
- `src/pages/CitizenPortalPage.tsx` & `src/pages/TrackCasePage.tsx` — Cổng Công dân (`/cong-dan`), Tra cứu tiến độ 9 bước, trao đổi 2 chiều & đánh giá 1–5 sao (`/tra-cuu`).
- `src/pages/StaffLoginPage.tsx` & `src/pages/OfficerDashboardPage.tsx` — Đăng nhập MFA / First-Run Bootstrap (`/can-bo/dang-nhap`) & Bảng điều khiển 15 mục theo vai trò (`/can-bo`).
- `src/components/Layout.tsx`, `src/components/CitizenAuthPanel.tsx` — Điều hướng, chuông thông báo thời gian thực và xác thực Công dân.
- Các trang Cuộc thi 60 năm được giữ nguyên: `HomePage.tsx`, `TimelinePage.tsx`, `GoldenHistoryPage.tsx`, `LibraryPage.tsx`, `ReferencesPage.tsx`, `InnovationPage.tsx`, `ContestConnectPage.tsx`, `AuthorPage.tsx`.

---

## 16. Lưu ý Kiểm định An toàn trước khi Vận hành Chính thức

1. Cấu hình biến môi trường `APP_ENV=PRODUCTION`, sinh mới toàn bộ `SESSION_SECRET` và `VAULT_MASTER_KEY` bằng bộ sinh ngẫu nhiên tối thiểu 256-bit, đặt `ALLOWED_ORIGINS` đúng tên miền triển khai.
2. Chạy ứng dụng sau Reverse Proxy HTTPS (TLS 1.3) để đảm bảo cookie `Secure; HttpOnly; SameSite=None` và kết nối `wss://` hoạt động an toàn.
3. Kết nối PostgreSQL theo `db/postgres/001_init.sql`, thiết lập lịch sao lưu định kỳ mã hóa ngoài máy chủ và kiểm tra định kỳ `audit_logs`.
