# PARKINGO — Hệ thống tìm kiếm và quản lý bãi đỗ xe thông minh

Hệ thống được xây dựng theo tài liệu phân tích thiết kế `PARKINGO_Phan_tich_thiet_ke_do_an.docx`, gồm 4 thành phần liên kết end-to-end:

1. **Backend REST API (`backend/`)** — Laravel 13 + Sanctum + SQLite (mặc định chạy ngay) / MySQL:
   - Toàn bộ 15 bảng CSDL định hướng (`users`, `roles`, `user_roles`, `parking_lots`, `parking_zones`, `parking_slots`, `parking_devices`, `sensor_logs`, `device_commands`, `vehicles`, `bookings`, `parking_sessions`, `payments`, `notifications`, `audit_logs`).
   - Phân quyền RBAC ở backend: `admin`, `owner`, `staff`, `customer`.
   - Giao dịch đặt chỗ dùng database transaction + `lockForUpdate()` chống đặt trùng khung giờ.
   - Sinh mã QR đặt chỗ, kiểm tra QR check-in 1 lần, tính phí check-out theo giờ, tạo VietQR & xử lý webhook idempotent (có chế độ giả lập webhook ghi rõ phục vụ đồ án).
   - Tiếp nhận dữ liệu cảm biến IoT ESP32 qua `/api/v1/devices/ingest` (xác thực `X-Device-Token`, chống trùng `seq`, kiểm tra `heartbeat_timeout_sec` → chuyển vị trí sang `unknown` khi mất kết nối, không cho cảm biến tự ghi đè vị trí `reserved` hoặc `maintenance`).

2. **Website Quản trị (`web-admin/`)** — React + TypeScript + Vite (dành cho **Admin / Chủ bãi / Nhân viên**):
   - Dashboard tổng quan, phân bố trạng thái chỗ trống, doanh thu, phiên gửi xe.
   - Quản lý bãi xe, khu vực, thêm vị trí, khóa bảo trì thủ công.
   - Quầy Nhân viên: Quét/nhập mã QR check-in, check-out tính phí, xác nhận VietQR demo.
   - Giám sát thiết bị IoT ESP32, xem `sensor_logs`, gửi lệnh `ping`, giả lập mất kết nối → `Unknown`, và trình mô phỏng gói tin HC-SR04 trực tiếp trên giao diện.
   - Quản trị tài khoản, phân quyền RBAC và nhật ký hệ thống (`audit_logs`).

3. **Ứng dụng Di động Khách hàng (`src/`)** — Expo SDK 58 + React Native + Expo Router + TypeScript:
   - Tìm bãi đỗ xe gần vị trí GPS (`expo-location`), bản đồ trực quan, lọc theo xe máy/ô tô, bán kính, từ khóa.
   - Xem chi tiết bãi xe, sơ đồ khu vực & trạng thái vị trí realtime (tự đồng bộ 5s).
   - Quản lý phương tiện, đặt chỗ, hiển thị mã QR SVG quét được (`src/components/qr-code-box.tsx`), theo dõi phiên gửi xe & thanh toán VietQR.
   - Hỗ trợ Camera quét QR check-in (`expo-camera`) khi đăng nhập bằng tài khoản Nhân viên.
   - Tự động fallback sang chế độ Demo Offline nếu chưa bật backend API.

4. **IoT ESP32 + MQTT Bridge (`iot/`)**:
   - Firmware `iot/esp32_parkingo/esp32_parkingo.ino` cho ESP32 + cảm biến siêu âm HC-SR04 (lọc nhiễu median 5 mẫu + 3 lần đọc ổn định liên tiếp + heartbeat + nhận lệnh qua MQTT).
   - Cầu nối `iot/mqtt-bridge/bridge.mjs` và script giả lập 3 thiết bị ESP32 `iot/mqtt-bridge/simulate-sensors.mjs`.

---

## Hướng dẫn khởi chạy hệ thống

### 1. Chạy Backend Laravel API (Port 8000)
```powershell
cd backend
php artisan migrate:fresh --seed
php artisan serve --host=0.0.0.0 --port=8000
```

### 2. Chạy Website Quản trị React (Port 5173)
```powershell
cd web-admin
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:5173` (proxy tự động `/api` → `http://127.0.0.1:8000`).

### 3. Chạy Ứng dụng Di động Expo (Port 8081)
Tại thư mục gốc `c:\UDWDNT\PARKINGO`:
```powershell
npx expo start
```
> Nếu chạy trên điện thoại thật qua Expo Go, vào tab **Tài khoản** trong app để đổi API URL sang IP LAN máy tính (ví dụ `http://192.168.1.10:8000/api/v1`).

### 4. Chạy trình mô phỏng cảm biến IoT ESP32 (tùy chọn)
```powershell
cd iot/mqtt-bridge
npm install
npm run simulate
```

---

## Tài khoản demo mặc định (Mật khẩu: `Password123!`)

| Vai trò | Email | Quyền hạn |
| --- | --- | --- |
| Admin | `admin@parkingo.vn` | Toàn quyền quản trị, phân quyền, xem audit logs |
| Chủ bãi (Owner) | `owner@parkingo.vn` | Quản lý bãi/khu/vị trí, thiết bị, báo cáo |
| Nhân viên (Staff) | `staff@parkingo.vn` | Quét QR check-in, check-out tính phí, giám sát IoT |
| Khách hàng (Customer) | `customer@parkingo.vn` | Tìm bãi, quản lý xe, đặt chỗ, xem QR, thanh toán |
