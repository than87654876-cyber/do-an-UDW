# Hướng dẫn chạy dự án PARKINGO (Phiên bản Hoàn thiện P0–P2)

Website chạy **100% React + Next.js** (tích hợp SQLite WAL, bảo mật `scrypt` + `HttpOnly` cookie + rate-limit, Overpass OSM, SSE event-driven, phản ánh cộng đồng, Map Picker & biểu đồ giờ cao điểm) và App đa nền tảng chạy **React Native + Expo**.

---

## 1. Bật Website chính thức React + Next.js (Chỉ cần 1 lệnh)

```powershell
cd c:\UDWDNT\PARKINGO\web-nextjs
npm run dev
```

*(Hoặc chạy bản Production tối ưu: `npm run build; npm run start`)*

- Mở trên trình duyệt: **`http://localhost:3000/`**
- Đường dẫn chính:
  - `/` — Trang chủ tra cứu miễn phí 100% (không QR, không thu phí online)
  - `/map` — Bản đồ OpenStreetMap (Overpass API + PARKINGO IoT), GPS, tìm địa chỉ Geocode, lọc bãi yêu thích ⭐, trạng thái *Đang mở / Sắp đóng / Đã đóng*, nút báo tình trạng bãi & **Chỉ đường Google Maps**
  - `/lots/[id]` — Chi tiết bãi, sơ đồ chỗ trống realtime, **biểu đồ mật độ theo giờ cao điểm** & chỉ đường
  - `/portal` — Cổng Chủ bãi / Nhân viên / Admin (**Map Picker** chọn tọa độ trực tiếp trên bản đồ, duyệt bãi, duyệt phản ánh cộng đồng, giám sát IoT ESP32, RBAC & Audit Log)
- **Cơ sở dữ liệu SQLite WAL** tự động khởi tạo tại `web-nextjs/data/parkingo.sqlite`. Nếu muốn reset dữ liệu mẫu về ban đầu, dừng server rồi xóa `web-nextjs/data/parkingo.sqlite*`.

---

## 2. Bật Ứng dụng Đa nền tảng React Native / Expo (`src/`)

```powershell
cd c:\UDWDNT\PARKINGO
npx expo start
```

- Mặc định App tự kết nối trực tiếp vào Next.js API tại `http://127.0.0.1:3000/api/v1` (Android Emulator `http://10.0.2.2:3000/api/v1`).
- Tính năng đầy đủ: bản đồ OpenStreetMap tương tác không nháy (cập nhật marker động), tìm địa chỉ Geocode, lưu bãi yêu thích ⭐, trạng thái *Đang mở/Đã đóng* và **Chỉ đường Google Maps**.

---

## 3. Chạy Trình mô phỏng cảm biến IoT ESP32 (Tùy chọn khi demo)

```powershell
cd c:\UDWDNT\PARKINGO\iot\mqtt-bridge
npm install
npm run simulate
```

*(Mặc định gửi telemetry trực tiếp tới `http://127.0.0.1:3000/api/v1/devices/ingest`.)*

---

## 4. Tài khoản Demo mặc định cho `/portal`

Mật khẩu chung (lưu bằng hash `scrypt` an toàn): **`Password123!`**

| Vai trò | Email | Quyền hạn |
| :--- | :--- | :--- |
| **Admin** | `admin@parkingo.vn` | Duyệt bãi mới, xử lý phản ánh cộng đồng, phân quyền RBAC, xem Audit Logs |
| **Chủ bãi (Owner)** | `owner@parkingo.vn` | Đăng ký bãi bằng Map Picker, thêm khu/ô đỗ, giám sát IoT |
| **Nhân viên (Staff)** | `staff@parkingo.vn` | Bấm cập nhật trực tiếp trạng thái ô đỗ (`Trống` / `Có xe` / `Bảo trì`) |

---

## 5. Lệnh kiểm tra tự động (TypeScript, ESLint, Build & E2E Tests)

```powershell
# Kiểm tra toàn bộ Website React + Next.js + 5 bộ E2E Tests
cd c:\UDWDNT\PARKINGO\web-nextjs
npx tsc --noEmit
npm run lint
npm run build
npm test

# Kiểm tra TypeScript & ESLint của App React Native / Expo
cd c:\UDWDNT\PARKINGO
npx tsc --noEmit
npx expo lint
```
