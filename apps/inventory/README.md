# Inventory/Catalog Service

**Khung NestJS dự kiến, chưa có mã chạy.** Sở hữu `inventory_db`.

Module: catalog, pricing, quotes, reservation intents, reservations, expiry. Inventory là nguồn thẩm quyền về lịch phòng và deadline hold. Room cụ thể, stay nửa mở, hold 10 phút và quote 2 phút theo thông số SRS.

Một `property_profile` duy nhất được seed; Admin sửa hồ sơ và quản lý toàn bộ phòng/giá/lịch. Room code unique toàn cơ sở; không tenant/chủ sở hữu phòng hoặc API chọn/tạo nhiều cơ sở. Customer chỉ tìm phòng theo ngày/số khách, không lọc thành phố/cơ sở.

Các lớp dự kiến: `entrypoints` HTTP/messages/jobs; `core` domain/application/ports; `data` PostgreSQL/broker; `bootstrap` wiring. Migration và tests riêng. Không thu/hoàn tiền, không sửa Booking DB.

Ưu tiên kiểm chứng: overlap/giáp ngày, hai instances, confirm/expire race, release-before-hold, DB constraint/lock thật. Không chứng minh bằng mutex RAM.

Tham chiếu: [FR-IV / BR-01–19](../../docs/requirements/SRS.md), [kiến trúc Inventory](../../docs/architecture/ARCHITECTURE.md), [messages](../../docs/contracts/MESSAGES.md).
