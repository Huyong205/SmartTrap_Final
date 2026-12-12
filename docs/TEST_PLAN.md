# SmartTrap Final – Test Plan

1. **Backend**: `/api/health` trả status `ok`.
2. **Telemetry**: Simulator tạo telemetry mỗi 5 giây; tổng telemetry tăng; chart cập nhật.
3. **Camera OFF**: gửi CAMERA_OFF; trạng thái thành offline; telemetry vẫn tăng; số lượng ảnh không tăng trong khi OFF.
4. **Camera ON**: gửi CAMERA_ON; trạng thái online.
5. **Manual capture**: một lần nhấn tạo đúng một image event/file; lệnh queued chuyển executed. Khi OFF, CAPTURE phải chuyển failed và không sinh ảnh.
6. **Sensor interval**: SET_INTERVAL 10 làm telemetry cách nhau khoảng 10 giây; không phát sinh image event do đổi chu kỳ.
7. **Scheduled capture**: mặc định mỗi 300 giây khi camera ON; có thể tắt bằng `AUTO_CAPTURE_SECONDS=0`.
8. **History/CSV**: telemetry và image events ở hai danh sách riêng; CSV xuất được; Excel mở UTF-8.
9. **Analytics**: số ruồi trung bình chỉ tính rows trong images có fly_count hợp lệ.
10. **Persistence**: dừng/khởi động Backend; telemetry, image events và commands còn nguyên.
11. **Legacy import**: nhập CSV cũ; kiểm tra imported/skipped. Không nhập fly_count cũ thành ảnh vì thiếu ảnh gốc.
12. **Failure modes**: low_battery sinh flag; dht_error để giá trị môi trường null; wifi_off bỏ upload (chưa có offline queue).
