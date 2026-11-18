# Kiểm thử xuyên service

[Hướng dẫn chạy](../docs/DEVELOPMENT.md) mô tả các bộ kiểm thử. [Báo cáo API](../docs/API_ACCEPTANCE_REPORT.md) đối chiếu kết quả với kịch bản nghiệm thu.

- `contracts`: HTTP/messages, producer/consumer compatibility, versioning.
- `integration`: DB/broker và workflow xuyên service thật.
- `e2e`: luồng qua Gateway/UI theo actor.
- `concurrency`: overlap, TTL, pay/cancel, nhiều Inventory instances.
- `fault`: commit/ACK/outbox/restart/refund unknown, hook xác định.
- `load`: workload tái lập, raw results, không chạy load vào SePay.

Domain unit tests đặt trong app. Mock không thay chứng minh PostgreSQL exclusion/locking hoặc RabbitMQ durability. Ghi nguồn/provider thật hay test adapter trong evidence; dùng dữ liệu/DB test riêng.
