# SmartTrap Final – Kiến trúc

## Luồng telemetry

Virtual ESP32 → HTTP POST `/api/v1/telemetry` → Express → SQLite `telemetry` → React Dashboard.

Một telemetry record chứa device_id, record_id, timestamp, environment, power, camera_status, wifi_status, sensor_interval và flags. Nó không chứa image_id/fly_count.

## Luồng camera

Web → POST `/api/v1/commands` → SQLite command queue (`queued`) → Simulator poll `/api/v1/commands/pending` → tạo SVG trong `storage/images` → POST `/api/v1/images` → SQLite `images` → ACK command (`executed`/`failed`).

Sự kiện ảnh độc lập với telemetry. Camera OFF ngăn capture. Khi tắt camera, cảm biến vẫn tiếp tục gửi telemetry. Lệnh SET_INTERVAL chỉ thay đổi chu kỳ telemetry.

## Database

- `telemetry`: dữ liệu môi trường và nguồn điện theo chu kỳ.
- `images`: ảnh/sự kiện chụp và kết quả đếm mô phỏng.
- `commands`: hàng đợi điều khiển và trạng thái thực thi.
- `device_state`: trạng thái hiện tại của thiết bị.

## REST API chính

- `GET /api/health`
- `GET /api/v1/telemetry?limit=1500`
- `POST /api/v1/telemetry`
- `GET /api/v1/images`
- `POST /api/v1/images`
- `GET /api/v1/summary`
- `GET /api/v1/state?device_id=ST-001`
- `POST /api/v1/state`
- `POST /api/v1/commands`
- `GET /api/v1/commands`
- `GET /api/v1/commands/pending`
- `POST /api/v1/commands/:id/ack`
- `GET /api/v1/export.csv`
- `POST /api/v1/import/legacy-csv`

`/api/v1/records` được giữ làm endpoint tương thích ngược cho phiên bản đầu.
