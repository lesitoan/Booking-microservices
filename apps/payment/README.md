# payment

Service NestJS độc lập. Modules: Attempts, Webhooks, Operations, Providers, Testing, Database. Sở hữu `payment_db`, dùng Prisma.

## Chạy riêng

Chép `.env.example` thành `.env.dev` và điền endpoint/credential. Thư mục service có manifest, lockfile và build context riêng.

```sh
npm ci
npm run build
npm test
node --env-file=.env.dev dist/main.js
```

Build image: `docker build -t booking-payment:local .`. Image chỉ chứa dependency production, mã biên dịch và migration của service này. Health endpoints: `/health/live`, `/health/ready`. Cổng theo `PORT`, ví dụ cấu hình mẫu là 3000.

## Source

- `src/modules`: chức năng; controller, service, repository nằm gần nhau.
- `src/domain`: quy tắc và kiểu nghiệp vụ của service (nếu có).
- `src/platform`: hạ tầng HTTP, auth, database hoặc messaging thuộc riêng service.
- `src/contracts`: snapshot wire v1. Thay đổi tương thích qua HTTP/RabbitMQ, không import source từ service khác.
- `test`: kiểm tra ranh giới source.

## Database

Schema ở `prisma/schema.prisma`; build tự sinh Prisma client riêng. Migration SQL trong `database/migrations` là nguồn quản lý schema, constraints và quyền PostgreSQL. Tạo `.env.migration` chỉ chứa `PAYMENT_MIGRATION_URL`, chạy `node --env-file=.env.migration dist/cli/migrate.js`. Runtime không cần tài khoản migration. State, inbox và outbox dùng cùng local transaction.

Payment giữ raw webhook bytes, xác thực trước khi nhận; lưu verdict/deduplicate và receipt cùng transaction. Tiền VND là số nguyên, API trả chuỗi. Test adapter chỉ hoạt động trong profile `test`; kiểm thử hệ thống dùng dữ liệu giả lập, không gửi tiền thật.
