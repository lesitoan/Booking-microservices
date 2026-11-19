# Inventory/Catalog Service

Ứng dụng NestJS. Sở hữu `inventory_db`.

Module: catalog, pricing, quotes, reservation intents, reservations, expiry. Inventory là nguồn thẩm quyền về lịch phòng và deadline hold. Room cụ thể, stay nửa mở, hold 10 phút và quote 2 phút theo thông số SRS.

Một `property_profile` duy nhất được seed; Admin sửa hồ sơ và quản lý toàn bộ phòng/giá/lịch. Room code unique toàn cơ sở; không tenant/chủ sở hữu phòng hoặc API chọn/tạo nhiều cơ sở. Customer chỉ tìm phòng theo ngày/số khách, không lọc thành phố/cơ sở.

`inventory.module.ts` đăng ký providers bằng NestJS DI. Ba controller trong `entrypoints` phục vụ public API, Admin và internal API; guard kiểm tra role/service scope, pipe Zod kiểm tra DTO. `application/catalog.service.ts` điều phối transaction; `data` chứa PostgreSQL và xử lý reservation; `core` giữ quy tắc lịch/giá. Worker dùng NestJS lifecycle trong `bootstrap/inventory-runtime.service.ts`. Migration riêng trong `database/migrations`.

Ưu tiên kiểm chứng: overlap/giáp ngày, hai instances, confirm/expire race, release-before-hold, DB constraint/lock thật. Không chứng minh bằng mutex RAM.

Tham chiếu: [FR-IV / BR-01–19](../../docs/requirements/SRS.md), [kiến trúc Inventory](../../docs/architecture/ARCHITECTURE.md), [messages](../../docs/contracts/MESSAGES.md).


## Database

Service dùng TypeORM. Entities ở `src/data/entities.ts`; `TypeOrmModule` đăng ký DataSource riêng với `synchronize: false`. Migration SQL hiện có tiếp tục quản lý schema. Xem [quy trình ORM](../../docs/DEVELOPMENT.md#orm-và-quyền-sở-hữu-database).
