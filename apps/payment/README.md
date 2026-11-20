# payment

Service NestJS độc lập. Modules: Attempts, Webhooks, Operations, Providers, Testing, Database. Sở hữu `payment_db`, dùng Prisma.

Xem [cài đặt hệ thống từ đầu](../../docs/SETUP.md) để chạy cả backend/web; phần dưới dành cho service riêng với hạ tầng và env đã có.

## Chạy riêng

Chép `.env.example` thành `.env.dev` và điền endpoint/credential. Thư mục service có manifest, lockfile và build context riêng.

```sh
npm ci
npm run build
npm test
npm run migrate:dev
npm run dev
```

Build image: `docker build -t booking-payment:local .`. Image chỉ chứa dependency production, mã biên dịch và migration của service này. Health endpoints: `/health/live`, `/health/ready`. Cổng theo `PORT` trong `.env.dev`; mỗi service có cổng local riêng. Docker Compose ánh xạ mạng container về cổng 3000.

## Source

- `src/modules`: chức năng; controller, service, repository nằm gần nhau.
- `src/domain`: quy tắc và kiểu nghiệp vụ của service (nếu có).
- `src/platform`: hạ tầng HTTP, auth, database hoặc messaging thuộc riêng service.
- `src/contracts`: snapshot wire v1. Thay đổi tương thích qua HTTP/RabbitMQ, không import source từ service khác.
- `test`: kiểm tra ranh giới source và các unit test thuộc service (nếu có).

## Database

Schema ở `prisma/schema.prisma`; build tự sinh Prisma client riêng. Migration SQL trong `database/migrations` là nguồn quản lý schema, constraints và quyền PostgreSQL. Chạy `npm run migrate:dev`; lệnh đọc cùng `.env.dev` và cùng `PAYMENT_DATABASE_URL` với API. Tài khoản này sở hữu schema và có quyền DDL lẫn đọc/ghi dữ liệu. State, inbox và outbox được ghi bằng local transaction trong service.

Payment giữ raw webhook bytes, xác thực trước khi nhận; lưu verdict/deduplicate và receipt cùng transaction. Tiền VND là số nguyên, API trả chuỗi. Test adapter chỉ hoạt động trong profile `test`; kiểm thử hệ thống dùng dữ liệu giả lập, không gửi tiền thật.

## Cấu hình độc lập

`.env.example` là mẫu đầy đủ cho `.env.dev`; hai file có cùng danh sách biến. Service tự đọc `.env.dev` bằng `npm run dev`, không đọc env của Gateway hoặc thư mục root. `NODE_EXTRA_CA_CERTS` là đường dẫn CA riêng nếu cần TLS; dùng đường dẫn tuyệt đối để chạy độc lập.

## OpenAPI

`npm run build` rồi `npm run openapi` tạo `docs/openapi.json` bằng schema/DTO từ build của chính service. Generator ở `scripts/generate-openapi.mjs`; không cần contracts hoặc dependency ở root. Spec gồm HTTP public, internal và health của service này.

## Demo web với SePay sandbox

Dùng cấu hình `apps/payment/.env.dev` đã có `PAYMENT_ADAPTER=sandbox`. Từ root, chạy `node infra/docker/start-sandbox.mjs --https`: backend dev ở 18080, callback HTTPS chỉ mở webhook và vẫn xác thực API Key. Bộ `config/test` dùng adapter nội bộ, không có QR SePay; dữ liệu/volume của bộ này được giữ. Không sao chép token lên FE.

Payment response có `environment` (`sandbox`, `test`, `disabled`) để FE thể hiện đúng chế độ. QR do Payment tạo từ tài khoản, amount và mã của attempt hiện tại; chỉ trả instruction khi còn được phép thanh toán. Xem [hướng dẫn](../web/docs/SANDBOX_PAYMENT.md).
