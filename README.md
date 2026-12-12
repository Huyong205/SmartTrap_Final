# SmartTrap Final v2.0

Bản mô phỏng phần mềm hoàn chỉnh hơn cho hệ thống SmartTrap. Chưa yêu cầu ESP32, cảm biến hay camera vật lý.

## Tính năng

- Dashboard theo dõi nhiệt độ, độ ẩm, điện áp, dòng điện, công suất và trạng thái thiết bị.
- Lịch sử telemetry riêng với lịch sử sự kiện ảnh.
- Camera ảo tạo file SVG ảnh mô phỏng khi chụp thủ công hoặc theo lịch.
- Camera OFF: không tạo ảnh, không có kết quả đếm ruồi mới; telemetry môi trường vẫn tiếp tục.
- Đổi chu kỳ cảm biến không kích hoạt camera.
- Điều khiển qua hàng đợi lệnh: `queued` → `executed` hoặc `failed`.
- Phân tích mật độ ruồi chỉ từ các sự kiện ảnh đã lưu.
- Xuất CSV UTF-8 có BOM, tương thích Excel; nhập CSV từ bản SmartTrap cũ.
- SQLite lưu trong `storage/smarttrap.sqlite`, dữ liệu tồn tại sau khi khởi động lại Backend.

> Ảnh và số lượng ruồi trong bản này là dữ liệu mô phỏng, không phải ảnh camera thật hay kết quả AI sinh học.

## Yêu cầu

- Windows 10/11
- Node.js 20 LTS hoặc 22 LTS khuyến nghị. Node.js 26 có thể dùng nếu các dependency cài đặt thành công.
- VS Code (không bắt buộc)
- Không cần Python hoặc Visual Studio C++ Build Tools.

## Cài đặt lần đầu

Mở Terminal tại thư mục `SmartTrap_Final`.

**Backend**

```powershell
cd backend
npm.cmd install
```

**Frontend** – mở Terminal mới tại thư mục gốc:

```powershell
cd frontend
npm.cmd install
```

Simulator không cần package ngoài Node.js:

```powershell
cd simulator
```

## Chạy hệ thống

Mở 3 Terminal riêng, tất cả bắt đầu tại thư mục gốc `SmartTrap_Final`.

Terminal 1 – Backend:

```powershell
cd backend
npm.cmd start
```

Terminal 2 – Frontend:

```powershell
cd frontend
npm.cmd run dev
```

Terminal 3 – Virtual ESP32:

```powershell
cd simulator
npm.cmd start
```

Mở Web: `http://localhost:5173`.
Backend health: `http://localhost:8000/api/health`.

Nếu truy cập Web từ thiết bị khác cùng Wi-Fi, mở `http://IP_MAY_TINH:5173`. Frontend tự gọi API tại cùng hostname cổng 8000. Cho phép Node.js qua Windows Firewall trên mạng Private nếu được hỏi. Không mở cổng này trực tiếp ra Internet.

## Camera và chu kỳ

- Camera mặc định ON khi Simulator khởi động.
- Nút `Chụp ảnh` tạo đúng một image event và một file SVG mới.
- `CAMERA_OFF` dừng chụp thủ công và chụp theo lịch; telemetry vẫn ghi.
- `SET_INTERVAL` chỉ đổi chu kỳ telemetry, không tạo image event.
- Mặc định tự chụp mỗi 300 giây (5 phút) khi camera ON.
- Tắt auto capture khi chạy Simulator bằng PowerShell:

```powershell
$env:AUTO_CAPTURE_SECONDS="0"
npm.cmd start
```

Thay đổi chu kỳ tự động, ví dụ 60 giây:

```powershell
$env:AUTO_CAPTURE_SECONDS="60"
npm.cmd start
```

## Mô phỏng lỗi

Chạy Simulator với một mode trong PowerShell:

```powershell
$env:SIM_MODE="low_battery"; npm.cmd start
```

Các mode: `normal`, `low_battery`, `dht_error`, `wifi_off`. `wifi_off` hiện chỉ mô phỏng mất kết nối và bỏ qua upload, chưa có cơ chế hàng đợi offline/đồng bộ lại.

## Nhập dữ liệu CSV cũ

1. Trước khi chuyển sang bản mới, giữ nguyên bản cũ và file `backend/smarttrap.sqlite` của nó.
2. Từ bản cũ, xuất `smarttrap_records.csv` hoặc CSV có các cột `record_id`, `timestamp`, `temperature_c`, `humidity_rh`, `battery_voltage_v`, `battery_current_ma`, `power_w`, `energy_wh`, `camera_status`, `wifi_status`, `flags`.
3. Mở SmartTrap Final → Lịch sử dữ liệu → `Nhập CSV cũ` và chọn file.
4. Xem thông báo số bản ghi nhập thành công/bỏ qua.

Dữ liệu `fly_count` cũ không được nhập thành ảnh/nhận diện mới vì CSV không chứa ảnh gốc. Điều này tránh biến số liệu giả cũ thành sự kiện ảnh giả. Hãy giữ lại file SQLite/CSV cũ làm bản lưu trữ.

## Cấu trúc

```text
SmartTrap_Final/
├── backend/       API Express + SQLite WASM
├── frontend/      React + Vite + Recharts
├── simulator/     Virtual ESP32, command polling, virtual camera
├── storage/
│   ├── smarttrap.sqlite
│   └── images/    SVG ảnh mô phỏng
├── docs/          Kiến trúc và test plan
└── scripts/       Script tiện ích Windows
```

## An toàn và giới hạn

- Đây là prototype phát triển trong mạng nội bộ, không có đăng nhập/HTTPS/token thiết bị. Không public ra Internet.
- CORS mở để tiện chạy Web trên localhost hoặc LAN; cần giới hạn origin và bổ sung xác thực trước triển khai thật.
- Chưa tích hợp cloud, model AI thật, cơ chế upload ảnh từ ESP32-CAM hay đồng bộ offline.
- `storage/smarttrap.sqlite` và `storage/images/` là dữ liệu cần backup.

## Scripts Windows tiện dụng

- `scripts/install_all.bat`: cài dependency cho Backend và Frontend.
- `scripts/start_backend.bat`: chạy Backend.
- `scripts/start_frontend.bat`: chạy Frontend.
- `scripts/start_simulator.bat`: chạy Virtual ESP32.

Các file `.bat` mở trong cửa sổ riêng; giữ cả ba cửa sổ khi hệ thống hoạt động.


## Lưu ý vận hành v2.1
- Camera hỗ trợ chụp thủ công bằng nút CAPTURE và chụp tự động theo lịch. Mặc định `AUTO_CAPTURE_SECONDS=300` (5 phút), chỉ chạy khi Camera ON. Đặt biến môi trường `AUTO_CAPTURE_SECONDS=0` để tắt lịch tự động, chỉ chụp thủ công.
- Chu kỳ cảm biến `SET_INTERVAL` độc lập với lịch chụp ảnh; thay đổi chu kỳ cảm biến không tạo ảnh.
- Tìm mã bản ghi dạng số là tìm khớp chính xác (ví dụ `12` không trả về `112` hoặc `120`). Tìm theo thời gian là tìm chuỗi trong timestamp.
- Lịch sử giao diện tải tối đa 100.000 bản ghi mới nhất, chia trang 50 dòng. Endpoint CSV truy vấn toàn bộ bảng, không dùng giới hạn tải lịch sử giao diện. Có hai file xuất riêng: telemetry và ảnh.
- Thông báo sau khi gửi lệnh tự ẩn sau 5 giây. Hàng đợi vẫn được giữ trong lịch sử lệnh cho đến khi Simulator xác nhận `executed` hoặc `failed`. Nếu lệnh vẫn `queued`, kiểm tra Simulator có đang chạy không.


## Triển khai Internet miễn phí (Render) – public read

Bản cloud phục vụ Frontend và API trên cùng một domain. Dashboard, lịch sử, biểu đồ và ảnh là công khai; API điều khiển và nhập CSV yêu cầu `ADMIN_KEY`. Các API ghi telemetry/ảnh và nhận lệnh từ Virtual ESP32 yêu cầu `DEVICE_TOKEN`. Khi `RUN_SIMULATOR=true`, Backend tự khởi chạy Virtual ESP32 trong cùng dịch vụ.

### Triển khai bằng GitHub + Render

1. Giải nén dự án, tạo repository GitHub mới và upload toàn bộ thư mục `SmartTrap_Final` lên repository (không upload `node_modules`, `dist`, file `.sqlite` hay ảnh sinh ra).
2. Đăng nhập Render, chọn **New + → Blueprint** và kết nối repository GitHub vừa tạo. Render sẽ đọc `render.yaml`; chọn tạo dịch vụ `smarttrap-public` với gói Free.
3. Chờ Build và Deploy hoàn tất. Mở dịch vụ trên Render, kiểm tra `/api/health` trả về `status: ok`, sau đó mở URL `https://...onrender.com`.
4. Trong Render → dịch vụ → **Environment**, xem giá trị `ADMIN_KEY` (dùng làm mã quản trị trong ô trên dashboard). Không chia sẻ mã này. `DEVICE_TOKEN` chỉ dùng nội bộ cho Simulator, không nhập lên trình duyệt và không công khai.
5. Chia sẻ URL website cho người xem. Họ có thể xem dữ liệu nhưng không thể điều khiển hoặc nhập CSV nếu không có `ADMIN_KEY`.

### Giới hạn gói Free cần biết

- Render Free có thể spin down sau một khoảng không có truy cập; lần mở tiếp theo có thể phải chờ dịch vụ khởi động lại.
- File system của dịch vụ Free là ephemeral: SQLite và ảnh mô phỏng có thể mất khi dịch vụ restart/redeploy/spin down. Vì vậy đây là bản demo Internet, không phải nơi lưu dữ liệu nghiên cứu lâu dài.
- Khi cần lưu dữ liệu bền vững, nâng cấp web service lên gói hỗ trợ Persistent Disk và gắn disk tại `/var/data`, sau đó đặt `DATA_DIR=/var/data` trong Environment.
- Vì Simulator chạy cùng web service, nó chỉ tạo dữ liệu khi dịch vụ đang hoạt động. Khi dịch vụ ngủ, việc mô phỏng cũng dừng; sau khi khởi động lại, bộ đếm mô phỏng có thể tiếp tục dựa trên dữ liệu còn tồn tại.

### Chạy local như trước

Nếu không đặt `ADMIN_KEY` và `DEVICE_TOKEN`, các middleware xác thực được bỏ qua để giữ cách chạy local hiện tại. Khi deploy Internet, Render tự tạo hai secret này từ `render.yaml`.
