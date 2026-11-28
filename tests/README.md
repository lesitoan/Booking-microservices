# Kiểm thử xuyên service

[Cài mới local](../docs/SETUP.md) tạo config/test trước. [Hướng dẫn chạy](../docs/DEVELOPMENT.md) mô tả các bộ kiểm thử. [Báo cáo API](../docs/API_ACCEPTANCE_REPORT.md) đối chiếu kết quả với kịch bản nghiệm thu.

- `contracts`: HTTP/messages, producer/consumer compatibility, versioning.
- `integration`: DB/broker và workflow xuyên service thật.
- `e2e`: luồng qua Gateway/UI theo actor.
- `concurrency`: overlap, TTL, pay/cancel, nhiều Inventory instances.
- `fault`: commit/ACK/outbox/restart/refund unknown, hook xác định.
- `performance`: chạy QAS-1 rồi QAS-3 bằng `.\tests\performance\run.ps1` trên backend Docker local dùng chung với web (cổng 18080). Mỗi kịch bản chỉ gắn vào backend đã bật bằng `npm run local:up`.
- `load`: workload tái lập, raw results, không chạy load vào SePay.

Domain unit tests đặt trong app. Mock không thay chứng minh PostgreSQL exclusion/locking hoặc RabbitMQ durability. Ghi nguồn/provider thật hay test adapter trong evidence; dùng dữ liệu/DB test riêng.

Root npm run install:services/build/test chỉ xử lý năm backend, không cài hoặc kiểm thử FE. Integration cần dependency jose ở root (`npm install --package-lock=false`) và cùng stack Docker local. Dữ liệu test như phòng và đơn hàng có thể xuất hiện khi xem trên web. Các bài có thể thay đổi dữ liệu, restart container hoặc scale; không chạy trên dev/sandbox dùng để demo. Kết quả báo cáo theo ngày không tự được chạy lại khi clone.
