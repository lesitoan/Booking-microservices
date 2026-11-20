# api-gateway

Service NestJS độc lập. Modules: Routing. Không kết nối database.

Xem [cài đặt hệ thống](../../docs/SETUP.md); upstream phải reachable theo env.

## Chạy riêng

Chép `.env.example` thành `.env.dev` và điền endpoint/credential. Thư mục service có manifest, lockfile và build context riêng.

```sh
npm ci
npm run build
npm test
npm run dev
```

Build image: `docker build -t booking-api-gateway:local .`. Image chỉ chứa dependency production, mã biên dịch của Gateway; Gateway không có database hoặc migration. Health endpoints: `/health/live`, `/health/ready`. Cổng theo `PORT` trong `.env.dev`; mỗi service có cổng local riêng. Docker Compose ánh xạ mạng container về cổng 3000.

## Source

- `src/modules`: chức năng; controller, service, repository nằm gần nhau.
- `src/domain`: quy tắc và kiểu nghiệp vụ của service (nếu có).
- `src/platform`: hạ tầng HTTP, auth, database hoặc messaging thuộc riêng service.
- `src/contracts`: snapshot wire v1. Thay đổi tương thích qua HTTP/RabbitMQ, không import source từ service khác.
- `test`: kiểm tra ranh giới source.

## Cấu hình độc lập

`.env.example` là mẫu đầy đủ cho `.env.dev`; hai file có cùng danh sách biến. Service tự đọc `.env.dev` bằng `npm run dev`, không đọc env của backend khác hoặc thư mục root. `NODE_EXTRA_CA_CERTS` là đường dẫn CA riêng nếu cần TLS; dùng đường dẫn tuyệt đối để chạy độc lập.

## OpenAPI

`npm run build` rồi `npm run openapi` tạo `docs/openapi.json` từ allowlist Gateway và snapshot JSON trong `docs/upstreams`. Không đọc source hoặc thư mục của backend khác. Spec public không xuất `/internal/*`. Công cụ root chỉ cập nhật snapshot khi người phát triển chủ động chạy `npm run openapi`.
