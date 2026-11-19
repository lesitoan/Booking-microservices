# Booking Service và Saga

Ứng dụng NestJS. Sở hữu `booking_db`; Saga nằm trong ứng dụng này theo thiết kế hiện hành, không tách app/DB riêng.

Module: booking lifecycle, saga coordinator, steps, late-payment recovery workflows, idempotency và operations view. Điều phối Hold/PreparePayment/Confirm/Release/Refund bằng RabbitMQ; REST nội bộ chỉ đọc trusted quote/trạng thái.

Không quyết định lịch phòng thay Inventory, không sửa receipt/refund thay Payment. Timeout chưa rõ phải query/reconcile; không refund nhầm reservation đã confirmed. State và command outbox commit cùng local transaction.

`booking.module.ts` đăng ký providers bằng NestJS DI. `entrypoints/*.controller.ts` xử lý HTTP; `application` điều phối booking và vận hành Saga; `data` giữ persistence và Saga worker; `core` giữ state machine. `bootstrap/booking-runtime.service.ts` quản lý messaging, jobs, readiness và shutdown qua NestJS lifecycle. Migration đặt trong `database/migrations`.

Tham chiếu: [FR-BK / state machine](../../docs/requirements/SRS.md), [use cases](../../docs/requirements/USE_CASES.md), [messages](../../docs/contracts/MESSAGES.md).


## Database

Service dùng TypeORM. Entities ở `src/data/entities.ts`; `TypeOrmModule` đăng ký DataSource riêng với `synchronize: false`. Migration SQL hiện có tiếp tục quản lý schema. Xem [quy trình ORM](../../docs/DEVELOPMENT.md#orm-và-quyền-sở-hữu-database).
