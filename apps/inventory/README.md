# inventory

Service NestJS độc lập. Modules: Catalog, Quotes, Reservations, Availability, Internal API, Database. Sở hữu `inventory_db`, dùng TypeORM.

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

Build image: `docker build -t booking-inventory:local .`. Image chỉ chứa dependency production, mã biên dịch và migration của service này. Health endpoints: `/health/live`, `/health/ready`. Cổng theo `PORT` trong `.env.dev`; mỗi service có cổng local riêng. Docker Compose ánh xạ mạng container về cổng 3000.

## Source

- `src/modules`: chức năng; controller, service, repository nằm gần nhau.
- `src/domain`: quy tắc và kiểu nghiệp vụ của service (nếu có).
- `src/platform`: hạ tầng HTTP, auth, database hoặc messaging thuộc riêng service.
- `src/contracts`: snapshot wire v1. Thay đổi tương thích qua HTTP/RabbitMQ, không import source từ service khác.
- `test`: kiểm tra ranh giới source và các unit test thuộc service (nếu có).

## Database

Entity ở `src/modules/database/entities`; TypeORM tắt `synchronize`. Migration SQL trong `database/migrations` là nguồn quản lý schema, constraints và quyền PostgreSQL. Chạy `npm run migrate:dev`; lệnh đọc cùng `.env.dev` và cùng `INVENTORY_DATABASE_URL` với API. Tài khoản này sở hữu schema và có quyền DDL lẫn đọc/ghi dữ liệu. State, inbox và outbox được ghi bằng local transaction trong service.

## Cấu hình độc lập

`.env.example` là mẫu đầy đủ cho `.env.dev`; hai file có cùng danh sách biến. Service tự đọc `.env.dev` bằng `npm run dev`, không đọc env của Gateway hoặc thư mục root. `NODE_EXTRA_CA_CERTS` là đường dẫn CA riêng nếu cần TLS; dùng đường dẫn tuyệt đối để chạy độc lập.

## OpenAPI

`npm run build` rồi `npm run openapi` tạo `docs/openapi.json` bằng schema/DTO từ build của chính service. Generator ở `scripts/generate-openapi.mjs`; không cần contracts hoặc dependency ở root. Spec gồm HTTP public, internal và health của service này.

## Lịch phòng công khai

Module `Availability` cung cấp `GET /api/v1/availability-calendar?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD&page=1&pageSize=12`. Khoảng nửa mở, tối đa 42 đêm và 20 phòng/trang. Một snapshot đọc REPEATABLE READ chỉ từ DB Inventory trả AVAILABLE/HELD/BOOKED; bỏ hold hết hạn và reservation đã giải phóng. Không trả booking/reservation ID, tên khách hay dữ liệu thanh toán. Gateway chỉ route; lịch quản trị chi tiết vẫn yêu cầu Admin.
