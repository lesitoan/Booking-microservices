# Docker và deployment

Cấu hình build backend nằm trong `Dockerfile`. [Compose](../../compose.yaml) ở thư mục gốc.

Cấu hình khởi động và tạo credential dev/test được mô tả trong [hướng dẫn phát triển](../../docs/DEVELOPMENT.md). Backend: Gateway, Identity, Inventory, Booking, Payment; frontend, một PostgreSQL server với bốn DB/roles, RabbitMQ. Gateway là NestJS app riêng, không Nginx.

Secrets lấy từ cấu hình local không commit. Volume bền khi thử restart; không reset dữ liệu mặc định. Ports DB/broker management chỉ profile dev. Test profile có hai Inventory instances và fault hooks bị cô lập.

Không tạo provider simulator thường trực hay provider_sim_db. Cold-start/migrations/seed và giới hạn single-machine phải có tài liệu kiểm chứng.
