# api-gateway

Service NestJS độc lập. Modules: Routing. Không kết nối database.

## Chạy riêng

Chép `.env.example` thành `.env.dev` và điền endpoint/credential. Thư mục service có manifest, lockfile và build context riêng.

```sh
npm ci
npm run build
npm test
node --env-file=.env.dev dist/main.js
```

Build image: `docker build -t booking-api-gateway:local .`. Image chỉ chứa dependency production, mã biên dịch và migration của service này. Health endpoints: `/health/live`, `/health/ready`. Cổng theo `PORT`, ví dụ cấu hình mẫu là 3000.

## Source

- `src/modules`: chức năng; controller, service, repository nằm gần nhau.
- `src/domain`: quy tắc và kiểu nghiệp vụ của service (nếu có).
- `src/platform`: hạ tầng HTTP, auth, database hoặc messaging thuộc riêng service.
- `src/contracts`: snapshot wire v1. Thay đổi tương thích qua HTTP/RabbitMQ, không import source từ service khác.
- `test`: kiểm tra ranh giới source.
